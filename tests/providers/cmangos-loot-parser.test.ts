import { describe, expect, it } from "vitest";
import {
  classifyWorldObjectKind,
  parseSqlValueTuples,
  resolveCmangosLootEntry,
  type CmangosLootRow,
} from "@/providers/cmangos-loot-parser";

describe("cmangos-loot-parser", () => {
  it("parses SQL value tuples containing escaped quotes, commas, and parentheses", () => {
    const body =
      "(5431,3712,39.1373,0,1,1,0,'Turtle Meat'),(5431,60319,0.01,0,-60319,1,0,'NPC LOOT (Purple, Bob\\'s Drop)');";
    const tuples = parseSqlValueTuples(body);
    expect(tuples).toHaveLength(2);
    expect(tuples[0]).toEqual([
      "5431",
      "3712",
      "39.1373",
      "0",
      "1",
      "1",
      "0",
      "Turtle Meat",
    ]);
    expect(tuples[1]?.[7]).toBe("NPC LOOT (Purple, Bob's Drop)");
  });

  it("resolves groupid equal-split chances, compact references, and skips huge generic world-drop pools", () => {
    const refs = new Map<number, CmangosLootRow[]>([
      [
        100,
        [
          { entry: 100, item: 10, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
          { entry: 100, item: 11, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
        ],
      ],
      [
        999,
        Array.from({ length: 60 }, (_, idx) => ({
          entry: 999,
          item: 5000 + idx,
          chanceOrQuestChance: 0,
          groupId: 1,
          mincountOrRef: 1,
          maxcount: 1,
        })),
      ],
    ]);

    const rows: CmangosLootRow[] = [
      // Independent 40% drop
      { entry: 1, item: 8393, chanceOrQuestChance: 40, groupId: 0, mincountOrRef: 1, maxcount: 1 },
      // Group 1: 20% explicit + two 0% items splitting remaining 80% -> 40% each
      { entry: 1, item: 20, chanceOrQuestChance: 20, groupId: 1, mincountOrRef: 1, maxcount: 2 },
      { entry: 1, item: 21, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
      { entry: 1, item: 22, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
      // Compact reference (10% chance -> 5% each of item 10 and 11)
      { entry: 1, item: 100, chanceOrQuestChance: 10, groupId: 0, mincountOrRef: -100, maxcount: 1 },
      // Huge world-drop reference (> 45 items) -> skipped
      { entry: 1, item: 999, chanceOrQuestChance: 1, groupId: 0, mincountOrRef: -999, maxcount: 1 },
    ];

    const resolved = resolveCmangosLootEntry(rows, refs);
    const byId = new Map(resolved.map((r) => [r.itemId, r]));

    expect(byId.get(8393)?.dropRate).toBeCloseTo(0.4, 6);
    expect(byId.get(20)).toMatchObject({ dropRate: 0.2, minQty: 1, maxQty: 2, avgQty: 1.5 });
    expect(byId.get(21)?.dropRate).toBeCloseTo(0.4, 6);
    expect(byId.get(22)?.dropRate).toBeCloseTo(0.4, 6);
    expect(byId.get(10)?.dropRate).toBeCloseTo(0.05, 6);
    expect(byId.get(11)?.dropRate).toBeCloseTo(0.05, 6);
    expect(byId.has(5000)).toBe(false);
  });

  it("classifies harvestable world object kinds accurately", () => {
    expect(classifyWorldObjectKind("Giant Clam")).toBe("clam");
    expect(classifyWorldObjectKind("Rich Thorium Vein")).toBe("vein");
    expect(classifyWorldObjectKind("Black Lotus")).toBe("herb");
    expect(classifyWorldObjectKind("Solid Chest")).toBe("chest");
  });
});
