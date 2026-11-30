import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabaseUrl } from "@/db";
import { computeRogueSoloDungeonRankings } from "@/db/rogue-dungeon-service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  marketId: z.string().min(2).default("us:0"),
  lockpickingSkill: z.coerce.number().int().min(0).max(300).default(300),
  herbalismSkill: z.coerce.number().int().min(0).max(300).default(300),
  miningSkill: z.coerce.number().int().min(0).max(300).default(0),
  includeBossKills: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? true : v === "true")),
  enforceLockout: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? true : v === "true")),
  hourlyExpensesCopper: z.coerce.number().min(0).default(0),
  commissionOverride: z.coerce.number().min(0).max(0.95).optional(),
  technique: z
    .enum([
      "pickpocket",
      "lockpicking",
      "stealth_herbalism",
      "stealth_mining",
      "boss_solo",
      "chest_run",
      "grave_farm",
    ])
    .optional(),
  difficulty: z.enum(["Easy", "Moderate", "Advanced"]).optional(),
  maxLevel: z.coerce.number().int().min(1).max(60).optional(),
  search: z.string().optional(),
  sortBy: z
    .enum([
      "gold_per_hour_adj",
      "gold_per_run_adj",
      "gold_per_hour_gross",
      "quickest_run",
      "level",
    ])
    .default("gold_per_hour_adj"),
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
      { error: "Invalid query parameters", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const data = await computeRogueSoloDungeonRankings(parsed.data);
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
            : "Failed to compute Rogue solo dungeon runs",
      },
      { status: 500 }
    );
  }
}
