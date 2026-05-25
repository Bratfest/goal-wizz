import {
  SportsApiProvider,
  NormalizedMatch,
  NormalizedEvent,
  NormalizedMatchStatus,
  NormalizedEventType,
  SportType,
} from "./types";

const FALLBACK_URL = "https://www.flashscore.com";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const SPORT_ID_MAP: Record<SportType, number> = {
  football: 1,
  hockey: 4,
  american_football: 9,
  baseball: 3,
};

interface FlashscoreMatch {
  EVENT_ID?: string;
  HOME_NAME?: string;
  AWAY_NAME?: string;
  HOME_SCORE_CURRENT?: string;
  AWAY_SCORE_CURRENT?: string;
  START_TIME?: number;
  START_UTIME?: number;
  STAGE_TYPE?: string;
  STAGE?: string;
  ROUND?: string;
  VENUE_NAME?: string;
  VENUE_CITY?: string;
  VENUE_COUNTRY?: string;
}

function mapStatus(stageType?: string): NormalizedMatchStatus {
  if (!stageType) return "scheduled";
  const stage = stageType.toUpperCase();

  if (stage === "SCHEDULED" || stage === "NOT_STARTED") return "scheduled";
  if (stage === "LIVE" || stage === "IN_PROGRESS" || stage === "FIRST_HALF" || stage === "SECOND_HALF")
    return "live";
  if (stage === "HALF_TIME" || stage === "HALFTIME") return "halftime";
  if (stage === "BREAK" || stage === "PAUSE") return "break_period";
  if (stage === "FINISHED" || stage === "ENDED" || stage === "AFTER_ET" || stage === "AFTER_PEN")
    return "finished";
  if (stage === "CANCELLED" || stage === "POSTPONED" || stage === "ABANDONED")
    return "cancelled";

  return "scheduled";
}

function mapPeriod(stage?: string, sport?: SportType): string | null {
  if (!stage) return null;
  const s = stage.toUpperCase();

  if (sport === "football") {
    if (s === "FIRST_HALF" || s === "1ST_HALF") return "1st_half";
    if (s === "SECOND_HALF" || s === "2ND_HALF") return "2nd_half";
    if (s.includes("EXTRA")) return "extra_time";
    if (s.includes("PENALTY") || s.includes("PENALTIES")) return "penalties";
    if (s === "HALF_TIME") return "halftime";
  } else if (sport === "hockey") {
    if (s.includes("1ST") || s.includes("FIRST")) return "1st_period";
    if (s.includes("2ND") || s.includes("SECOND")) return "2nd_period";
    if (s.includes("3RD") || s.includes("THIRD")) return "3rd_period";
    if (s.includes("OT") || s.includes("OVERTIME")) return "overtime";
    if (s.includes("SHOOTOUT")) return "shootout";
  } else if (sport === "american_football") {
    if (s.includes("1ST")) return "1st_quarter";
    if (s.includes("2ND")) return "2nd_quarter";
    if (s.includes("3RD")) return "3rd_quarter";
    if (s.includes("4TH")) return "4th_quarter";
    if (s.includes("OT") || s.includes("OVERTIME")) return "overtime";
  } else if (sport === "baseball") {
    const inningMatch = stage.match(/(\d+)/);
    if (inningMatch) return `inning_${inningMatch[1]}`;
  }

  return stage;
}

function mapEventType(type?: string): NormalizedEventType {
  if (!type) return "other";
  const t = type.toUpperCase();

  if (t === "GOAL" || t === "OWN_GOAL") return "goal";
  if (t === "YELLOW_CARD" || t === "YELLOW") return "yellow_card";
  if (t === "RED_CARD" || t === "RED" || t === "YELLOW_RED") return "red_card";
  if (t === "PENALTY" || t === "PENALTY_MISSED") return "penalty";
  if (t === "VAR") return "var_review";
  if (t === "CORNER") return "corner";
  if (t === "SUBSTITUTION") return "substitution";

  return "other";
}

function normalizeMatch(
  match: FlashscoreMatch,
  sport: SportType
): NormalizedMatch {
  return {
    apiMatchId: match.EVENT_ID || "",
    apiSource: "flashscore",
    sport,
    homeTeam: match.HOME_NAME || "Unknown",
    awayTeam: match.AWAY_NAME || "Unknown",
    scheduledStart: new Date(
      (match.START_UTIME || match.START_TIME || 0) * 1000
    ),
    status: mapStatus(match.STAGE_TYPE),
    period: mapPeriod(match.STAGE, sport),
    homeScore: parseInt(match.HOME_SCORE_CURRENT || "0", 10) || 0,
    awayScore: parseInt(match.AWAY_SCORE_CURRENT || "0", 10) || 0,
    venue: match.VENUE_NAME
      ? {
          name: match.VENUE_NAME,
          city: match.VENUE_CITY || null,
          country: match.VENUE_COUNTRY || null,
          latitude: null,
          longitude: null,
          timezone: null,
        }
      : null,
  };
}



