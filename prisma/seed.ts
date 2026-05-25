import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { hash } from "bcryptjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter }) as PrismaClient;

async function main() {
  console.log("Seeding database...");

  // Create sports
  const sports = ["football", "hockey", "american_football", "baseball"] as const;
  for (const name of sports) {
    await prisma.sport.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    console.log(`  Sport: ${name}`);
  }

  // Create admin user
  const adminEmail = process.env.ADMIN_EMAIL || "startmebig@gmail.com";
  const adminPassword = await hash("admin123", 12);
  await prisma.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      passwordHash: adminPassword,
      tier: "premium",
      isAdmin: true,
    },
    update: {
      isAdmin: true,
      tier: "premium",
    },
  });
  console.log(`  Admin user: ${adminEmail}`);

  // Create sample venue
  const venue = await prisma.venue.upsert({
    where: { id: "sample-venue-1" },
    create: {
      id: "sample-venue-1",
      name: "Wembley Stadium",
      city: "London",
      country: "England",
      latitude: 51.556,
      longitude: -0.2795,
      timezone: "Europe/London",
    },
    update: {},
  });
  console.log(`  Venue: ${venue.name}`);

  const footballSport = await prisma.sport.findUnique({
    where: { name: "football" },
  });

  if (footballSport) {
    // Create sample match
    const match = await prisma.match.upsert({
      where: {
        apiMatchId_apiSource: {
          apiMatchId: "sample-match-1",
          apiSource: "sofascore",
        },
      },
      create: {
        sportId: footballSport.id,
        venueId: venue.id,
        homeTeam: "England",
        awayTeam: "Brazil",
        scheduledStart: new Date(Date.now() + 2 * 60 * 60 * 1000),
        status: "scheduled",
        homeScore: 0,
        awayScore: 0,
        apiMatchId: "sample-match-1",
        apiSource: "sofascore",
      },
      update: {},
    });
    console.log(`  Sample match: ${match.homeTeam} vs ${match.awayTeam}`);
  }

  console.log("Seeding complete!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
