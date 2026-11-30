import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

export interface CmangosLootRow {
  entry: number;
  item: number;
  chanceOrQuestChance: number;
  groupId: number;
  mincountOrRef: number;
  maxcount: number;
}

export interface CmangosCreatureMeta {
  entry: number;
  minHealth: number | null;
  maxHealth: number | null;
  minGold: number | null;
  maxGold: number | null;
  lootId: number;
  pickpocketLootId: number;
  skinningLootId: number;
}

export interface CmangosWorldObjectMeta {
  entry: number;
  name: string;
  objectKind: "clam" | "herb" | "vein" | "chest" | "object";
  lootId: number;
}

export interface ResolvedCmangosDrop {
  itemId: number;
  dropRate: number; // (0, 1]
  minQty: number;
  maxQty: number;
  avgQty: number;
  isQuestFlagged: boolean;
}

/**
 * Parses a MySQL `INSERT INTO ... VALUES (...),(...);` line into an array of field tuples.
 * Handles single-quoted strings containing escaped quotes (`\'`), commas, and parentheses.
 */
export function parseSqlValueTuples(valuesBody: string): string[][] {
  const tuples: string[][] = [];
  let i = 0;
  const len = valuesBody.length;

  while (i < len) {
    // Advance to next '('
    while (i < len && valuesBody[i] !== "(") i++;
    if (i >= len) break;
    i++; // skip '('

    const fields: string[] = [];
    let current = "";
    let inString = false;

    while (i < len) {
      const ch = valuesBody[i]!;
      if (inString) {
        if (ch === "\\" && i + 1 < len) {
          current += valuesBody[i + 1]!;
          i += 2;
          continue;
        }
        if (ch === "'") {
          if (i + 1 < len && valuesBody[i + 1] === "'") {
            current += "'";
            i += 2;
            continue;
          }
          inString = false;
          i++;
          continue;
        }
        current += ch;
        i++;
      } else {
        if (ch === "'") {
          inString = true;
          i++;
        } else if (ch === ",") {
          fields.push(current.trim());
          current = "";
          i++;
        } else if (ch === ")") {
          fields.push(current.trim());
          tuples.push(fields);
          i++;
          break;
        } else {
          current += ch;
          i++;
        }
      }
    }
  }

  return tuples;
}

export function classifyWorldObjectKind(
  name: string
): "clam" | "herb" | "vein" | "chest" | "object" {
  const lower = name.toLowerCase();
  if (lower.includes("clam")) return "clam";
  if (
    lower.includes("vein") ||
    lower.includes("deposit") ||
    lower.includes("ooze covered")
  ) {
    return "vein";
  }
  if (
    lower.includes("chest") ||
    lower.includes("footlocker") ||
    lower.includes("crate") ||
    lower.includes("trunk") ||
    lower.includes("cache")
  ) {
    return "chest";
  }
  if (
    lower.includes("lotus") ||
    lower.includes("dreamfoil") ||
    lower.includes("plaguebloom") ||
    lower.includes("silversage") ||
    lower.includes("icecap") ||
    lower.includes("mushroom") ||
    lower.includes("bloom") ||
    lower.includes("leaf") ||
    lower.includes("weed") ||
    lower.includes("thorn") ||
    lower.includes("moss") ||
    lower.includes("sage") ||
    lower.includes("kelp") ||
    lower.includes("root") ||
    lower.includes("grass") ||
    lower.includes("blossom") ||
    lower.includes("gromsblood") ||
    lower.includes("arthas' tears") ||
    lower.includes("sansam") ||
    lower.includes("whisker") ||
    lower.includes("mageroyal") ||
    lower.includes("bruiseweed") ||
    lower.includes("kingsblood") ||
    lower.includes("fadeleaf") ||
    lower.includes("wildvine")
  ) {
    return "herb";
  }
  return "object";
}

/**
 * Resolves a CMaNGOS loot entry using official MaNGOS groupid & reference semantics:
 * - groupid === 0: each row rolls independently at abs(ChanceOrQuestChance) / 100
 * - groupid > 0: mutually exclusive group; explicit positive chances keep their value,
 *   and rows with chance === 0 split the remaining (100 - sumExplicit) equally.
 * - mincountOrRef < 0: reference into `reference_loot_template` (rolled `maxcount` times);
 *   huge generic world-drop reference pools (> maxReferenceSize items) are skipped to
 *   prevent polluting every creature with hundreds of 0.001% generic world drops.
 */
