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
      include: {
        sport: { select: { name: true } },
        venue: true,
        events: {
          orderBy: { minute: "asc" },
        },
        _count: { select: { peakZones: true } },
      },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    return NextResponse.json({
      match,
      meta: {
        tier: user.tier,
        advanceVisibilityMinutes: user.advanceVisibilityMinutes,
      },
    });
  } catch (error) {
    console.error("Error fetching match:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
