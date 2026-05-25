import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await requireAdmin(request);
  if (!result.authenticated) return result.response;

  try {
    const { id } = await params;

    const match = await prisma.match.findUnique({
      where: { id },
      include: {
        sport: true,
        venue: true,
      },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const events = await prisma.matchEvent.findMany({
      where: { matchId: id },
      orderBy: [{ minute: "asc" }, { second: "asc" }],
    });

    return NextResponse.json({
      match,
      events,
      meta: {
        totalEvents: events.length,
        apiSource: match.apiSource,
        apiMatchId: match.apiMatchId,
      },
    });
  } catch (error) {
    console.error("Error fetching admin match events:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
