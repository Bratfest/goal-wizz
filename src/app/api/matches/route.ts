import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthenticatedUser,
  publicAccess,
  AuthenticatedUser,
} from "@/lib/middleware";

export async function GET(request: NextRequest) {
  try {
    const user: AuthenticatedUser =
      (await getAuthenticatedUser(request)) || publicAccess();

    const now = new Date();
    const matches = await prisma.match.findMany({
      where: {
        OR: [
          { status: "live" },
          { status: "halftime" },
          { status: "break_period" },
          { scheduledStart: { gte: now } },
        ],
      },
      include: {
        sport: { select: { name: true } },
        venue: true,
        _count: { select: { events: true } },
      },
      orderBy: { scheduledStart: "asc" },
    });

    return NextResponse.json({
      matches,
      meta: {
        tier: user.tier,
        advanceVisibilityMinutes: user.advanceVisibilityMinutes,
      },
    });
  } catch (error) {
    console.error("Error fetching matches:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
