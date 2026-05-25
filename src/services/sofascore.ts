import {
  SportsApiProvider,
  NormalizedMatch,
  NormalizedEvent,
  NormalizedMatchStatus,
  NormalizedEventType,
  TeamSide,
  SportType,
} from "./types";

const BASE_URL = "https://api.sofascore.com/api/v1";

const SPORT_SLUG_MAP: Record<SportType, string> = {
  football: "football",
  hockey: "ice-hockey",
  american_football: "american-football",
  baseball: "baseball",
};

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

interface SofascoreEvent {
  id: number;
  tournament?: {
    name?: string;
    category?: { name?: string };
  };
  homeTeam?: { name?: string; id?: number };
  awayTeam?: { name?: string; id?: number };
  startTimestamp?: number;
  status?: {
    code?: number;
    description?: string;
    type?: string;
  };
  homeScore?: { current?: number; display?: number };
  awayScore?: { current?: number; display?: number };
  venue?: {
    stadium?: { name?: string };
    city?: { name?: string };
    country?: { name?: string };
  };
}

interface SofascoreIncident {
  id?: number;
  incidentType?: string;
  incidentClass?: string;
  time?: number;
  addedTime?: number;
  isHome?: boolean;
  player?: { name?: string; shortName?: string };
  playerName?: string;
  description?: string;
  text?: string;
}

function mapStatus(status?: { code?: number; type?: string }): NormalizedMatchStatus {
  if (!status) return "scheduled";
  const { code, type } = status;

  if (type === "notstarted") return "scheduled";
  if (type === "inprogress") {
    if (code === 31) return "halftime";
    if (code === 32 || code === 33 || code === 41) return "break_period";
    return "live";
  }
  if (type === "finished") return "finished";
  if (type === "canceled" || type === "postponed") return "cancelled";

  if (code) {
    if (code === 0) return "scheduled";
    if (code >= 6 && code <= 14) return "live";
    if (code === 31) return "halftime";
    if (code === 100) return "finished";
    if (code >= 60 && code < 100) return "cancelled";
  }

  return "scheduled";
}

function mapPeriod(status?: { code?: number; description?: string }, sport?: SportType): string | null {
  if (!status?.description) return null;
  const desc = status.description.toLowerCase();

  if (sport === "football") {
    if (desc.includes("1st half")) return "1st_half";
    if (desc.includes("2nd half")) return "2nd_half";
    if (desc.includes("extra") && desc.includes("1st")) return "extra_time_1st";
    if (desc.includes("extra") && desc.includes("2nd")) return "extra_time_2nd";
    if (desc.includes("extra")) return "extra_time";
    if (desc.includes("penalty") || desc.includes("penalties")) return "penalties";
    if (desc.includes("halftime")) return "halftime";
  } else if (sport === "hockey") {
    if (desc.includes("1st period")) return "1st_period";
    if (desc.includes("2nd period")) return "2nd_period";
    if (desc.includes("3rd period")) return "3rd_period";
    if (desc.includes("overtime")) return "overtime";
    if (desc.includes("shootout")) return "shootout";
  } else if (sport === "american_football") {
    if (desc.includes("1st quarter")) return "1st_quarter";
    if (desc.includes("2nd quarter")) return "2nd_quarter";
    if (desc.includes("3rd quarter")) return "3rd_quarter";
    if (desc.includes("4th quarter")) return "4th_quarter";
    if (desc.includes("overtime")) return "overtime";
    if (desc.includes("halftime")) return "halftime";
  } else if (sport === "baseball") {
    const inningMatch = desc.match(/(\d+)(st|nd|rd|th)\s*inning/i);
    if (inningMatch) return `inning_${inningMatch[1]}`;
  }

  return status.description;
}

function mapIncidentType(incident: SofascoreIncident): NormalizedEventType {
  const type = incident.incidentType?.toLowerCase() || "";
  const cls = incident.incidentClass?.toLowerCase() || "";

  if (type === "goal" || cls === "goal") return "goal";
  if (type === "card") {
    if (cls === "yellow") return "yellow_card";
    if (cls === "red" || cls === "yellowred") return "red_card";
  }
  if (type === "penalty" || cls === "penalty") return "penalty";
  if (type === "var" || cls === "var") return "var_review";
  if (type === "corner" || cls === "corner") return "corner";
  if (type === "substitution" || cls === "substitution") return "substitution";

  return "other";
}

