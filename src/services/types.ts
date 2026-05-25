export type SportType = "football" | "hockey" | "american_football" | "baseball";

export type NormalizedMatchStatus =
  | "scheduled"
  | "live"
  | "halftime"
  | "break_period"
  | "finished"
  | "cancelled";

export type NormalizedEventType =
  | "goal"
  | "yellow_card"
  | "red_card"
  | "penalty"
  | "var_review"
  | "corner"
  | "substitution"
  | "other";

export type TeamSide = "home" | "away";

export type ApiSourceName = "sofascore" | "fotmob" | "flashscore";

export interface NormalizedMatch {
  apiMatchId: string;
  apiSource: ApiSourceName;
  sport: SportType;
  homeTeam: string;
  awayTeam: string;
  scheduledStart: Date;
  status: NormalizedMatchStatus;
  period: string | null;
  homeScore: number;
  awayScore: number;
  venue: {
    name: string;
    city: string | null;
    country: string | null;
    latitude: number | null;
    longitude: number | null;
    timezone: string | null;
  } | null;
}

export interface NormalizedEvent {
  apiEventId: string;
  eventType: NormalizedEventType;
  minute: number;
  second: number | null;
  team: TeamSide | null;
  playerName: string | null;
  description: string | null;
}

export interface SportsApiProvider {
  name: ApiSourceName;
  fetchUpcomingMatches(sport: SportType): Promise<NormalizedMatch[]>;
  fetchLiveMatches(sport: SportType): Promise<NormalizedMatch[]>;
  fetchMatchEvents(apiMatchId: string, sport: SportType): Promise<NormalizedEvent[]>;
  fetchMatchDetail(apiMatchId: string, sport: SportType): Promise<NormalizedMatch | null>;
  isAvailable(): Promise<boolean>;
}