function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

export const flashscoreProvider: SportsApiProvider = {
  name: "flashscore",

  async fetchUpcomingMatches(sport: SportType): Promise<NormalizedMatch[]> {
    const sportId = SPORT_ID_MAP[sport];
    const today = formatDate(new Date());
    const url = `${FALLBACK_URL}/x/feed/f_1_${sportId}_1_${today.replace(/-/g, "")}_`;

    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "X-Fsign": "SW9D1eZo" },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) return [];

      const text = await response.text();
      return parseFlashscoreText(text, sport);
    } catch {
      return [];
    }
  },

  async fetchLiveMatches(sport: SportType): Promise<NormalizedMatch[]> {
    const sportId = SPORT_ID_MAP[sport];
    const url = `${FALLBACK_URL}/x/feed/f_1_${sportId}_1_live`;

    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "X-Fsign": "SW9D1eZo" },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) return [];

      const text = await response.text();
      return parseFlashscoreText(text, sport);
    } catch {
      return [];
    }
  },

  async fetchMatchEvents(
    apiMatchId: string,
    _sport: SportType
  ): Promise<NormalizedEvent[]> {
    const url = `${FALLBACK_URL}/x/feed/d_su_${apiMatchId}_en_1`;

    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "X-Fsign": "SW9D1eZo" },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) return [];

      const text = await response.text();
      return parseFlashscoreEvents(text, apiMatchId);
    } catch {
      return [];
    }
  },

  async fetchMatchDetail(
    apiMatchId: string,
    sport: SportType
  ): Promise<NormalizedMatch | null> {
    const url = `${FALLBACK_URL}/x/feed/d_hh_${apiMatchId}_en_1`;

    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "X-Fsign": "SW9D1eZo" },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) return null;

      const text = await response.text();
      const matches = parseFlashscoreText(text, sport);
      return matches[0] || null;
    } catch {
      return null;
    }
  },

  async isAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${FALLBACK_URL}/`, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  },
};

function parseFlashscoreText(
  text: string,
  sport: SportType
): NormalizedMatch[] {
  const matches: NormalizedMatch[] = [];

  const lines = text.split("\n").filter((l) => l.trim());
  let currentMatch: Partial<FlashscoreMatch> = {};

  for (const line of lines) {
    if (line.startsWith("¬~AA÷")) {
      if (currentMatch.EVENT_ID) {
        matches.push(normalizeMatch(currentMatch as FlashscoreMatch, sport));
      }
      currentMatch = { EVENT_ID: line.replace("¬~AA÷", "") };
    } else if (line.startsWith("¬AE÷")) {
      currentMatch.HOME_NAME = line.replace("¬AE÷", "");
    } else if (line.startsWith("¬AF÷")) {
      currentMatch.AWAY_NAME = line.replace("¬AF÷", "");
    } else if (line.startsWith("¬AG÷")) {
      currentMatch.HOME_SCORE_CURRENT = line.replace("¬AG÷", "");
    } else if (line.startsWith("¬AH÷")) {
      currentMatch.AWAY_SCORE_CURRENT = line.replace("¬AH÷", "");
    } else if (line.startsWith("¬AD÷")) {
      const ts = parseInt(line.replace("¬AD÷", ""), 10);
      if (!isNaN(ts)) currentMatch.START_UTIME = ts;
    } else if (line.startsWith("¬AB÷")) {
      currentMatch.STAGE_TYPE = line.replace("¬AB÷", "");
    }
  }

  if (currentMatch.EVENT_ID) {
    matches.push(normalizeMatch(currentMatch as FlashscoreMatch, sport));
  }

  return matches;
}

function parseFlashscoreEvents(
  text: string,
  apiMatchId: string
): NormalizedEvent[] {
  const events: NormalizedEvent[] = [];
  const lines = text.split("\n").filter((l) => l.trim());

  let idx = 0;
  for (const line of lines) {
    const parts = line.split("÷");
    if (parts.length < 3) continue;

    const type = parts[0]?.replace("¬", "");
    const minute = parseInt(parts[1] || "0", 10) || 0;
    const player = parts[2] || null;
    const desc = parts[3] || null;

    events.push({
      apiEventId: `${apiMatchId}-${idx}`,
      eventType: mapEventType(type),
      minute,
      second: null,
      team: null,
      playerName: player,
      description: desc,
    });
    idx++;
  }

  return events;
}
