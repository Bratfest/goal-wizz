import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, getMaxTrackedMatches } from "@/lib/middleware";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ matchId: string }> }
) {
  const result = await requireAuth(request);
  if (!result.authenticated) return result.response;

  try {
    const { matchId } = await params;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const maxTracked = getMaxTrackedMatches(
      result.user.tier,
      result.user.isAdmin
    );

    if (maxTracked !== Infinity) {
      const currentCount = await prisma.userTrackedMatch.count({
        where: { userId: result.user.id },
      });

      if (currentCount >= maxTracked) {
        return NextResponse.json(
          {
            error: `Maximum tracked matches reached (${maxTracked}). Upgrade your tier for unlimited tracking.`,
          },
          { status: 403 }
        );
      }
    }

    const existing = await prisma.userTrackedMatch.findUnique({
      where: {
        userId_matchId: {
          userId: result.user.id,
          matchId,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Match already tracked" },
        { status: 409 }
      );
    }

    const tracked = await prisma.userTrackedMatch.create({
      data: {
        userId: result.user.id,
        matchId,
      },
      include: {
        match: {
          include: {
            sport: { select: { name: true } },
            venue: true,
          },
        },
      },
    });

    return NextResponse.json(
      { message: "Match tracked successfully", tracked },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error tracking match:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ matchId: string }> }
) {
  const result = await requireAuth(request);
  if (!result.authenticated) return result.response;

  try {
    const { matchId } = await params;

    const existing = await prisma.userTrackedMatch.findUnique({
      where: {
        userId_matchId: {
          userId: result.user.id,
          matchId,
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Match not tracked" },
        { status: 404 }
      );
    }

    await prisma.userTrackedMatch.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ message: "Match untracked successfully" });
  } catch (error) {
    console.error("Error untracking match:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