export function resolveCmangosLootEntry(
  rows: readonly CmangosLootRow[],
  references: ReadonlyMap<number, readonly CmangosLootRow[]>,
  options: {
    maxReferenceSize?: number;
    minEffectiveRate?: number;
    depth?: number;
  } = {}
): ResolvedCmangosDrop[] {
  const maxRefSize = options.maxReferenceSize ?? 45;
  const minEffectiveRate = options.minEffectiveRate ?? 0.0005;
  const depth = options.depth ?? 0;
  if (depth > 3 || rows.length === 0) return [];

  // Partition rows by groupId
  const groups = new Map<number, CmangosLootRow[]>();
  for (const r of rows) {
    let list = groups.get(r.groupId);
    if (!list) {
      list = [];
      groups.set(r.groupId, list);
    }
    list.push(r);
  }

  const combined = new Map<number, ResolvedCmangosDrop>();

  const addDrop = (
    itemId: number,
    rate: number,
    minQty: number,
    maxQty: number,
    isQuestFlagged: boolean
  ) => {
    if (rate <= 0 || !Number.isFinite(rate)) return;
    const clampedRate = Math.min(1, rate);
    const avgQty = (Math.max(1, minQty) + Math.max(1, maxQty)) / 2;
    const existing = combined.get(itemId);
    if (!existing) {
      combined.set(itemId, {
        itemId,
        dropRate: clampedRate,
        minQty: Math.max(1, minQty),
        maxQty: Math.max(1, maxQty),
        avgQty,
        isQuestFlagged,
      });
    } else {
      // Combine independent chances: 1 - (1 - p1)(1 - p2)
      const mergedRate = Math.min(
        1,
        1 - (1 - existing.dropRate) * (1 - clampedRate)
      );
      existing.dropRate = mergedRate;
      existing.minQty = Math.min(existing.minQty, Math.max(1, minQty));
      existing.maxQty = Math.max(existing.maxQty, Math.max(1, maxQty));
      existing.avgQty = (existing.minQty + existing.maxQty) / 2;
      existing.isQuestFlagged = existing.isQuestFlagged && isQuestFlagged;
    }
  };

  for (const [groupId, groupRows] of groups.entries()) {
    let zeroSplitChance = 0;
    if (groupId > 0) {
      let explicitSum = 0;
      let zeroCount = 0;
      for (const r of groupRows) {
        const absCh = Math.abs(r.chanceOrQuestChance);
        if (absCh === 0) zeroCount += 1;
        else explicitSum += absCh;
      }
      if (zeroCount > 0) {
        zeroSplitChance = Math.max(0, 100 - explicitSum) / zeroCount;
      }
    }

    for (const r of groupRows) {
      const isQuestFlagged = r.chanceOrQuestChance < 0;
      const absCh = Math.abs(r.chanceOrQuestChance);
      const pct = absCh === 0 && groupId > 0 ? zeroSplitChance : absCh;
      const prob = Math.min(1, Math.max(0, pct / 100));
      if (prob <= 0) continue;

      if (r.mincountOrRef < 0) {
        const refId = -r.mincountOrRef;
        const allRefRows = references.get(refId);
        if (!allRefRows || allRefRows.length === 0) {
          continue;
        }
        // CMaNGOS multi-group reference tables (e.g. Junkboxes 16882–16885) have multiple parent
        // rows pointing to the same -refId with `item === groupId` selecting ONE specific subgroup
        // inside `reference_loot_template` (e.g., group 4 = 100% poisons, group 1 = 0.1% epics).
        const isSubgroupReference =
          r.groupId > 0 &&
          r.item === r.groupId &&
          allRefRows.some((rr) => rr.groupId === r.groupId) &&
          allRefRows.some((rr) => rr.groupId !== r.groupId);
        const refRows = isSubgroupReference
          ? allRefRows.filter((rr) => rr.groupId === r.groupId)
          : allRefRows;
        if (refRows.length === 0 || refRows.length > maxRefSize) {
          continue;
        }
        const rolls = Math.max(1, Math.min(10, r.maxcount));
        const nested = resolveCmangosLootEntry(refRows, references, {
          maxReferenceSize: maxRefSize,
          minEffectiveRate: 0,
          depth: depth + 1,
        });
        for (const n of nested) {
          // Probability of dropping at least once across `rolls` rolls, weighted by parent prob
          const singleRollP = Math.min(1, prob * n.dropRate);
          const effectiveP =
            rolls === 1 ? singleRollP : 1 - Math.pow(1 - singleRollP, rolls);
          addDrop(
            n.itemId,
            effectiveP,
            n.minQty,
            n.maxQty,
            isQuestFlagged || n.isQuestFlagged
          );
        }
      } else {
        const minQ = Math.max(1, r.mincountOrRef);
        const maxQ = Math.max(minQ, r.maxcount);
        addDrop(r.item, prob, minQ, maxQ, isQuestFlagged);
      }
    }
  }

  return Array.from(combined.values()).filter(
    (d) => d.dropRate >= minEffectiveRate
  );
}

