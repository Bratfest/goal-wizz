import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import {
  SportsApiProvider,
  NormalizedMatch,
  SportType,
  ApiSourceName,
} from "./types";
import { sofascoreProvider } from "./sofascore";
import { fotmobProvider } from "./fotmob";
import { flashscoreProvider } from "./flashscore";

const SPORTS: SportType[] = ["football", "hockey", "american_football", "baseball"];
const POLL_INTERVAL_MS = 18000; // 18 seconds
const UPCOMING_FETCH_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const PRE_MATCH_WINDOW_MS = 15 * 60 * 1000; // 15 minutes before match

function createPrisma(): PrismaClient {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
  });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter }) as PrismaClient;
}

export class PollingManager {
  private providers: SportsApiProvider[];
  private activeProvider: SportsApiProvider;
  private isRunning = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private upcomingTimer: ReturnType<typeof setInterval> | null = null;
  private prisma: PrismaClient;

  constructor() {
    this.providers = [sofascoreProvider, fotmobProvider, flashscoreProvider];
    this.activeProvider = sofascoreProvider;
    this.prisma = createPrisma();
  }

  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    await this.log("system", "polling_started", "Polling manager started");
    await this.ensureSportsExist();
    await this.selectBestProvider();
    await this.fetchUpcomingMatches();

    this.pollTimer = setInterval(() => this.pollLiveMatches(), POLL_INTERVAL_MS);
    this.upcomingTimer = setInterval(
      () => this.fetchUpcomingMatches(),
      UPCOMING_FETCH_INTERVAL_MS
    );

