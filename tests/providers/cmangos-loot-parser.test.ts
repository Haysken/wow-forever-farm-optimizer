import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  classifyWorldObjectKind,
  parseCmangosGzipDump,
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

  it("aggregates creature and gameobject spawns across direct rows, spawn_entry, and spawn_group tables", async () => {
    const sqlDump = [
      // Direct spawn for #5431 (guid 100, respawn 300-300) and placeholder guids 200 & 201 (id=0, respawn 240-360)
      "INSERT INTO `creature` VALUES (100,5431,1,1,0,0,0,0,300,300,5,1),(200,0,0,1,0,0,0,0,240,360,5,1),(201,0,0,1,0,0,0,0,240,360,5,1);",
      "INSERT INTO `creature_spawn_entry` VALUES (200,5431);",
      // Shared spawn group 249 (Type=0 creature) mapping guid 201 to Scorpok Stinger #5988
      "INSERT INTO `spawn_group` VALUES (249,'Blasted Lands Fauna',0,0,0,0,0,0),(10,'Shared Vein',1,0,0,0,0,0);",
      "INSERT INTO `spawn_group_entry` VALUES (249,5988,0,0,0),(10,2744,0,0,0);",
      "INSERT INTO `spawn_group_spawn` VALUES (249,201,-1,0),(10,501,-1,0);",
      // Gameobject direct + gameobject_spawn_entry + spawn_group
      "INSERT INTO `gameobject` VALUES (500,2744,1,1,0,0,0,0,0,0,0,0,600,600),(501,0,1,1,0,0,0,0,0,0,0,0,600,600),(502,0,1,1,0,0,0,0,0,0,0,0,600,600);",
      "INSERT INTO `gameobject_spawn_entry` VALUES (502,2744);",
    ].join("\n");

    const parsed = await parseCmangosGzipDump(Readable.from([gzipSync(sqlDump)]));
    expect(parsed.creatureSpawns.get(5431)).toEqual({
      spawnCount: 2,
      respawnSecsMin: 270,
      respawnSecsMax: 330,
    });
    expect(parsed.creatureSpawns.get(5988)).toEqual({
      spawnCount: 1,
      respawnSecsMin: 240,
      respawnSecsMax: 360,
    });
    expect(parsed.worldObjectSpawns.get(2744)).toEqual({
      spawnCount: 3,
      respawnSecsMin: 600,
      respawnSecsMax: 600,
    });
  });

  it("isolates multi-group Junkbox reference subgroups so 0.1% epic weapons never inherit 100% poison-mat odds", () => {
    const refs = new Map<number, CmangosLootRow[]>([
      [
        16885,
        [
          // Group 4: 4 common poison mats (100% / 4 = 25% each)
          { entry: 16885, item: 2928, chanceOrQuestChance: 0, groupId: 4, mincountOrRef: 2, maxcount: 5 },
          { entry: 16885, item: 2930, chanceOrQuestChance: 0, groupId: 4, mincountOrRef: 2, maxcount: 5 },
          { entry: 16885, item: 8923, chanceOrQuestChance: 0, groupId: 4, mincountOrRef: 2, maxcount: 5 },
          { entry: 16885, item: 5173, chanceOrQuestChance: 0, groupId: 4, mincountOrRef: 2, maxcount: 5 },
          // Group 1: 3 epic weapons (0.1% / 3 = 0.0333% each)
          { entry: 16885, item: 14555, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
          { entry: 16885, item: 2163, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
          { entry: 16885, item: 1728, chanceOrQuestChance: 0, groupId: 1, mincountOrRef: 1, maxcount: 1 },
        ],
      ],
    ]);

    const heavyJunkboxRows: CmangosLootRow[] = [
      { entry: 16885, item: 4, chanceOrQuestChance: 100, groupId: 4, mincountOrRef: -16885, maxcount: 1 },
      { entry: 16885, item: 1, chanceOrQuestChance: 0.1, groupId: 1, mincountOrRef: -16885, maxcount: 1 },
    ];

    const resolved = resolveCmangosLootEntry(heavyJunkboxRows, refs, {
      maxReferenceSize: 65,
      minEffectiveRate: 0.0001,
    });
    const byId = new Map(resolved.map((r) => [r.itemId, r]));

    expect(byId.get(2928)?.dropRate).toBeCloseTo(0.25, 6);
    expect(byId.get(1728)?.dropRate).toBeCloseTo(0.001 / 3, 6);
    expect(byId.get(14555)?.dropRate).toBeCloseTo(0.001 / 3, 6);
  });
});
