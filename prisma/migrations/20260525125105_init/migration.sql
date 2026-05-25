-- CreateEnum
CREATE TYPE "SportName" AS ENUM ('football', 'hockey', 'american_football', 'baseball');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('scheduled', 'live', 'halftime', 'break_period', 'finished', 'cancelled');

-- CreateEnum
CREATE TYPE "ApiSource" AS ENUM ('sofascore', 'fotmob', 'flashscore');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('goal', 'yellow_card', 'red_card', 'penalty', 'var_review', 'corner', 'substitution', 'other');

-- CreateEnum
CREATE TYPE "TeamSide" AS ENUM ('home', 'away');

-- CreateEnum
CREATE TYPE "UserTier" AS ENUM ('public', 'free', 'premium');

-- CreateEnum
CREATE TYPE "PeakZoneStatus" AS ENUM ('pending', 'active', 'expired');

-- CreateEnum
CREATE TYPE "ConfidenceLabel" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateTable
CREATE TABLE "sports" (
    "id" TEXT NOT NULL,
    "name" "SportName" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venues" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT,
    "country" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "timezone" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "sport_id" TEXT NOT NULL,
    "venue_id" TEXT,
    "home_team" TEXT NOT NULL,
    "away_team" TEXT NOT NULL,
    "scheduled_start" TIMESTAMPTZ NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'scheduled',
    "period" TEXT,
    "home_score" INTEGER NOT NULL DEFAULT 0,
    "away_score" INTEGER NOT NULL DEFAULT 0,
    "api_match_id" TEXT NOT NULL,
    "api_source" "ApiSource" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_events" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "event_type" "EventType" NOT NULL,
    "minute" INTEGER NOT NULL,
    "second" INTEGER,
    "team" "TeamSide",
    "player_name" TEXT,
    "description" TEXT,
    "api_event_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "tier" "UserTier" NOT NULL DEFAULT 'free',
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_tracked_matches" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_tracked_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "peak_zones" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "start_time" TIMESTAMPTZ NOT NULL,
    "end_time" TIMESTAMPTZ NOT NULL,
    "peak_time" TIMESTAMPTZ NOT NULL,
    "status" "PeakZoneStatus" NOT NULL DEFAULT 'pending',
    "confidence_score" DOUBLE PRECISION NOT NULL,
    "confidence_label" "ConfidenceLabel" NOT NULL,
    "is_merged" BOOLEAN NOT NULL DEFAULT false,
    "merged_from" JSONB,
    "triggers" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "peak_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "polling_logs" (
    "id" TEXT NOT NULL,
    "source" "ApiSource" NOT NULL,
    "action" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "polling_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sports_name_key" ON "sports"("name");

-- CreateIndex
CREATE INDEX "matches_status_idx" ON "matches"("status");

-- CreateIndex
CREATE INDEX "matches_scheduled_start_idx" ON "matches"("scheduled_start");

-- CreateIndex
CREATE UNIQUE INDEX "matches_api_match_id_api_source_key" ON "matches"("api_match_id", "api_source");

-- CreateIndex
CREATE INDEX "match_events_match_id_idx" ON "match_events"("match_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_events_api_event_id_match_id_key" ON "match_events"("api_event_id", "match_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_tracked_matches_user_id_match_id_key" ON "user_tracked_matches"("user_id", "match_id");

-- CreateIndex
CREATE INDEX "peak_zones_match_id_idx" ON "peak_zones"("match_id");

-- CreateIndex
CREATE INDEX "peak_zones_status_idx" ON "peak_zones"("status");

-- CreateIndex
CREATE INDEX "polling_logs_created_at_idx" ON "polling_logs"("created_at");

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_sport_id_fkey" FOREIGN KEY ("sport_id") REFERENCES "sports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_tracked_matches" ADD CONSTRAINT "user_tracked_matches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_tracked_matches" ADD CONSTRAINT "user_tracked_matches_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peak_zones" ADD CONSTRAINT "peak_zones_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
