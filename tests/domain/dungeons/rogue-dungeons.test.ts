import { describe, expect, it } from "vitest";
import {
  calculateRogueDungeonRunProfitability,
  CLASSIC_INSTANCE_LOCKOUT_PER_HOUR,
  ROGUE_SOLO_DUNGEON_ROUTES,
  type EvaluatedActivitySource,
  type RogueDungeonRouteSpec,
} from "@/domain/dungeons/rogue-dungeons";

describe("rogue solo dungeon profitability engine", () => {
  const sampleRoute: RogueDungeonRouteSpec = {
    id: "test-dungeon",
    dungeonName: "Test Depths",
    wingOrRoute: "Pickpocket + Coffer + Herb + Boss",
    zone: "Test Zone",
    mapId: 230,
    recommendedRogueLevel: 60,
    dungeonLevelRange: "55–60",
    difficulty: "Moderate",
    estimatedMinutesPerRun: 10, // 6 runs/hr raw -> capped at 5/hr when lockout enforced
    techniques: ["pickpocket", "lockpicking", "stealth_herbalism", "boss_solo"],
    minLockpicking: 250,
    optionalProfessions: ["Herbalism"],
    recommendedSpec: "Subtlety",
    stealthHazards: [],
    routeSummary: "Test route",
    tacticalSteps: [],
    activities: [
      {
        kind: "pickpocket",
        targetId: 8891,
        label: "Guard (PP)",
        category: "pickpocket",
        countPerRun: 20,
      },
      {
        kind: "world_object",
        targetId: 160836,
        label: "Relic Coffer",
        category: "lockpicking",
        countPerRun: 4,
        requiredLockpicking: 250,
      },
      {
        kind: "world_object",
        targetId: 142144,
        label: "Ghost Mushroom",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 245,
        optional: true,
      },
      {
        kind: "kill",
        targetId: 9499,
        label: "Boss",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
      },
    ],
  };

  const sources = new Map<string, EvaluatedActivitySource>([
    [
      "pickpocket:8891",
      {
        key: "pickpocket:8891",
        kind: "pickpocket",
        targetId: 8891,
        targetName: "Guard",
        expectedAdjCopperPerAction: 500, // 5s per pickpocket -> 1g across 20
        expectedGrossCopperPerAction: 600,
        rawCoinPerActionCopper: 200,
        vendorPerActionCopper: 100,
        ahAdjPerActionCopper: 200,
        containerCoinPerActionCopper: 50,
        hasData: true,
        drops: [
          {
            itemId: 13446,
            itemName: "Major Healing Potion",
            quality: 1,
            dropRate: 0.1,
            avgQty: 1,
            unitGrossCopper: 2000,
            channel: "auction_house",
            expectedAdjCopperPerAction: 200,
            expectedGrossCopperPerAction: 250,
            source: "cmangos",
          },
        ],
      },
    ],
    [
      "world_object:160836",
      {
        key: "world_object:160836",
        kind: "world_object",
        targetId: 160836,
        targetName: "Relic Coffer",
        expectedAdjCopperPerAction: 5000, // 50s -> 2g across 4
        expectedGrossCopperPerAction: 5500,
        rawCoinPerActionCopper: 0,
        vendorPerActionCopper: 2000,
        ahAdjPerActionCopper: 3000,
        containerCoinPerActionCopper: 1000,
        hasData: true,
        drops: [],
      },
    ],
    [
      "world_object:142144",
      {
        key: "world_object:142144",
        kind: "world_object",
        targetId: 142144,
        targetName: "Ghost Mushroom",
        expectedAdjCopperPerAction: 10_000, // 1g -> 3g across 3
        expectedGrossCopperPerAction: 12_000,
        rawCoinPerActionCopper: 0,
        vendorPerActionCopper: 0,
        ahAdjPerActionCopper: 10_000,
        containerCoinPerActionCopper: 0,
        hasData: true,
        drops: [],
      },
    ],
    [
      "kill:9499",
      {
        key: "kill:9499",
        kind: "kill",
        targetId: 9499,
        targetName: "Boss",
        expectedAdjCopperPerAction: 40_000, // 4g
        expectedGrossCopperPerAction: 45_000,
        rawCoinPerActionCopper: 5000,
        vendorPerActionCopper: 35_000,
        ahAdjPerActionCopper: 0,
        containerCoinPerActionCopper: 0,
        hasData: true,
        drops: [],
      },
    ],
  ]);

  it("enforces Classic 5 runs/hour instance lockout and sums all active categories", () => {
    const res = calculateRogueDungeonRunProfitability(sampleRoute, sources, {
      lockpickingSkill: 300,
      herbalismSkill: 300,
      miningSkill: 0,
      includeBossKills: true,
      enforceLockout: true,
      hourlyExpensesCopper: 10_000, // 1g/hr expenses
      marketFaction: "unified",
      commissionRate: 0.05,
    });

    // 1g (PP) + 2g (Coffer) + 3g (Herb) + 4g (Boss) = 10g/run = 100_000c
    expect(res.goldPerRunAdjustedCopper).toBe(100_000);
    expect(res.runsPerHourRaw).toBe(6);
    expect(res.effectiveRunsPerHour).toBe(CLASSIC_INSTANCE_LOCKOUT_PER_HOUR);
    expect(res.isLockoutCapped).toBe(true);
    // 10g * 5 runs/hr - 1g expenses = 49g/hr = 490_000c
    expect(res.goldPerHourAdjustedCopper).toBe(490_000);
    expect(res.breakdownByCategory.pickpocketAdjCopper).toBe(10_000);
    expect(res.breakdownByCategory.lockpickingAdjCopper).toBe(20_000);
    expect(res.breakdownByCategory.herbalismAdjCopper).toBe(30_000);
    expect(res.breakdownByCategory.bossKillAdjCopper).toBe(40_000);
    expect(res.topDropsPerRun[0]?.itemId).toBe(13446);
    expect(res.topDropsPerRun[0]?.expectedQtyPerRun).toBe(2);
  });

  it("skips locked chests, herbs, and combat kills when the Rogue lacks skill or disables combat", () => {
    const res = calculateRogueDungeonRunProfitability(sampleRoute, sources, {
      lockpickingSkill: 150, // < 250 -> skips Relic Coffer
      herbalismSkill: 0, // < 245 -> skips Ghost Mushroom
      miningSkill: 0,
      includeBossKills: false, // skips Boss
      enforceLockout: false, // 6 runs/hr uncapped
      hourlyExpensesCopper: 0,
      marketFaction: "unified",
      commissionRate: 0.05,
    });

    expect(res.activeActivityCount).toBe(1);
    expect(res.goldPerRunAdjustedCopper).toBe(10_000); // only Pickpocket!
    expect(res.effectiveRunsPerHour).toBe(6);
    expect(res.isLockoutCapped).toBe(false);
    expect(res.goldPerHourAdjustedCopper).toBe(60_000);
    expect(
      res.activities.find((a) => a.targetId === 160836)?.skippedReason
    ).toBe("Requires Lockpicking 250");
    expect(
      res.activities.find((a) => a.targetId === 142144)?.skippedReason
    ).toBe("Requires Herbalism 245");
    expect(
      res.activities.find((a) => a.targetId === 9499)?.skippedReason
    ).toBe("Solo combat kills disabled");
  });

  it("ships a comprehensive catalog of soloable Rogue dungeon routes with valid unique IDs", () => {
    expect(ROGUE_SOLO_DUNGEON_ROUTES.length).toBeGreaterThanOrEqual(15);
    const ids = new Set(ROGUE_SOLO_DUNGEON_ROUTES.map((r) => r.id));
    expect(ids.size).toBe(ROGUE_SOLO_DUNGEON_ROUTES.length);
    for (const r of ROGUE_SOLO_DUNGEON_ROUTES) {
      expect(r.activities.length).toBeGreaterThan(0);
      expect(r.estimatedMinutesPerRun).toBeGreaterThan(0);
    }
  });
});
