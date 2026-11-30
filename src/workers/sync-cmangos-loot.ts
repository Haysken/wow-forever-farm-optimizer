import { Readable } from "node:stream";
import { eq, notInArray, sql } from "drizzle-orm";
import { loadLocalEnv } from "@/lib/env";
import { truncateError } from "@/lib/cache";

loadLocalEnv();
import { closeDb, getDb, schema } from "@/db";
import {
  parseCmangosGzipDump,
  resolveCmangosLootEntry,
} from "@/providers/cmangos-loot-parser";

const DEFAULT_CMANGOS_URL =
  "https://raw.githubusercontent.com/cmangos/classic-db/master/Full_DB/ClassicDB_1_12_1_z2815.sql.gz";

/**
 * Bulk-ingests complete Classic 1.12 ESTIMATED loot tables from CMaNGOS classic-db (GPL-3.0):
 * 1. Creature loot tables (`creature_loot_template` + compact `reference_loot_template`)
 *    — NEVER overwrites higher-priority VERIFIED or OBSERVED WoW Forever drops!
 * 2. Backfills missing creature `raw_coin` & `health` ranges from `creature_template`.
 * 3. Container / Clam loot (`item_loot_template`, e.g. Big-mouth Clam -> Golden Pearl / Black Pearl).
 * 4. World Objects / Nodes (`gameobject_template` + `gameobject_loot_template`, e.g. Giant Clam -> Blue Pearl).
 */