export interface CmangosSpawnStats {
  spawnCount: number;
  respawnSecsMin: number | null;
  respawnSecsMax: number | null;
}

export interface ParsedCmangosDump {
  creatures: Map<number, CmangosCreatureMeta>;
  creatureLoot: Map<number, CmangosLootRow[]>;
  pickpocketLoot: Map<number, CmangosLootRow[]>;
  referenceLoot: Map<number, CmangosLootRow[]>;
  itemLoot: Map<number, CmangosLootRow[]>;
  itemMoneyLoot: Map<number, { minCopper: number; maxCopper: number }>;
  worldObjects: Map<number, CmangosWorldObjectMeta>;
  gameobjectLoot: Map<number, CmangosLootRow[]>;
  creatureSpawns: Map<number, CmangosSpawnStats>;
  worldObjectSpawns: Map<number, CmangosSpawnStats>;
}

function pushLootRow(map: Map<number, CmangosLootRow[]>, tuple: string[]) {
  if (tuple.length < 6) return;
  const entry = Number(tuple[0]);
  const item = Number(tuple[1]);
  const chanceOrQuestChance = Number(tuple[2]);
  const groupId = Number(tuple[3]);
  const mincountOrRef = Number(tuple[4]);
  const maxcount = Number(tuple[5]);
  if (!Number.isInteger(entry) || !Number.isInteger(item) || !Number.isFinite(chanceOrQuestChance)) {
    return;
  }
  let list = map.get(entry);
  if (!list) {
    list = [];
    map.set(entry, list);
  }
  list.push({
    entry,
    item,
    chanceOrQuestChance,
    groupId: Number.isInteger(groupId) ? groupId : 0,
    mincountOrRef: Number.isInteger(mincountOrRef) ? mincountOrRef : 1,
    maxcount: Number.isInteger(maxcount) ? maxcount : 1,
  });
}

/**
 * Streams a gzipped CMaNGOS Classic 1.12 SQL dump (`ClassicDB_*.sql.gz`) from a local path
 * or Readable stream and extracts creature metadata, creature/reference/item/gameobject
 * loot templates in a single streaming pass.
 */
