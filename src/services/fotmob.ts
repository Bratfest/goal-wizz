import {
  SportsApiProvider,
  NormalizedMatch,
  NormalizedEvent,
  NormalizedMatchStatus,
  NormalizedEventType,
  TeamSide,
  SportType,
} from "./types";

const BASE_URL = "https://www.fotmob.com/api";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

interface FotMobMatch {
  id?: number | string;
  home?: { name?: string; id?: number; score?: number };
  away?: { name?: string; id?: number; score?: number };
  status?: {
    started?: boolean;
    finished?: boolean;
    cancelled?: boolean;
    utcTime?: string;
    liveTime?: { short?: string; long?: string };
    halftime?: boolean;
    scoreStr?: string;
    reason?: { short?: string; long?: string };
  };
  timeTS?: number;
  venue?: {
    name?: string;
    city?: string;
    country?: string;
  };
}

interface FotMobEvent {
  eventId?: number | string;
  type?: string;
  time?: string;
  timeInSeconds?: number;
  overloadTime?: number;
  isHome?: boolean;
  nameStr?: string;
  card?: string;
  player?: { name?: string; id?: number };
  profileUrl?: string;
  swap?: Array<{ name?: string; id?: number }>;
}

interface FotMobMatchDetails {
  general?: {
    matchId?: string | number;
    homeTeam?: { name?: string; id?: number };
    awayTeam?: { name?: string; id?: number };
    started?: boolean;
    finished?: boolean;
  };
  header?: {
    status?: { utcTime?: string; started?: boolean; finished?: boolean; cancelled?: boolean };
    teams?: Array<{ name?: string; score?: number; id?: number }>;
  };
  content?: {
    matchFacts?: {
      events?: {
        events?: FotMobEvent[];
      };
    };
  };
}

function mapStatus(match: FotMobMatch): NormalizedMatchStatus {
  if (match.status?.cancelled) return "cancelled";
  if (match.status?.finished) return "finished";
  if (match.status?.halftime) return "halftime";
  if (match.status?.started) return "live";
  return "scheduled";
}

function mapPeriod(match: FotMobMatch): string | null {
  if (!match.status?.liveTime?.short) return null;
  const time = match.status.liveTime.short.toLowerCase();

  if (time.includes("ht")) return "halftime";
  if (time.includes("ft")) return "full_time";

  const minuteMatch = time.match(/^(\d+)/);
  if (minuteMatch) {
    const minute = parseInt(minuteMatch[1], 10);
    if (minute <= 45) return "1st_half";
    if (minute <= 90) return "2nd_half";
    if (minute <= 105) return "extra_time_1st";
    if (minute <= 120) return "extra_time_2nd";
    return "extra_time";
  }

  return null;
}

function mapEventType(event: FotMobEvent): NormalizedEventType {
  const type = (event.type || "").toLowerCase();

  if (type === "goal" || type === "owngoal") return "goal";
  if (type === "yellowcard" || type === "yellow") return "yellow_card";
  if (type === "redcard" || type === "red" || type === "secondyellow") return "red_card";
  if (type === "penalty" || type === "penaltymissed") return "penalty";
  if (type === "var") return "var_review";
  if (type === "corner") return "corner";
  if (type === "substitution" || type === "sub") return "substitution";

  return "other";
}

function normalizeMatch(match: FotMobMatch): NormalizedMatch {
  const startTime = match.status?.utcTime
    ? new Date(match.status.utcTime)
    : match.timeTS
      ? new Date(match.timeTS * 1000)
      : new Date();

  const scoreStr = match.status?.scoreStr;
  let homeScore = match.home?.score ?? 0;
  let awayScore = match.away?.score ?? 0;

  if (scoreStr) {
    const parts = scoreStr.split(" - ");
    if (parts.length === 2) {
      const h = parseInt(parts[0], 10);
      const a = parseInt(parts[1], 10);
      if (!isNaN(h)) homeScore = h;
      if (!isNaN(a)) awayScore = a;
    }
  }

  return {
    apiMatchId: String(match.id),
    apiSource: "fotmob",
    sport: "football",
    homeTeam: match.home?.name || "Unknown",
    awayTeam: match.away?.name || "Unknown",
    scheduledStart: startTime,
    status: mapStatus(match),
    period: mapPeriod(match),
    homeScore,
    awayScore,
    venue: match.venue
      ? {
          name: match.venue.name || "Unknown Venue",
          city: match.venue.city || null,
          country: match.venue.country || null,
          latitude: null,
          longitude: null,
          timezone: null,
        }
      : null,
  };
}

