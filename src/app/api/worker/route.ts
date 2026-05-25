import { NextRequest, NextResponse } from "next/server";
import { getPollingManager } from "@/services/polling-manager";

const WORKER_SECRET = process.env.NEXTAUTH_SECRET || "dev-secret";

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${WORKER_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { action } = body;

    const manager = getPollingManager();

    switch (action) {
      case "start":
        await manager.start();
        return NextResponse.json({ message: "Polling started" });

      case "stop":
        await manager.stop();
        return NextResponse.json({ message: "Polling stopped" });

      case "poll":
        await manager.pollLiveMatches();
        return NextResponse.json({ message: "Poll cycle completed" });

      case "fetch-upcoming":
        await manager.fetchUpcomingMatches();
        return NextResponse.json({ message: "Upcoming matches fetched" });

      default:
        return NextResponse.json(
          { error: "Invalid action. Use: start, stop, poll, fetch-upcoming" },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error("Worker error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${WORKER_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    status: "ready",
    endpoints: {
      start: "POST /api/worker { action: 'start' }",
      stop: "POST /api/worker { action: 'stop' }",
      poll: "POST /api/worker { action: 'poll' }",
      fetchUpcoming: "POST /api/worker { action: 'fetch-upcoming' }",
    },
  });
}