export async function parseCmangosGzipDump(
  source: string | Readable
): Promise<ParsedCmangosDump> {
  const result: ParsedCmangosDump = {
    creatures: new Map(),
    creatureLoot: new Map(),
    pickpocketLoot: new Map(),
    referenceLoot: new Map(),
    itemLoot: new Map(),
    itemMoneyLoot: new Map(),
    worldObjects: new Map(),
    gameobjectLoot: new Map(),
    creatureSpawns: new Map(),
    worldObjectSpawns: new Map(),
  };

  // Track creature & gameobject guid -> respawn timer & assigned entries
  // Supports direct spawns (`creature`, `gameobject`), multi-entry spawns (`creature_spawn_entry`,
  // `gameobject_spawn_entry`), and CMaNGOS shared spawn groups (`spawn_group`, `spawn_group_entry`, `spawn_group_spawn`).
  const creatureGuidRespawn = new Map<number, { min: number; max: number }>();
  const creatureGuidsByEntry = new Map<number, Set<number>>();
  const goGuidRespawn = new Map<number, { min: number; max: number }>();
  const goGuidsByEntry = new Map<number, Set<number>>();
  const spawnGroupType = new Map<number, number>();
  const spawnGroupEntries = new Map<number, number[]>();
  const spawnGroupSpawns = new Map<number, number[]>();

  const registerCreatureGuid = (entry: number, guid: number) => {
    if (!Number.isInteger(entry) || entry <= 0 || !Number.isInteger(guid) || guid <= 0) {
      return;
    }
    let set = creatureGuidsByEntry.get(entry);
    if (!set) {
      set = new Set();
      creatureGuidsByEntry.set(entry, set);
    }
    set.add(guid);
  };

  const registerGoGuid = (entry: number, guid: number) => {
    if (!Number.isInteger(entry) || entry <= 0 || !Number.isInteger(guid) || guid <= 0) {
      return;
    }
    let set = goGuidsByEntry.get(entry);
    if (!set) {
      set = new Set();
      goGuidsByEntry.set(entry, set);
    }
    set.add(guid);
  };

  const rawStream = typeof source === "string" ? createReadStream(source) : source;
  const gunzip = rawStream.pipe(createGunzip());
  const rl = createInterface({ input: gunzip, crlfDelay: Infinity });

  for await (const line of rl) {
    if (line.startsWith("INSERT INTO `creature` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `creature` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 10) continue;
        const guid = Number(t[0]);
        const entry = Number(t[1]);
        const rMin = Number(t[8]);
        const rMax = Number(t[9]);
        if (Number.isInteger(guid) && guid > 0) {
          if (Number.isFinite(rMin) && rMin > 0) {
            creatureGuidRespawn.set(guid, {
              min: Math.round(rMin),
              max: Number.isFinite(rMax) && rMax >= rMin ? Math.round(rMax) : Math.round(rMin),
            });
          }
          if (Number.isInteger(entry) && entry > 0) {
            registerCreatureGuid(entry, guid);
          }
        }
      }
    } else if (line.startsWith("INSERT INTO `creature_spawn_entry` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `creature_spawn_entry` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 2) continue;
        registerCreatureGuid(Number(t[1]), Number(t[0]));
      }
    } else if (line.startsWith("INSERT INTO `gameobject` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `gameobject` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 14) continue;
        const guid = Number(t[0]);
        const entry = Number(t[1]);
        const rMin = Number(t[12]);
        const rMax = Number(t[13]);
        if (Number.isInteger(guid) && guid > 0) {
          if (Number.isFinite(rMin) && rMin > 0) {
            goGuidRespawn.set(guid, {
              min: Math.round(rMin),
              max:
                Number.isFinite(rMax) && rMax >= rMin
                  ? Math.round(rMax)
                  : Math.round(rMin),
            });
          }
          if (Number.isInteger(entry) && entry > 0) {
            registerGoGuid(entry, guid);
          }
        }
      }
    } else if (line.startsWith("INSERT INTO `gameobject_spawn_entry` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `gameobject_spawn_entry` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 2) continue;
        registerGoGuid(Number(t[1]), Number(t[0]));
      }
    } else if (line.startsWith("INSERT INTO `spawn_group` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `spawn_group` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 3) continue;
        const id = Number(t[0]);
        const type = Number(t[2]);
        if (Number.isInteger(id) && (type === 0 || type === 1)) {
          spawnGroupType.set(id, type);
        }
      }
    } else if (line.startsWith("INSERT INTO `spawn_group_entry` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `spawn_group_entry` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 2) continue;
        const id = Number(t[0]);
        const entry = Number(t[1]);
        if (!Number.isInteger(id) || !Number.isInteger(entry) || entry <= 0) continue;
        let list = spawnGroupEntries.get(id);
        if (!list) {
          list = [];
          spawnGroupEntries.set(id, list);
        }
        list.push(entry);
      }
    } else if (line.startsWith("INSERT INTO `spawn_group_spawn` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `spawn_group_spawn` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 2) continue;
        const id = Number(t[0]);
        const guid = Number(t[1]);
        if (!Number.isInteger(id) || !Number.isInteger(guid) || guid <= 0) continue;
        let list = spawnGroupSpawns.get(id);
        if (!list) {
          list = [];
          spawnGroupSpawns.set(id, list);
        }
        list.push(guid);
      }
    } else if (line.startsWith("INSERT INTO `creature_loot_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `creature_loot_template` VALUES ".length)
      );
      for (const t of tuples) pushLootRow(result.creatureLoot, t);
    } else if (line.startsWith("INSERT INTO `pickpocketing_loot_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `pickpocketing_loot_template` VALUES ".length)
      );
      for (const t of tuples) pushLootRow(result.pickpocketLoot, t);
    } else if (line.startsWith("INSERT INTO `reference_loot_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `reference_loot_template` VALUES ".length)
      );
      for (const t of tuples) pushLootRow(result.referenceLoot, t);
    } else if (line.startsWith("INSERT INTO `item_loot_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `item_loot_template` VALUES ".length)
      );
      for (const t of tuples) pushLootRow(result.itemLoot, t);
    } else if (line.startsWith("INSERT INTO `item_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `item_template` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 114) continue;
        const entry = Number(t[0]);
        const minMoney = Number(t[t.length - 4]);
        const maxMoney = Number(t[t.length - 3]);
        if (
          Number.isInteger(entry) &&
          entry > 0 &&
          ((Number.isFinite(minMoney) && minMoney > 0) ||
            (Number.isFinite(maxMoney) && maxMoney > 0))
        ) {
          const mn = Number.isFinite(minMoney) && minMoney > 0 ? Math.round(minMoney) : 0;
          const mx =
            Number.isFinite(maxMoney) && maxMoney >= mn ? Math.round(maxMoney) : mn;
          result.itemMoneyLoot.set(entry, { minCopper: mn, maxCopper: mx });
        }
      }
    } else if (line.startsWith("INSERT INTO `gameobject_loot_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `gameobject_loot_template` VALUES ".length)
      );
      for (const t of tuples) pushLootRow(result.gameobjectLoot, t);
    } else if (line.startsWith("INSERT INTO `creature_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `creature_template` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 59) continue;
        const entry = Number(t[0]);
        if (!Number.isInteger(entry) || entry <= 0) continue;
        const minHealth = Number(t[40]);
        const maxHealth = Number(t[41]);
        const minGold = Number(t[54]);
        const maxGold = Number(t[55]);
        const lootId = Number(t[56]);
        const pickpocketLootId = Number(t[57]);
        const skinningLootId = Number(t[58]);
        result.creatures.set(entry, {
          entry,
          minHealth: Number.isFinite(minHealth) && minHealth > 0 ? Math.round(minHealth) : null,
          maxHealth: Number.isFinite(maxHealth) && maxHealth > 0 ? Math.round(maxHealth) : null,
          minGold: Number.isFinite(minGold) && minGold > 0 ? Math.round(minGold) : null,
          maxGold: Number.isFinite(maxGold) && maxGold > 0 ? Math.round(maxGold) : null,
          lootId: Number.isInteger(lootId) && lootId > 0 ? lootId : 0,
          pickpocketLootId:
            Number.isInteger(pickpocketLootId) && pickpocketLootId > 0
              ? pickpocketLootId
              : 0,
          skinningLootId:
            Number.isInteger(skinningLootId) && skinningLootId > 0
              ? skinningLootId
              : 0,
        });
      }
    } else if (line.startsWith("INSERT INTO `gameobject_template` VALUES ")) {
      const tuples = parseSqlValueTuples(
        line.slice("INSERT INTO `gameobject_template` VALUES ".length)
      );
      for (const t of tuples) {
        if (t.length < 10) continue;
        const entry = Number(t[0]);
        const goType = Number(t[1]);
        const name = (t[3] ?? "").trim();
        const lootId = Number(t[9]); // data1 = lootId for type=3 (GAMEOBJECT_TYPE_CHEST)
        if (goType !== 3 || !Number.isInteger(entry) || !name || !Number.isInteger(lootId) || lootId <= 0) {
          continue;
        }
        result.worldObjects.set(entry, {
          entry,
          name,
          objectKind: classifyWorldObjectKind(name),
          lootId,
        });
      }
    }
  }

  // Resolve CMaNGOS shared spawn groups (`spawn_group_entry` × `spawn_group_spawn`)
  for (const [groupId, entries] of spawnGroupEntries.entries()) {
    const type = spawnGroupType.get(groupId);
    const guids = spawnGroupSpawns.get(groupId);
    if (!guids || guids.length === 0) continue;
    if (type === 0) {
      for (const entry of entries) {
        for (const guid of guids) registerCreatureGuid(entry, guid);
      }
    } else if (type === 1) {
      for (const entry of entries) {
        for (const guid of guids) registerGoGuid(entry, guid);
      }
    }
  }

  for (const [entry, guids] of creatureGuidsByEntry.entries()) {
    let minSum = 0;
    let maxSum = 0;
    let timerCount = 0;
    for (const g of guids) {
      const timer = creatureGuidRespawn.get(g);
      if (timer) {
        minSum += timer.min;
        maxSum += timer.max;
        timerCount += 1;
      }
    }
    result.creatureSpawns.set(entry, {
      spawnCount: guids.size,
      respawnSecsMin: timerCount > 0 ? Math.round(minSum / timerCount) : null,
      respawnSecsMax: timerCount > 0 ? Math.round(maxSum / timerCount) : null,
    });
  }

  for (const [entry, guids] of goGuidsByEntry.entries()) {
    let minSum = 0;
    let maxSum = 0;
    let timerCount = 0;
    for (const g of guids) {
      const timer = goGuidRespawn.get(g);
      if (timer) {
        minSum += timer.min;
        maxSum += timer.max;
        timerCount += 1;
      }
    }
    result.worldObjectSpawns.set(entry, {
      spawnCount: guids.size,
      respawnSecsMin: timerCount > 0 ? Math.round(minSum / timerCount) : null,
      respawnSecsMax: timerCount > 0 ? Math.round(maxSum / timerCount) : null,
    });
  }

  return result;
}
