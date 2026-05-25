import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  const result = await requireAuth(request);
  if (!result.authenticated) return result.response;

  try {
    const tracked = await prisma.userTrackedMatch.findMany({
      where: { userId: result.user.id },
      include: {
        match: {
          include: {
            sport: { select: { name: true } },
            venue: true,
            _count: { select: { events: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      tracked,
      meta: {
        tier: result.user.tier,
        advanceVisibilityMinutes: result.user.advanceVisibilityMinutes,
        count: tracked.length,
      },
    });
  } catch (error) {
    console.error("Error fetching tracked matches:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
