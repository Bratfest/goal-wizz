import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  const result = await requireAdmin(request);
  if (!result.authenticated) return result.response;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const sport = searchParams.get("sport");
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "50", 10);

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (sport) where.sport = { name: sport };

    const [matches, total] = await Promise.all([
      prisma.match.findMany({
        where,
        include: {
          sport: true,
          venue: true,
          events: {
            orderBy: { minute: "asc" },
          },
          peakZones: true,
          _count: { select: { events: true, trackedBy: true } },
        },
        orderBy: { scheduledStart: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.match.count({ where }),
    ]);

    return NextResponse.json({
      matches,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching admin matches:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
