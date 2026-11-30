import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabaseUrl } from "@/db";
import { computeWorldObjectRankings } from "@/db/container-and-objects-service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  marketId: z.string().min(2).default("us:0"),
  nodesPerHour: z.coerce.number().positive().max(2000).default(30),
  hourlyExpensesCopper: z.coerce.number().min(0).default(0),
  commissionOverride: z.coerce.number().min(0).max(0.95).optional(),
  objectKind: z.string().optional(),
  minSpawns: z.coerce.number().int().min(0).optional(),
  capKphBySpawns: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  sortBy: z.enum(["egph_adjusted", "egph_gross", "spawns"]).optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export async function GET(request: NextRequest) {
  if (!hasDatabaseUrl()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }

  const parsed = querySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid parameters", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const data = await computeWorldObjectRankings(parsed.data);
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to compute world object rankings",
      },
      { status: 500 }
    );
  }
}
