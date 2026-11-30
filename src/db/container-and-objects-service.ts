import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ContainerContainedItem } from "@/domain/market/container-loot";
import {
  calculateCreatureProfitability,
  DEFAULT_MARKET_COMMISSIONS,
  type CreatureProfitabilityResult,
  type LootDropInput,
} from "@/domain/profitability";
import {
  computeEffectiveKph,
  computeSpawnCapacity,
  type SpawnCapacityInfo,
} from "@/domain/profitability/spawn-density";
import type { MarketFaction } from "@/providers/types";

/**
 * Batch-loads container contents (e.g. Big-mouth Clam -> Zesty Clam Meat + Golden Pearl
 * + Black Pearl + Iridescent Pearl) joined with live market snapshots for `marketId`.
 */
export async function loadContainerLootForMarket(
  containerItemIds: number[],
  marketId: string
): Promise<Map<number, ContainerContainedItem[]>> {
  const map = new Map<number, ContainerContainedItem[]>();
  if (containerItemIds.length === 0) return map;

  const db = getDb();
  const uniqueIds = Array.from(new Set(containerItemIds));

  const rows = await db
    .select({
      cl: schema.itemContainerLoot,
      item: schema.items,
      snapshot: schema.itemMarketSnapshots,
      sales: schema.itemSalesEstimates,
    })
    .from(schema.itemContainerLoot)
    .innerJoin(
      schema.items,
      eq(schema.itemContainerLoot.containedItemId, schema.items.id)
    )
    .leftJoin(
      schema.itemMarketSnapshots,
      and(
        eq(schema.itemMarketSnapshots.itemId, schema.items.id),
        eq(schema.itemMarketSnapshots.marketId, marketId)
      )
    )
    .leftJoin(
      schema.itemSalesEstimates,
      and(
        eq(schema.itemSalesEstimates.itemId, schema.items.id),
        eq(schema.itemSalesEstimates.marketId, marketId)
      )
    )
    .where(inArray(schema.itemContainerLoot.containerItemId, uniqueIds));

  for (const r of rows) {
    let list = map.get(r.cl.containerItemId);
    if (!list) {
      list = [];
      map.set(r.cl.containerItemId, list);
    }
    list.push({
      containerItemId: r.cl.containerItemId,
      containedItemId: r.item.id,
      containedItemName: r.item.name,
      itemClass: r.item.itemClass,
      quality: r.item.quality,
      bindType: r.item.bindType,
      vendorSellCopper: r.item.vendorSellCopper,
      isCommodity: r.item.isCommodity,
      dropRate: Number(r.cl.dropRate),
      minQty: r.cl.minQty,
      maxQty: r.cl.maxQty,
      avgQty: Number(r.cl.avgQty),
      lowestBuyoutCopper: r.snapshot?.lowestBuyoutCopper ?? null,
      p10Copper: r.snapshot?.p10Copper ?? null,
      medianCopper: r.snapshot?.medianCopper ?? null,
      marketValueCopper: r.snapshot?.marketValueCopper ?? null,
      clearingPriceCopper: r.snapshot?.clearingPriceCopper ?? null,
      availableQty: r.snapshot?.availableQty ?? 0,
      listingCount: r.snapshot?.listingCount ?? 0,
      trend7dPct:
        r.snapshot?.trend7dPct !== null && r.snapshot?.trend7dPct !== undefined
          ? Number(r.snapshot.trend7dPct)
          : null,
      trend30dPct:
        r.snapshot?.trend30dPct !== null && r.snapshot?.trend30dPct !== undefined
          ? Number(r.snapshot.trend30dPct)
          : null,
      priceStatus: r.snapshot?.priceStatus ?? "MISSING",
      snapshotAt: r.snapshot?.snapshotAt ?? null,
      estimatedSoldPerDay:
        r.sales?.estimatedSoldPerDay !== null &&
        r.sales?.estimatedSoldPerDay !== undefined
          ? Number(r.sales.estimatedSoldPerDay)
          : null,
      daysSeen: r.sales?.daysSeen ?? null,
      salesDataStatus: r.sales?.dataStatus ?? "MISSING",
      source: r.cl.source,
    });
  }

  return map;
}