function normalizeEvent(
  event: SofascoreEvent,
  sport: SportType
): NormalizedMatch {
  return {
    apiMatchId: String(event.id),
    apiSource: "sofascore",
    sport,
    homeTeam: event.homeTeam?.name || "Unknown",
    awayTeam: event.awayTeam?.name || "Unknown",
    scheduledStart: new Date((event.startTimestamp || 0) * 1000),
    status: mapStatus(event.status),
    period: mapPeriod(event.status, sport),
    homeScore: event.homeScore?.current ?? event.homeScore?.display ?? 0,
    awayScore: event.awayScore?.current ?? event.awayScore?.display ?? 0,
    venue: event.venue
      ? {
          name: event.venue.stadium?.name || "Unknown Venue",
          city: event.venue.city?.name || null,
          country: event.venue.country?.name || null,
          latitude: null,
          longitude: null,
          timezone: null,
        }
      : null,
  };
}

async function fetchApi<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error(`Sofascore API error: ${response.status} for ${url}`);
      return null;
    }

    return (await response.json()) as T;
  } catch (error) {
    console.error(`Sofascore fetch error for ${url}:`, error);
    return null;
  }
}

function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

export const sofascoreProvider: SportsApiProvider = {
  name: "sofascore",

  async fetchUpcomingMatches(sport: SportType): Promise<NormalizedMatch[]> {
    const slug = SPORT_SLUG_MAP[sport];
    const today = formatDate(new Date());
    const tomorrow = formatDate(
      new Date(Date.now() + 24 * 60 * 60 * 1000)
    );

    const results: NormalizedMatch[] = [];

    for (const date of [today, tomorrow]) {
      const url = `${BASE_URL}/sport/${slug}/scheduled-events/${date}`;
      const data = await fetchApi<{ events?: SofascoreEvent[] }>(url);

      if (data?.events) {
        for (const event of data.events) {
          results.push(normalizeEvent(event, sport));
        }
      }
    }

    return results;
  },

  async fetchLiveMatches(sport: SportType): Promise<NormalizedMatch[]> {
    const slug = SPORT_SLUG_MAP[sport];
    const url = `${BASE_URL}/sport/${slug}/events/live`;
    const data = await fetchApi<{ events?: SofascoreEvent[] }>(url);

    if (!data?.events) return [];

    return data.events.map((event) => normalizeEvent(event, sport));
  },

  async fetchMatchEvents(
    apiMatchId: string,
    _sport: SportType
  ): Promise<NormalizedEvent[]> {
    const url = `${BASE_URL}/event/${apiMatchId}/incidents`;
    const data = await fetchApi<{ incidents?: SofascoreIncident[] }>(url);

    if (!data?.incidents) return [];

    return data.incidents
      .filter(
        (inc) =>
          inc.incidentType !== "period" && inc.incidentType !== "injuryTime"
      )
      .map((incident) => ({
        apiEventId: String(incident.id || `${apiMatchId}-${incident.time}-${incident.incidentType}`),
        eventType: mapIncidentType(incident),
        minute: incident.time || 0,
        second: null,
        team: (incident.isHome === true ? "home" : incident.isHome === false ? "away" : null) as TeamSide | null,
        playerName:
          incident.player?.name ||
          incident.player?.shortName ||
          incident.playerName ||
          null,
        description:
          incident.description ||
          incident.text ||
          `${incident.incidentType}${incident.incidentClass ? ` (${incident.incidentClass})` : ""}`,
      }));
  },

  async fetchMatchDetail(
    apiMatchId: string,
    sport: SportType
  ): Promise<NormalizedMatch | null> {
    const url = `${BASE_URL}/event/${apiMatchId}`;
    const data = await fetchApi<{ event?: SofascoreEvent }>(url);

    if (!data?.event) return null;

    return normalizeEvent(data.event, sport);
  },

  async isAvailable(): Promise<boolean> {
    try {
      const response = await fetch(
        `${BASE_URL}/sport/football/events/live`,
        {
          headers: { "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(5000),
        }
      );
      return response.ok;
    } catch {
      return false;
    }
  },
};
