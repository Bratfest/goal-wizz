import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser, publicAccess, AuthenticatedUser } from "@/lib/middleware";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user: AuthenticatedUser =
      (await getAuthenticatedUser(request)) || publicAccess();

    const match = await prisma.match.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const events = await prisma.matchEvent.findMany({
      where: { matchId: id },
      orderBy: [{ minute: "asc" }, { second: "asc" }],
    });

    return NextResponse.json({
      events,
      meta: {
        tier: user.tier,
        advanceVisibilityMinutes: user.advanceVisibilityMinutes,
      },
    });
  } catch (error) {
    console.error("Error fetching match events:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
