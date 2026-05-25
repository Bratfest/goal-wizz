/**
 * Standalone polling worker.
 * Run with: npx tsx src/worker.ts
 *
 * This worker runs independently of the Next.js server and handles:
 * - Fetching upcoming matches every 30 minutes
 * - Polling live matches every 18 seconds
 * - Automatic fallback between API sources
 */

import "dotenv/config";
import { getPollingManager } from "./services/polling-manager";

async function main() {
  console.log("GoalWizz Polling Worker starting...");
  console.log(`Database: ${process.env.DATABASE_URL ? "configured" : "NOT SET"}`);
  console.log(`Redis: ${process.env.REDIS_URL || "redis://localhost:6379"}`);

  const manager = getPollingManager();

  process.on("SIGINT", async () => {
    console.log("\nShutting down polling worker...");
    await manager.stop();
    process.exit(0);
  });

  process.on("SIGTERM", async () => {
    console.log("\nShutting down polling worker...");
    await manager.stop();
    process.exit(0);
  });

  await manager.start();
  console.log("Polling worker is running. Press Ctrl+C to stop.");
}

main().catch((error) => {
  console.error("Worker failed to start:", error);
  process.exit(1);
});
