import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser, publicAccess, AuthenticatedUser } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  try {
    const user: AuthenticatedUser =
      (await getAuthenticatedUser(request)) || publicAccess();

    const matches = await prisma.match.findMany({
      where: {
        status: { in: ["live", "halftime", "break_period"] },
      },
      include: {
        sport: { select: { name: true } },
        venue: true,
        events: {
          orderBy: { minute: "desc" },
          take: 5,
        },
        _count: { select: { events: true } },
      },
      orderBy: { scheduledStart: "asc" },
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
    console.error("Error fetching live matches:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
