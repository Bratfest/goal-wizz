# GoalWizz — Iteration 1

Backend foundation for GoalWizz, an astrology-based sports event prediction platform.

This iteration includes:
- PostgreSQL database schema (Prisma ORM)
- Sports API polling layer with multi-source fallback
- JWT-based authentication with tier system
- REST API endpoints for matches, users, and admin

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **Database:** PostgreSQL 14+
- **Cache:** Redis
- **Language:** TypeScript
- **ORM:** Prisma 7
- **Auth:** JWT (jose library)

## Prerequisites

- Node.js 20+
- PostgreSQL 14+
- Redis 6+

## Setup

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd goalwizz
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` with your values:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `NEXTAUTH_SECRET` | Secret for JWT signing (generate with `openssl rand -base64 32`) |
| `NEXTAUTH_URL` | Application base URL |
| `ADMIN_EMAIL` | Email that gets admin privileges on registration |

### 3. Set up the database

```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Seed with initial data (sports, admin user, sample match)
npm run db:seed
```

### 4. Start the development server

```bash
npm run dev
```

The API is available at `http://localhost:3000`.

### 5. Start the polling worker (optional)

The polling worker fetches live match data from sports APIs:

```bash
npm run worker
```

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register a new user |
| `POST` | `/api/auth/login` | Login and get JWT token |
| `POST` | `/api/auth/logout` | Logout (clears cookie) |
| `GET` | `/api/auth/me` | Get current user info |

### Matches

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/matches` | List upcoming + live matches |
| `GET` | `/api/matches/:id` | Single match detail |
| `GET` | `/api/matches/:id/events` | All events for a match |
| `GET` | `/api/matches/live` | Currently live matches |
| `GET` | `/api/matches/past` | Past matches (today) |

### User

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/user/tracked` | User's tracked matches |
| `POST` | `/api/user/tracked/:matchId` | Add tracked match |
| `DELETE` | `/api/user/tracked/:matchId` | Remove tracked match |

### Admin (requires `is_admin = true`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/matches` | All matches with full data |
| `GET` | `/api/admin/matches/:id/events` | All events including admin-only fields |
| `GET` | `/api/admin/logs` | Polling logs, API source switches |

### Worker (internal, requires worker secret)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/worker` | Control polling (start/stop/poll/fetch-upcoming) |

## Authentication

Uses JWT tokens. Authenticate via:
- **Cookie:** `auth-token` (set automatically on login)
- **Header:** `Authorization: Bearer <token>`

### User Tiers

| Tier | Description | Peak Zone Visibility | Max Tracked Matches |
|---|---|---|---|
| `public` | Not registered | 5 min ahead | 1 |
| `free` | Registered | 10 min ahead | Unlimited |
| `premium` | Paid user | Unlimited | Unlimited |
| Admin | `is_admin = true` | Unlimited + raw data | Unlimited |

## Sports API Sources

The polling worker uses unofficial APIs with automatic fallback:

1. **Sofascore** (primary) — All sports
2. **FotMob** (fallback) — Football only
3. **Flashscore** (fallback) — All sports

On primary source failure, the system automatically switches to fallbacks and logs the switch.

### Supported Sports

- Football (soccer)
- Hockey (ice hockey)
- American Football
- Baseball

### Event Types

Goals, yellow cards, red cards, penalties, VAR reviews, corners, substitutions.

Sport-specific scoring is normalized:
- Football/Hockey: `goal`
- American Football: touchdowns, field goals, safeties → `goal` with description
- Baseball: runs → `goal` with description

## Database Schema

See `prisma/schema.prisma` for the complete schema. Key entities:

- **Sports** — football, hockey, american_football, baseball
- **Venues** — with geolocation data
- **Matches** — with status tracking and API source reference
- **Match Events** — normalized from all API sources
- **Users** — with tier system and admin flag
- **User Tracked Matches** — junction table
- **Peak Zones** — schema only (logic in Iteration 2)
- **Polling Logs** — API activity tracking

## NPM Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run worker` | Start polling worker |
| `npm run db:migrate` | Run Prisma migrations |
| `npm run db:push` | Push schema to database |
| `npm run db:seed` | Seed database |
| `npm run db:generate` | Generate Prisma client |
| `npm run db:studio` | Open Prisma Studio |

## What's NOT in This Iteration

- Frontend UI (Iteration 3)
- Astrological calculations (Iteration 2)
- Peak Zone logic (Iteration 2)
- WebSocket / real-time push (Iteration 3)
- Admin dashboard UI (Iteration 4)
- Internationalization (Iteration 5)