    await this.pollLiveMatches();
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.upcomingTimer) clearInterval(this.upcomingTimer);
    await this.log("system", "polling_stopped", "Polling manager stopped");
  }

  private async ensureSportsExist(): Promise<void> {
    for (const sport of SPORTS) {
      await this.prisma.sport.upsert({
        where: { name: sport },
        create: { name: sport },
        update: {},
      });
    }
  }

  private async selectBestProvider(): Promise<void> {
    for (const provider of this.providers) {
      const available = await provider.isAvailable();
      if (available) {
        if (provider.name !== this.activeProvider.name) {
          await this.log(
            provider.name,
            "source_switch",
            `Switched to ${provider.name} (previous: ${this.activeProvider.name})`
          );
        }
        this.activeProvider = provider;
        return;
      }
      await this.log(
        provider.name,
        "source_unavailable",
        `${provider.name} is not available, trying next`
      );
    }
    await this.log(
      this.activeProvider.name,
      "all_sources_failed",
      "All API sources unavailable, keeping current"
    );
  }

  async fetchUpcomingMatches(): Promise<void> {
    await this.log(
      this.activeProvider.name,
      "fetch_upcoming",
      "Fetching upcoming matches for next 24 hours"
    );

    for (const sport of SPORTS) {
      try {
        const matches = await this.fetchWithFallback(
          (provider) => provider.fetchUpcomingMatches(sport)
        );

        if (matches.length > 0) {
          await this.upsertMatches(matches);
          await this.log(
            this.activeProvider.name,
            "upcoming_fetched",
            `Fetched ${matches.length} upcoming ${sport} matches`
          );
        }
      } catch (error) {
        await this.log(
          this.activeProvider.name,
          "fetch_error",
          `Error fetching upcoming ${sport} matches: ${error}`
        );
      }
    }
  }

  async pollLiveMatches(): Promise<void> {
    if (!this.isRunning) return;

    for (const sport of SPORTS) {
      try {
        const liveMatches = await this.fetchWithFallback(
          (provider) => provider.fetchLiveMatches(sport)
        );

        if (liveMatches.length > 0) {
          await this.upsertMatches(liveMatches);

          for (const match of liveMatches) {
            await this.fetchAndStoreEvents(match.apiMatchId, sport);
          }
        }

        await this.checkStartingSoon(sport);
      } catch (error) {
        await this.log(
          this.activeProvider.name,
          "poll_error",
          `Error polling live ${sport} matches: ${error}`
        );
      }
    }

    await this.updateFinishedMatches();
  }

  private async fetchWithFallback<T>(
    fetcher: (provider: SportsApiProvider) => Promise<T[]>
  ): Promise<T[]> {
    try {
      const result = await fetcher(this.activeProvider);
      if (result.length > 0) return result;
    } catch (error) {
      await this.log(
        this.activeProvider.name,
        "provider_error",
        `Primary provider error: ${error}`
      );
    }

    for (const provider of this.providers) {
      if (provider.name === this.activeProvider.name) continue;

      try {
        const available = await provider.isAvailable();
        if (!available) continue;

        const result = await fetcher(provider);
        if (result.length > 0) {
          await this.log(
            provider.name,
            "source_switch",
            `Switched to fallback ${provider.name} (primary: ${this.activeProvider.name})`
          );
          this.activeProvider = provider;
          return result;
        }
      } catch {
        continue;
      }
    }

    return [];
  }

  private async upsertMatches(matches: NormalizedMatch[]): Promise<void> {
    for (const match of matches) {
      try {
        const sport = await this.prisma.sport.findUnique({
          where: { name: match.sport },
        });

        if (!sport) continue;

        let venueId: string | null = null;
        if (match.venue) {
          const existingVenue = await this.prisma.venue.findFirst({
            where: { name: match.venue.name, city: match.venue.city || undefined },
          });

          if (existingVenue) {
            venueId = existingVenue.id;
            await this.prisma.venue.update({
              where: { id: existingVenue.id },
              data: {
                country: match.venue.country,
                latitude: match.venue.latitude,
                longitude: match.venue.longitude,
                timezone: match.venue.timezone,
              },
            });
          } else {
            const newVenue = await this.prisma.venue.create({
              data: {
                name: match.venue.name,
                city: match.venue.city,
                country: match.venue.country,
                latitude: match.venue.latitude,
                longitude: match.venue.longitude,
                timezone: match.venue.timezone,
              },
            });
            venueId = newVenue.id;
          }
        }

        await this.prisma.match.upsert({
          where: {
            apiMatchId_apiSource: {
              apiMatchId: match.apiMatchId,
              apiSource: match.apiSource,
            },
          },
          create: {
            sportId: sport.id,
            venueId,
            homeTeam: match.homeTeam,
            awayTeam: match.awayTeam,
            scheduledStart: match.scheduledStart,
            status: match.status,
            period: match.period,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
            apiMatchId: match.apiMatchId,
            apiSource: match.apiSource,
          },
          update: {
            status: match.status,
            period: match.period,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
            venueId,
          },
        });
      } catch (error) {
        console.error(`Error upserting match ${match.apiMatchId}:`, error);
      }
    }
  }

  private async fetchAndStoreEvents(
    apiMatchId: string,
    sport: SportType
  ): Promise<void> {
    try {
      const events = await this.fetchWithFallback(
        (provider) => provider.fetchMatchEvents(apiMatchId, sport)
      );

      const dbMatch = await this.prisma.match.findFirst({
        where: { apiMatchId, apiSource: this.activeProvider.name },
      });

      if (!dbMatch) return;

      for (const event of events) {
        try {
          await this.prisma.matchEvent.upsert({
            where: {
              apiEventId_matchId: {
                apiEventId: event.apiEventId,
                matchId: dbMatch.id,
              },
            },
            create: {
              matchId: dbMatch.id,
              eventType: event.eventType,
              minute: event.minute,
              second: event.second,
              team: event.team,
              playerName: event.playerName,
              description: event.description,
              apiEventId: event.apiEventId,
            },
            update: {
              eventType: event.eventType,
              minute: event.minute,
              second: event.second,
              playerName: event.playerName,
              description: event.description,
            },
          });
        } catch (error) {
          console.error(
            `Error upserting event ${event.apiEventId}:`,
            error
          );
        }
      }
    } catch (error) {
      console.error(
        `Error fetching events for match ${apiMatchId}:`,
        error
      );
    }
  }

  private async checkStartingSoon(sport: SportType): Promise<void> {
    const now = new Date();
    const soonStart = new Date(now.getTime() + PRE_MATCH_WINDOW_MS);

    const startingSoon = await this.prisma.match.findMany({
      where: {
        sport: { name: sport },
        status: "scheduled",
        scheduledStart: {
          gte: now,
          lte: soonStart,
        },
      },
    });

    if (startingSoon.length > 0) {
      for (const match of startingSoon) {
        try {
          const detail = await this.activeProvider.fetchMatchDetail(
            match.apiMatchId,
            sport
          );
          if (detail && detail.status !== "scheduled") {
            await this.upsertMatches([detail]);
          }
        } catch {
          // ignore individual match errors
        }
      }
    }
  }

  private async updateFinishedMatches(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 4 * 60 * 60 * 1000);
    await this.prisma.match.updateMany({
      where: {
        status: { in: ["live", "halftime", "break_period"] },
        scheduledStart: { lt: staleThreshold },
      },
      data: { status: "finished" },
    });
  }

  private async log(
    source: string,
    action: string,
    message: string,
    details?: Record<string, unknown>
  ): Promise<void> {
    console.log(`[PollingManager] [${source}] ${action}: ${message}`);
    try {
      const validSources: ApiSourceName[] = ["sofascore", "fotmob", "flashscore"];
      const apiSource = validSources.includes(source as ApiSourceName)
        ? (source as ApiSourceName)
        : "sofascore";

      await this.prisma.pollingLog.create({
        data: {
          source: apiSource,
          action,
          message,
          details: details ? JSON.parse(JSON.stringify(details)) : undefined,
        },
      });
    } catch {
      // Don't let logging failures break polling
    }
  }
}

let pollingManagerInstance: PollingManager | null = null;

export function getPollingManager(): PollingManager {
  if (!pollingManagerInstance) {
    pollingManagerInstance = new PollingManager();
  }
  return pollingManagerInstance;
}
