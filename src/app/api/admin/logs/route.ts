import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  const result = await requireAdmin(request);
  if (!result.authenticated) return result.response;

  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "100", 10);
    const source = searchParams.get("source");
    const action = searchParams.get("action");

    const where: Record<string, unknown> = {};
    if (source) where.source = source;
    if (action) where.action = action;

    const [logs, total] = await Promise.all([
      prisma.pollingLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.pollingLog.count({ where }),
    ]);

    return NextResponse.json({
      logs,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching polling logs:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
