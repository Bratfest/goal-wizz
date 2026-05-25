import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser, publicAccess, AuthenticatedUser } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  try {
    const user: AuthenticatedUser =
      (await getAuthenticatedUser(request)) || publicAccess();

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const todayEnd = new Date();
    todayEnd.setUTCHours(23, 59, 59, 999);

    const matches = await prisma.match.findMany({
      where: {
        status: "finished",
        scheduledStart: {
          gte: todayStart,
          lte: todayEnd,
        },
      },
      include: {
        sport: { select: { name: true } },
        venue: true,
        _count: { select: { events: true } },
      },
      orderBy: { scheduledStart: "desc" },
    });

    return NextResponse.json({
      matches,
      meta: {
        tier: user.tier,
        advanceVisibilityMinutes: user.advanceVisibilityMinutes,
        count: matches.length,
      },
    });
  } catch (error) {
    console.error("Error fetching past matches:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
