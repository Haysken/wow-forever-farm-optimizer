import { describe, expect, it } from "vitest";
import {
  aggregateZoneSourceDiversity,
  computeEffectiveKph,
  computeSpawnCapacity,
  formatRespawnDuration,
} from "@/domain/profitability/spawn-density";

describe("spawn-density (spawn quantity, respawn cap & zone diversity)", () => {
  it("computes spawn capacity, density tier, and caps KPH for scarce/rare mobs", () => {
    // Surf Glider: 115 spawns, 300s respawn -> 1380/hr max (abundant)
    const surf = computeSpawnCapacity(115, 300, 300);
    expect(surf.densityTier).toBe("abundant");
    expect(surf.maxKillsPerHour).toBe(1380);
    expect(computeEffectiveKph(60, surf, true)).toBe(60);

    // Rare mob: 1 spawn, 12.5h respawn (45000s) -> 0.08/hr max
    const rare = computeSpawnCapacity(1, 45_000, 45_000);
    expect(rare.densityTier).toBe("very_rare");
    expect(rare.maxKillsPerHour).toBe(0.1);
    expect(computeEffectiveKph(60, rare, true)).toBe(0.1);
    expect(computeEffectiveKph(60, rare, false)).toBe(60);

    // Formatting durations
    expect(formatRespawnDuration(45)).toBe("45s");
    expect(formatRespawnDuration(300)).toBe("5m");
    expect(formatRespawnDuration(45_000)).toBe("13h");
  });

  it("aggregates zone-level mob diversity & total spawn counts per zone", () => {
    const zones = aggregateZoneSourceDiversity([
      {
        creatureId: 5431,
        creatureName: "Surf Glider",
        zoneName: "Tanaris",
        dropRate: 0.39,
        spawnCount: 115,
        avgRespawnSecs: 300,
      },
      {
        creatureId: 5432,
        creatureName: "Giant Surf Glider",
        zoneName: "Tanaris",
        dropRate: 0.41,
        spawnCount: 17,
        avgRespawnSecs: 430,
      },
      {
        creatureId: 2505,
        creatureName: "Saltwater Snapjaw",
        zoneName: "The Hinterlands",
        dropRate: 0.4,
        spawnCount: 22,
        avgRespawnSecs: 300,
      },
    ]);

    expect(zones).toHaveLength(2);
    expect(zones[0]).toMatchObject({
      zoneName: "Tanaris",
      distinctCreatureTypes: 2,
      totalSpawnsInZone: 132,
      densityTier: "abundant",
    });
    expect(zones[0]?.expectedDropsPerSweep).toBeCloseTo(115 * 0.39 + 17 * 0.41, 1);
    expect(zones[1]?.zoneName).toBe("The Hinterlands");
  });
});