export async function runCmangosLootSync(options: {
  localGzipPath?: string;
  dumpUrl?: string;
} = {}): Promise<{
  creaturesWithLoot: number;
  creatureLootRowsUpserted: number;
  pickpocketLootRowsUpserted: number;
  creaturesBackfilledMeta: number;
  containerMoneyItemsUpdated: number;
  containerLootRowsUpserted: number;
  worldObjectsUpserted: number;
  worldObjectLootRowsUpserted: number;
}> {
  const db = getDb();

  const [run] = await db
    .insert(schema.syncRuns)
    .values({
      provider: "cmangos_classic_db",
      jobType: "loot_bulk_classic_db",
      status: "running",
    })
    .returning();
  const runId = run?.id;

  try {
    let source: string | Readable;
    if (options.localGzipPath) {
      source = options.localGzipPath;
    } else {
      const url = options.dumpUrl ?? process.env.CMANGOS_DUMP_URL ?? DEFAULT_CMANGOS_URL;
      const res = await fetch(url, {
        headers: { "User-Agent": "wow-forever-farm-optimizer/1.0" },
      });
      if (!res.ok || !res.body) {
        throw new Error(`Failed to fetch CMaNGOS dump (${res.status}) from ${url}`);
      }
      source = Readable.fromWeb(res.body as never);
    }

    console.log("[sync:loot:cmangos] Streaming & parsing CMaNGOS ClassicDB dump...");
    const dump = await parseCmangosGzipDump(source);
    console.log(
      `[sync:loot:cmangos] Parsed ${dump.creatures.size} creatures, ${dump.creatureLoot.size} creature loot entries, ${dump.itemLoot.size} containers, ${dump.worldObjects.size} world objects.`
    );

    const [itemRows, creatureRows, higherPriorityLootRows] = await Promise.all([
      db
        .select({
          id: schema.items.id,
          bindType: schema.items.bindType,
          quality: schema.items.quality,
        })
        .from(schema.items),
      db
        .select({
          id: schema.creatures.id,
          rawCoinMinCopper: schema.creatures.rawCoinMinCopper,
          healthMin: schema.creatures.healthMin,
        })
        .from(schema.creatures),
      db
        .select({
          creatureId: schema.creatureLootResolved.creatureId,
          itemId: schema.creatureLootResolved.itemId,
          lootMethod: schema.creatureLootResolved.lootMethod,
          confidenceTier: schema.creatureLootResolved.confidenceTier,
        })
        .from(schema.creatureLootResolved),
    ]);

    const itemById = new Map(itemRows.map((r) => [r.id, r]));
    const creatureById = new Map(creatureRows.map((r) => [r.id, r]));

    // Preserve any existing VERIFIED or OBSERVED WoW Forever drop entries!
    const protectedResolvedKeys = new Set<string>();
    for (const r of higherPriorityLootRows) {
      if (r.confidenceTier === "VERIFIED" || r.confidenceTier === "OBSERVED") {
        protectedResolvedKeys.add(`${r.creatureId}:${r.itemId}:${r.lootMethod}`);
      }
    }

    // 1. Backfill missing rawCoin & health + sync Classic 1.12 spawnCount & respawn timers on creatures
    let creaturesBackfilledMeta = 0;
    const metaUpdates: Array<{
      id: number;
      minHealth: number | null;
      maxHealth: number | null;
      minGold: number | null;
      maxGold: number | null;
      spawnCount: number | null;
      respawnSecsMin: number | null;
      respawnSecsMax: number | null;
    }> = [];

    for (const [entry, meta] of dump.creatures.entries()) {
      const existing = creatureById.get(entry);
      if (!existing) continue;
      const needsCoin = existing.rawCoinMinCopper === null && meta.minGold !== null;
      const needsHealth = existing.healthMin === null && meta.minHealth !== null;
      const sp = dump.creatureSpawns.get(entry);
      if (needsCoin || needsHealth || sp) {
        metaUpdates.push({
          id: entry,
          minHealth: needsHealth ? meta.minHealth : null,
          maxHealth: needsHealth ? meta.maxHealth : null,
          minGold: needsCoin ? meta.minGold : null,
          maxGold: needsCoin ? meta.maxGold : null,
          spawnCount: sp?.spawnCount ?? null,
          respawnSecsMin: sp?.respawnSecsMin ?? null,
          respawnSecsMax: sp?.respawnSecsMax ?? null,
        });
      }
    }

    for (const u of metaUpdates) {
      await db
        .update(schema.creatures)
        .set({
          ...(u.minHealth !== null
            ? { healthMin: u.minHealth, healthMax: u.maxHealth ?? u.minHealth }
            : {}),
          ...(u.minGold !== null
            ? {
                rawCoinMinCopper: u.minGold,
                rawCoinMaxCopper: u.maxGold ?? u.minGold,
                rawCoinSource: "cmangos_classic_db",
              }
            : {}),
          ...(u.spawnCount !== null
            ? {
                spawnCount: u.spawnCount,
                respawnSecsMin: u.respawnSecsMin,
                respawnSecsMax: u.respawnSecsMax,
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.creatures.id, u.id));
      creaturesBackfilledMeta += 1;
    }

    // 2. Resolve and upsert ALL creature loot tables (kill drops)
    const now = new Date();
    const creatureIdsWithLoot = new Set<number>();
    const resolvedBatch: Array<typeof schema.creatureLootResolved.$inferInsert> = [];

    for (const [creatureId, meta] of dump.creatures.entries()) {
      if (!creatureById.has(creatureId)) continue;
      const lootKey = meta.lootId > 0 ? meta.lootId : creatureId;
      const rawRows = dump.creatureLoot.get(lootKey);
      if (!rawRows || rawRows.length === 0) continue;

      const resolvedDrops = resolveCmangosLootEntry(rawRows, dump.referenceLoot, {
        maxReferenceSize: 45,
        minEffectiveRate: 0.001, // >= 0.1% drops (avoids tiny world-drop noise while keeping all real farm drops)
      });

      for (const drop of resolvedDrops) {
        const item = itemById.get(drop.itemId);
        if (!item) continue;

        const key = `${creatureId}:${drop.itemId}:kill`;
        if (protectedResolvedKeys.has(key)) {
          creatureIdsWithLoot.add(creatureId);
          continue;
        }

        // Quest-conditional drops (ChanceOrQuestChance < 0, e.g. Twilight Lexicon, Ruined Tome)
        // require an active one-time quest and are NOT freely farmable -> always mark isQuestOnly=true.
        // Freely farmable Quest-class items (Scorpok Pincer, Vulture Gizzard, Nostro's Compendium)
        // have positive ChanceOrQuestChance (drop.isQuestFlagged === false) and bindType === "none".
        const isQuestOnly = item.bindType === "quest" || drop.isQuestFlagged;

        creatureIdsWithLoot.add(creatureId);
        resolvedBatch.push({
          creatureId,
          itemId: drop.itemId,
          lootMethod: "kill",
          dropRate: drop.dropRate.toFixed(8),
          minQty: drop.minQty,
          maxQty: drop.maxQty,
          avgQty: drop.avgQty.toFixed(4),
          avgQtyIsAssumed: false,
          sampleSize: null,
          reporterCount: null,
          ciLow: null,
          ciHigh: null,
          confidenceTier: "ESTIMATED",
          source: "cmangos_classic_db",
          isQuestOnly,
          resolvedAt: now,
        });
      }
    }

    console.log(
      `[sync:loot:cmangos] Upserting ${resolvedBatch.length} creature loot rows across ${creatureIdsWithLoot.size} creatures...`
    );

    for (let i = 0; i < resolvedBatch.length; i += 500) {
      const chunk = resolvedBatch.slice(i, i + 500);
      await db
        .insert(schema.creatureLootResolved)
        .values(chunk)
        .onConflictDoUpdate({
          target: [
            schema.creatureLootResolved.creatureId,
            schema.creatureLootResolved.itemId,
            schema.creatureLootResolved.lootMethod,
          ],
          set: {
            dropRate: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.dropRate} ELSE excluded.drop_rate END`,
            minQty: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.minQty} ELSE excluded.min_qty END`,
            maxQty: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.maxQty} ELSE excluded.max_qty END`,
            avgQty: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.avgQty} ELSE excluded.avg_qty END`,
            isQuestOnly: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.isQuestOnly} ELSE excluded.is_quest_only END`,
            source: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.source} ELSE excluded.source END`,
            resolvedAt: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.resolvedAt} ELSE excluded.resolved_at END`,
          },
        });
    }

    // 2b. Resolve and upsert pickpocket loot tables (`loot_method = 'pickpocket'`)
    let pickpocketLootRowsUpserted = 0;
    const pickpocketBatch: Array<typeof schema.creatureLootResolved.$inferInsert> = [];

    for (const [creatureId, meta] of dump.creatures.entries()) {
      if (!creatureById.has(creatureId) || meta.pickpocketLootId <= 0) continue;
      const rawRows = dump.pickpocketLoot.get(meta.pickpocketLootId);
      if (!rawRows || rawRows.length === 0) continue;

      const resolvedDrops = resolveCmangosLootEntry(rawRows, dump.referenceLoot, {
        maxReferenceSize: 65,
        minEffectiveRate: 0.001,
      });

      for (const drop of resolvedDrops) {
        const item = itemById.get(drop.itemId);
        if (!item) continue;
        if (item.bindType === "quest" || drop.isQuestFlagged) continue;

        const key = `${creatureId}:${drop.itemId}:pickpocket`;
        if (protectedResolvedKeys.has(key)) continue;

        pickpocketBatch.push({
          creatureId,
          itemId: drop.itemId,
          lootMethod: "pickpocket",
          dropRate: drop.dropRate.toFixed(8),
          minQty: drop.minQty,
          maxQty: drop.maxQty,
          avgQty: drop.avgQty.toFixed(4),
          avgQtyIsAssumed: false,
          sampleSize: null,
          reporterCount: null,
          ciLow: null,
          ciHigh: null,
          confidenceTier: "ESTIMATED",
          source: "cmangos_classic_db",
          isQuestOnly: false,
          resolvedAt: now,
        });
      }
    }

    for (let i = 0; i < pickpocketBatch.length; i += 500) {
      const chunk = pickpocketBatch.slice(i, i + 500);
      await db
        .insert(schema.creatureLootResolved)
        .values(chunk)
        .onConflictDoUpdate({
          target: [
            schema.creatureLootResolved.creatureId,
            schema.creatureLootResolved.itemId,
            schema.creatureLootResolved.lootMethod,
          ],
          set: {
            dropRate: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.dropRate} ELSE excluded.drop_rate END`,
            minQty: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.minQty} ELSE excluded.min_qty END`,
            maxQty: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.maxQty} ELSE excluded.max_qty END`,
            avgQty: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.avgQty} ELSE excluded.avg_qty END`,
            isQuestOnly: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.isQuestOnly} ELSE excluded.is_quest_only END`,
            source: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.source} ELSE excluded.source END`,
            resolvedAt: sql`CASE WHEN ${schema.creatureLootResolved.confidenceTier} IN ('VERIFIED', 'OBSERVED') THEN ${schema.creatureLootResolved.resolvedAt} ELSE excluded.resolved_at END`,
          },
        });
      pickpocketLootRowsUpserted += chunk.length;
    }

    // 3a. Backfill container raw money loot (Junkboxes, Fat Sack of Coins, Lockboxes, Trunks)
    let containerMoneyItemsUpdated = 0;
    for (const [itemId, money] of dump.itemMoneyLoot.entries()) {
      if (!itemById.has(itemId)) continue;
      await db
        .update(schema.items)
        .set({
          containerMoneyMinCopper: money.minCopper,
          containerMoneyMaxCopper: money.maxCopper,
          updatedAt: now,
        })
        .where(eq(schema.items.id, itemId));
      containerMoneyItemsUpdated += 1;
    }

    // 3b. Refresh & upsert container / clam / junkbox loot (`item_container_loot`)
    const containerRows: Array<typeof schema.itemContainerLoot.$inferInsert> = [];
    for (const [containerItemId, rawRows] of dump.itemLoot.entries()) {
      if (!itemById.has(containerItemId)) continue;
      const drops = resolveCmangosLootEntry(rawRows, dump.referenceLoot, {
        maxReferenceSize: 65,
        minEffectiveRate: 0.0001,
      });
      for (const drop of drops) {
        if (!itemById.has(drop.itemId) || drop.itemId === containerItemId) continue;
        containerRows.push({
          containerItemId,
          containedItemId: drop.itemId,
          dropRate: drop.dropRate.toFixed(8),
          minQty: drop.minQty,
          maxQty: drop.maxQty,
          avgQty: drop.avgQty.toFixed(4),
          confidenceTier: "ESTIMATED",
          source: "cmangos_classic_db",
          updatedAt: now,
        });
      }
    }

    await db
      .delete(schema.itemContainerLoot)
      .where(eq(schema.itemContainerLoot.source, "cmangos_classic_db"));

    for (let i = 0; i < containerRows.length; i += 400) {
      const chunk = containerRows.slice(i, i + 400);
      await db
        .insert(schema.itemContainerLoot)
        .values(chunk)
        .onConflictDoUpdate({
          target: [
            schema.itemContainerLoot.containerItemId,
            schema.itemContainerLoot.containedItemId,
          ],
          set: {
            dropRate: sql`excluded.drop_rate`,
            minQty: sql`excluded.min_qty`,
            maxQty: sql`excluded.max_qty`,
            avgQty: sql`excluded.avg_qty`,
            updatedAt: now,
          },
        });
    }

    // 4. Upsert harvestable World Objects & their loot (`Giant Clam #2744`, herbs, veins, chests)
    const validWorldObjects: Array<typeof schema.worldObjects.$inferInsert> = [];
    const worldObjectLootRows: Array<typeof schema.worldObjectLoot.$inferInsert> = [];

    for (const obj of dump.worldObjects.values()) {
      const rawLoot = dump.gameobjectLoot.get(obj.lootId);
      if (!rawLoot || rawLoot.length === 0) continue;
      const drops = resolveCmangosLootEntry(rawLoot, dump.referenceLoot, {
        maxReferenceSize: 65,
        minEffectiveRate: 0.002,
      }).filter((d) => {
        const item = itemById.get(d.itemId);
        if (!item) return false;
        // Exclude ALL quest-conditional world objects (ChanceOrQuestChance < 0, e.g. Evoroot #164798)
        // and soulbound quest items — they are NOT freely farmable in the open world!
        if (item.bindType === "quest" || d.isQuestFlagged) return false;
        return true;
      });

      if (drops.length === 0) continue;
      const objSpawns = dump.worldObjectSpawns.get(obj.entry);

      validWorldObjects.push({
        id: obj.entry,
        name: obj.name,
        objectKind: obj.objectKind,
        spawnCount: objSpawns?.spawnCount ?? null,
        respawnSecsMin: objSpawns?.respawnSecsMin ?? null,
        respawnSecsMax: objSpawns?.respawnSecsMax ?? null,
        source: "cmangos_classic_db",
        updatedAt: now,
      });

      for (const d of drops) {
        worldObjectLootRows.push({
          objectId: obj.entry,
          itemId: d.itemId,
          dropRate: d.dropRate.toFixed(8),
          minQty: d.minQty,
          maxQty: d.maxQty,
          avgQty: d.avgQty.toFixed(4),
          confidenceTier: "ESTIMATED",
          source: "cmangos_classic_db",
          updatedAt: now,
        });
      }
    }

    // Remove previously-ingested quest-only world objects (e.g. Evoroot #164798) cleanly
    const validObjIds = validWorldObjects.map((o) => o.id);
    if (validObjIds.length > 0) {
      await db
        .delete(schema.worldObjects)
        .where(notInArray(schema.worldObjects.id, validObjIds));
    }

    for (let i = 0; i < validWorldObjects.length; i += 400) {
      const chunk = validWorldObjects.slice(i, i + 400);
      await db
        .insert(schema.worldObjects)
        .values(chunk)
        .onConflictDoUpdate({
          target: schema.worldObjects.id,
          set: {
            name: sql`excluded.name`,
            objectKind: sql`excluded.object_kind`,
            spawnCount: sql`excluded.spawn_count`,
            respawnSecsMin: sql`excluded.respawn_secs_min`,
            respawnSecsMax: sql`excluded.respawn_secs_max`,
            updatedAt: now,
          },
        });
    }

    for (let i = 0; i < worldObjectLootRows.length; i += 400) {
      const chunk = worldObjectLootRows.slice(i, i + 400);
      await db
        .insert(schema.worldObjectLoot)
        .values(chunk)
        .onConflictDoUpdate({
          target: [schema.worldObjectLoot.objectId, schema.worldObjectLoot.itemId],
          set: {
            dropRate: sql`excluded.drop_rate`,
            minQty: sql`excluded.min_qty`,
            maxQty: sql`excluded.max_qty`,
            avgQty: sql`excluded.avg_qty`,
            updatedAt: now,
          },
        });
    }

    if (runId) {
      await db
        .update(schema.syncRuns)
        .set({
          status: "succeeded",
          recordsProcessed:
            resolvedBatch.length +
            pickpocketLootRowsUpserted +
            containerRows.length +
            worldObjectLootRows.length,
          recordsFailed: 0,
          finishedAt: new Date(),
        })
        .where(eq(schema.syncRuns.id, runId));
    }

    return {
      creaturesWithLoot: creatureIdsWithLoot.size,
      creatureLootRowsUpserted: resolvedBatch.length,
      pickpocketLootRowsUpserted,
      creaturesBackfilledMeta,
      containerMoneyItemsUpdated,
      containerLootRowsUpserted: containerRows.length,
      worldObjectsUpserted: validWorldObjects.length,
      worldObjectLootRowsUpserted: worldObjectLootRows.length,
    };
  } catch (error) {
    if (runId) {
      await db
        .update(schema.syncRuns)
        .set({
          status: "failed",
          errorSummary: truncateError(error, 500),
          finishedAt: new Date(),
        })
        .where(eq(schema.syncRuns.id, runId));
    }
    throw error;
  }
}

const isMain = process.argv[1]?.endsWith("sync-cmangos-loot.ts");
if (isMain) {
  runCmangosLootSync({
    localGzipPath: process.env.CMANGOS_LOCAL_GZ || undefined,
  })
    .then((res) => {
      console.log("[sync:loot:cmangos] completed:", res);
    })
    .catch((err) => {
      console.error("[sync:loot:cmangos] failed:", err);
      process.exitCode = 1;
    })
    .finally(() => closeDb());
}