/**
 * Returns harvestable world object sources (e.g. Giant Clam #2744 -> Blue Pearl 100%)
 * and container item sources (e.g. Big-mouth Clam #7973 -> Golden Pearl 2%) for a given itemId.
 */
export async function getNonCreatureSourcesForItem(
  itemId: number,
  marketId: string,
  nodesPerHour = 30
) {
  const db = getDb();

  const [objectRows, containerRows, [item], [market], [snap]] = await Promise.all([
    db
      .select({
        obj: schema.worldObjects,
        loot: schema.worldObjectLoot,
      })
      .from(schema.worldObjectLoot)
      .innerJoin(
        schema.worldObjects,
        eq(schema.worldObjectLoot.objectId, schema.worldObjects.id)
      )
      .where(eq(schema.worldObjectLoot.itemId, itemId)),
    db
      .select({
        container: schema.items,
        cl: schema.itemContainerLoot,
      })
      .from(schema.itemContainerLoot)
      .innerJoin(
        schema.items,
        eq(schema.itemContainerLoot.containerItemId, schema.items.id)
      )
      .where(eq(schema.itemContainerLoot.containedItemId, itemId)),
    db.select().from(schema.items).where(eq(schema.items.id, itemId)).limit(1),
    db
      .select()
      .from(schema.ahMarkets)
      .where(eq(schema.ahMarkets.id, marketId))
      .limit(1),
    db
      .select()
      .from(schema.itemMarketSnapshots)
      .where(
        and(
          eq(schema.itemMarketSnapshots.itemId, itemId),
          eq(schema.itemMarketSnapshots.marketId, marketId)
        )
      )
      .limit(1),
  ]);

  const commission = market
    ? Number(market.defaultCommissionRate)
    : DEFAULT_MARKET_COMMISSIONS.unified;
  const ahUnit =
    snap?.priceStatus === "ACTUAL"
      ? (snap.clearingPriceCopper ?? snap.medianCopper ?? snap.lowestBuyoutCopper ?? 0)
      : 0;
  const unitNet = Math.max(
    item?.vendorSellCopper ?? 0,
    Math.round(ahUnit * (1 - commission))
  );

  const worldObjectSources = objectRows
    .map((r) => {
      const dropRate = Number(r.loot.dropRate);
      const avgQty = Number(r.loot.avgQty);
      const evPerNodeCopper = Math.round(dropRate * avgQty * unitNet);
      const spawnInfo = computeSpawnCapacity(
        r.obj.spawnCount,
        r.obj.respawnSecsMin,
        r.obj.respawnSecsMax
      );
      return {
        objectId: r.obj.id,
        objectName: r.obj.name,
        objectKind: r.obj.objectKind,
        spawnInfo,
        dropRate,
        avgQty,
        confidenceTier: r.loot.confidenceTier,
        source: r.loot.source,
        evPerNodeCopper,
        evPerHourCopper: Math.round(evPerNodeCopper * nodesPerHour),
      };
    })
    .sort(
      (a, b) =>
        b.dropRate - a.dropRate ||
        (b.spawnInfo.spawnCount ?? 0) - (a.spawnInfo.spawnCount ?? 0) ||
        a.objectName.localeCompare(b.objectName)
    );

  const containerSources = containerRows
    .map((r) => ({
      containerItemId: r.container.id,
      containerName: r.container.name,
      quality: r.container.quality,
      dropRate: Number(r.cl.dropRate),
      avgQty: Number(r.cl.avgQty),
      confidenceTier: r.cl.confidenceTier,
      source: r.cl.source,
    }))
    .sort((a, b) => b.dropRate - a.dropRate);

  return { worldObjectSources, containerSources };
}

export interface RankedWorldObjectRow {
  rank: number;
  objectId: number;
  objectName: string;
  objectKind: string;
  spawnInfo: SpawnCapacityInfo;
  effectiveNodesPerHour: number;
  profitability: CreatureProfitabilityResult;
}

/**
 * Ranks harvestable World Objects / Nodes (Giant Clams, Herbs, Mineral Veins, Chests)
 * by Expected Gold per Hour at a configurable `nodesPerHour` rate using the exact same
 * profitability engine (AH commission, vendor floor, liquidity).
 */