function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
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
      console.error(`FotMob API error: ${response.status} for ${url}`);
      return null;
    }

    return (await response.json()) as T;
  } catch (error) {
    console.error(`FotMob fetch error for ${url}:`, error);
    return null;
  }
}

export const fotmobProvider: SportsApiProvider = {
  name: "fotmob",

  async fetchUpcomingMatches(sport: SportType): Promise<NormalizedMatch[]> {
    if (sport !== "football") return [];

    const today = formatDate(new Date());
    const url = `${BASE_URL}/matches?date=${today}`;
    const data = await fetchApi<{
      leagues?: Array<{ matches?: FotMobMatch[] }>;
    }>(url);

    if (!data?.leagues) return [];

    const results: NormalizedMatch[] = [];
    for (const league of data.leagues) {
      if (league.matches) {
        for (const match of league.matches) {
          results.push(normalizeMatch(match));
        }
      }
    }

    return results;
  },

  async fetchLiveMatches(sport: SportType): Promise<NormalizedMatch[]> {
    if (sport !== "football") return [];

    const today = formatDate(new Date());
    const url = `${BASE_URL}/matches?date=${today}`;
    const data = await fetchApi<{
      leagues?: Array<{ matches?: FotMobMatch[] }>;
    }>(url);

    if (!data?.leagues) return [];

    const results: NormalizedMatch[] = [];
    for (const league of data.leagues) {
      if (league.matches) {
        for (const match of league.matches) {
          if (match.status?.started && !match.status?.finished) {
            results.push(normalizeMatch(match));
          }
        }
      }
    }

    return results;
  },

  async fetchMatchEvents(
    apiMatchId: string,
    _sport: SportType
  ): Promise<NormalizedEvent[]> {
    const url = `${BASE_URL}/matchDetails?matchId=${apiMatchId}`;
    const data = await fetchApi<FotMobMatchDetails>(url);

    const events =
      data?.content?.matchFacts?.events?.events;
    if (!events) return [];

    return events.map((event) => {
      const minuteStr = event.time || "0";
      const minute = parseInt(minuteStr, 10) || 0;

      return {
        apiEventId: String(event.eventId || `${apiMatchId}-${minute}-${event.type}`),
        eventType: mapEventType(event),
        minute,
        second: null,
        team: (event.isHome === true ? "home" : event.isHome === false ? "away" : null) as TeamSide | null,
        playerName: event.nameStr || event.player?.name || null,
        description: event.type || null,
      };
    });
  },

  async fetchMatchDetail(
    apiMatchId: string,
    _sport: SportType
  ): Promise<NormalizedMatch | null> {
    const url = `${BASE_URL}/matchDetails?matchId=${apiMatchId}`;
    const data = await fetchApi<FotMobMatchDetails>(url);

    if (!data?.general) return null;

    const header = data.header;
    const teams = header?.teams || [];

    return {
      apiMatchId: String(data.general.matchId),
      apiSource: "fotmob",
      sport: "football",
      homeTeam:
        data.general.homeTeam?.name || teams[0]?.name || "Unknown",
      awayTeam:
        data.general.awayTeam?.name || teams[1]?.name || "Unknown",
      scheduledStart: header?.status?.utcTime
        ? new Date(header.status.utcTime)
        : new Date(),
      status: data.general.finished
        ? "finished"
        : data.general.started
          ? "live"
          : "scheduled",
      period: null,
      homeScore: teams[0]?.score ?? 0,
      awayScore: teams[1]?.score ?? 0,
      venue: null,
    };
  },

  async isAvailable(): Promise<boolean> {
    try {
      const today = formatDate(new Date());
      const response = await fetch(`${BASE_URL}/matches?date=${today}`, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  },
};