export async function computeWorldObjectRankings(options: {
  marketId: string;
  nodesPerHour: number;
  hourlyExpensesCopper?: number;
  commissionOverride?: number;
  objectKind?: string;
  minSpawns?: number;
  capKphBySpawns?: boolean;
  sortBy?: "egph_adjusted" | "egph_gross" | "spawns";
  search?: string;
  limit?: number;
}): Promise<{
  market: typeof schema.ahMarkets.$inferSelect | null;
  total: number;
  rows: RankedWorldObjectRow[];
}> {
  const db = getDb();
  const [market] = await db
    .select()
    .from(schema.ahMarkets)
    .where(eq(schema.ahMarkets.id, options.marketId))
    .limit(1);

  const marketFaction: MarketFaction = market?.faction ?? "unified";
  const commissionRate =
    options.commissionOverride ??
    (market
      ? Number(market.defaultCommissionRate)
      : DEFAULT_MARKET_COMMISSIONS[marketFaction]);

  const joined = await db
    .select({
      obj: schema.worldObjects,
      loot: schema.worldObjectLoot,
      item: schema.items,
      snapshot: schema.itemMarketSnapshots,
      sales: schema.itemSalesEstimates,
    })
    .from(schema.worldObjectLoot)
    .innerJoin(
      schema.worldObjects,
      eq(schema.worldObjectLoot.objectId, schema.worldObjects.id)
    )
    .innerJoin(
      schema.items,
      eq(schema.worldObjectLoot.itemId, schema.items.id)
    )
    .leftJoin(
      schema.itemMarketSnapshots,
      and(
        eq(schema.itemMarketSnapshots.itemId, schema.items.id),
        eq(schema.itemMarketSnapshots.marketId, options.marketId)
      )
    )
    .leftJoin(
      schema.itemSalesEstimates,
      and(
        eq(schema.itemSalesEstimates.itemId, schema.items.id),
        eq(schema.itemSalesEstimates.marketId, options.marketId)
      )
    );

  // Group by objectId
  const byObj = new Map<
    number,
    { obj: typeof schema.worldObjects.$inferSelect; loot: LootDropInput[] }
  >();

  for (const r of joined) {
    let entry = byObj.get(r.obj.id);
    if (!entry) {
      entry = { obj: r.obj, loot: [] };
      byObj.set(r.obj.id, entry);
    }
    entry.loot.push({
      itemId: r.item.id,
      itemName: r.item.name,
      quality: r.item.quality,
      bindType: r.item.bindType,
      vendorSellCopper: r.item.vendorSellCopper,
      isQuestOnly: false,
      isCommodity: r.item.isCommodity,
      lootMethod: "kill",
      dropRate: Number(r.loot.dropRate),
      minQty: r.loot.minQty,
      maxQty: r.loot.maxQty,
      avgQty: Number(r.loot.avgQty),
      avgQtyIsAssumed: false,
      confidenceTier: r.loot.confidenceTier,
      sampleSize: null,
      reporterCount: null,
      ciLow: null,
      ciHigh: null,
      source: r.loot.source,
      lowestBuyoutCopper: r.snapshot?.lowestBuyoutCopper ?? null,
      p10Copper: r.snapshot?.p10Copper ?? null,
      medianCopper: r.snapshot?.medianCopper ?? null,
      marketValueCopper: r.snapshot?.marketValueCopper ?? null,
      clearingPriceCopper: r.snapshot?.clearingPriceCopper ?? null,
      availableQty: r.snapshot?.availableQty ?? 0,
      listingCount: r.snapshot?.listingCount ?? 0,
      trend7dPct:
        r.snapshot?.trend7dPct !== null && r.snapshot?.trend7dPct !== undefined
          ? Number(r.snapshot.trend7dPct)
          : null,
      trend30dPct: null,
      priceStatus: r.snapshot?.priceStatus ?? "MISSING",
      snapshotAt: r.snapshot?.snapshotAt ?? null,
      estimatedSoldPerDay:
        r.sales?.estimatedSoldPerDay !== null &&
        r.sales?.estimatedSoldPerDay !== undefined
          ? Number(r.sales.estimatedSoldPerDay)
          : null,
      daysSeen: r.sales?.daysSeen ?? null,
      salesDataStatus: r.sales?.dataStatus ?? "MISSING",
    });
  }

  const kindFilter = options.objectKind?.trim().toLowerCase() ?? "";
  const searchLower = options.search?.trim().toLowerCase() ?? "";

  // Deduplicate objects with the same name & identical top drop EV (CMaNGOS has multiple object entries per herb/vein)
  const bestByName = new Map<string, Omit<RankedWorldObjectRow, "rank">>();

  for (const { obj, loot } of byObj.values()) {
    if (kindFilter && obj.objectKind.toLowerCase() !== kindFilter) continue;

    const spawnInfo = computeSpawnCapacity(
      obj.spawnCount,
      obj.respawnSecsMin,
      obj.respawnSecsMax
    );

    if (options.minSpawns !== undefined && options.minSpawns > 0) {
      if (spawnInfo.spawnCount === null || spawnInfo.spawnCount < options.minSpawns) {
        continue;
      }
    }

    if (searchLower) {
      const nameHit = obj.name.toLowerCase().includes(searchLower);
      const itemHit = loot.some(
        (l) =>
          l.itemName.toLowerCase().includes(searchLower) ||
          String(l.itemId) === searchLower
      );
      if (!nameHit && !itemHit) continue;
    }

    const effectiveNodesPerHour = computeEffectiveKph(
      Math.max(1, options.nodesPerHour),
      spawnInfo,
      Boolean(options.capKphBySpawns)
    );

    const profitability = calculateCreatureProfitability(
      {
        creatureId: obj.id,
        creatureName: obj.name,
        rawCoinMinCopper: 0,
        rawCoinMaxCopper: 0,
        rawCoinSource: null,
        loot,
      },
      {
        killsPerHour: effectiveNodesPerHour,
        hourlyExpensesCopper: options.hourlyExpensesCopper ?? 0,
        marketFaction,
        commissionRate,
        timeHorizonDays: 1,
      }
    );

    if (profitability.egphGrossEvCopper <= 0) continue;

    const dedupeKey = `${obj.objectKind}:${obj.name.toLowerCase()}`;
    const existing = bestByName.get(dedupeKey);
    const shouldReplace =
      !existing ||
      profitability.egphLiquidityAdjustedCopper >
        existing.profitability.egphLiquidityAdjustedCopper ||
      (profitability.egphLiquidityAdjustedCopper ===
        existing.profitability.egphLiquidityAdjustedCopper &&
        (spawnInfo.spawnCount ?? 0) > (existing.spawnInfo.spawnCount ?? 0));

    if (shouldReplace) {
      bestByName.set(dedupeKey, {
        objectId: obj.id,
        objectName: obj.name,
        objectKind: obj.objectKind,
        spawnInfo,
        effectiveNodesPerHour,
        profitability,
      });
    }
  }

  const evaluated = Array.from(bestByName.values()).sort((a, b) => {
    if (options.sortBy === "spawns") {
      return (
        (b.spawnInfo.spawnCount ?? -1) - (a.spawnInfo.spawnCount ?? -1) ||
        b.profitability.egphLiquidityAdjustedCopper -
          a.profitability.egphLiquidityAdjustedCopper
      );
    }
    if (options.sortBy === "egph_gross") {
      return (
        b.profitability.egphGrossEvCopper - a.profitability.egphGrossEvCopper ||
        b.profitability.egphLiquidityAdjustedCopper -
          a.profitability.egphLiquidityAdjustedCopper
      );
    }
    return (
      b.profitability.egphLiquidityAdjustedCopper -
        a.profitability.egphLiquidityAdjustedCopper ||
      b.profitability.egphGrossEvCopper - a.profitability.egphGrossEvCopper
    );
  });

  const limit = Math.min(200, Math.max(1, options.limit ?? 100));
  return {
    market: market ?? null,
    total: evaluated.length,
    rows: evaluated.slice(0, limit).map((row, idx) => ({
      rank: idx + 1,
      ...row,
    })),
  };
}
