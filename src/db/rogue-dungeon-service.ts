import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { loadContainerLootForMarket } from "@/db/container-and-objects-service";
import { expandContainerLootDrops } from "@/domain/market/container-loot";
import {
  calculateRogueDungeonRunProfitability,
  ROGUE_SOLO_DUNGEON_ROUTES,
  type DungeonDifficulty,
  type EvaluatedActivitySource,
  type EvaluatedRogueDungeonRun,
  type RogueProfileParams,
  type RogueTechnique,
} from "@/domain/dungeons/rogue-dungeons";
import {
  calculateCreatureProfitability,
  DEFAULT_MARKET_COMMISSIONS,
  type LootDropInput,
} from "@/domain/profitability";
import type { MarketFaction } from "@/providers/types";

/**
 * Pickpocket raw copper in Classic 1.12 is empirically ~50% of a creature's kill raw coin range
 * (stored transparently as ESTIMATED alongside actual CMaNGOS pickpocket item tables & Junkboxes).
 */
const ESTIMATED_PICKPOCKET_COIN_RATIO = 0.5;

export interface RogueDungeonQueryOptions {
  marketId: string;
  lockpickingSkill?: number;
  herbalismSkill?: number;
  miningSkill?: number;
  includeBossKills?: boolean;
  enforceLockout?: boolean;
  hourlyExpensesCopper?: number;
  commissionOverride?: number;
  technique?: RogueTechnique;
  difficulty?: DungeonDifficulty;
  maxLevel?: number;
  search?: string;
  sortBy?:
    | "gold_per_hour_adj"
    | "gold_per_run_adj"
    | "gold_per_hour_gross"
    | "quickest_run"
    | "level";
}

export async function computeRogueSoloDungeonRankings(
  options: RogueDungeonQueryOptions
): Promise<{
  market: typeof schema.ahMarkets.$inferSelect | null;
  profile: RogueProfileParams;
  total: number;
  runs: EvaluatedRogueDungeonRun[];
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

  const profile: RogueProfileParams = {
    lockpickingSkill: Math.min(300, Math.max(0, options.lockpickingSkill ?? 300)),
    herbalismSkill: Math.min(300, Math.max(0, options.herbalismSkill ?? 300)),
    miningSkill: Math.min(300, Math.max(0, options.miningSkill ?? 0)),
    includeBossKills: options.includeBossKills ?? true,
    enforceLockout: options.enforceLockout ?? true,
    hourlyExpensesCopper: Math.max(0, options.hourlyExpensesCopper ?? 0),
    marketFaction,
    commissionRate,
  };

  // Collect all unique creatureIds and objectIds referenced across all Rogue dungeon routes
  const pickpocketCreatureIds = new Set<number>();
  const killCreatureIds = new Set<number>();
  const worldObjectIds = new Set<number>();

  for (const route of ROGUE_SOLO_DUNGEON_ROUTES) {
    for (const act of route.activities) {
      if (act.kind === "pickpocket") pickpocketCreatureIds.add(act.targetId);
      else if (act.kind === "kill") killCreatureIds.add(act.targetId);
      else if (act.kind === "world_object") worldObjectIds.add(act.targetId);
    }
  }

  const allCreatureIds = Array.from(
    new Set([...pickpocketCreatureIds, ...killCreatureIds])
  );
  const allObjectIds = Array.from(worldObjectIds);

  // 3 fast parallel SQL queries for all referenced creatures, their kill/pickpocket loot, and world objects
  const [creatureMetaRows, creatureLootRows, worldObjRows] = await Promise.all([
    allCreatureIds.length > 0
      ? db
          .select()
          .from(schema.creatures)
          .where(inArray(schema.creatures.id, allCreatureIds))
      : [],
    allCreatureIds.length > 0
      ? db
          .select({
            loot: schema.creatureLootResolved,
            item: schema.items,
            snapshot: schema.itemMarketSnapshots,
            sales: schema.itemSalesEstimates,
          })
          .from(schema.creatureLootResolved)
          .innerJoin(
            schema.items,
            eq(schema.creatureLootResolved.itemId, schema.items.id)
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
          )
          .where(inArray(schema.creatureLootResolved.creatureId, allCreatureIds))
      : [],
    allObjectIds.length > 0
      ? db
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
          )
          .where(inArray(schema.worldObjects.id, allObjectIds))
      : [],
  ]);

  // Batch-load container contents (Junkboxes, Fat Sack of Coins, Clams, etc.) and container raw money
  const allLootItemIds = new Set<number>();
  const containerMoneyByItemId = new Map<number, number>();

  for (const r of creatureLootRows) {
    allLootItemIds.add(r.item.id);
    if (
      r.item.containerMoneyMinCopper !== null ||
      r.item.containerMoneyMaxCopper !== null
    ) {
      const mn = r.item.containerMoneyMinCopper ?? 0;
      const mx = r.item.containerMoneyMaxCopper ?? mn;
      if (mn > 0 || mx > 0) {
        containerMoneyByItemId.set(r.item.id, (mn + mx) / 2);
      }
    }
  }
  for (const r of worldObjRows) {
    allLootItemIds.add(r.item.id);
    if (
      r.item.containerMoneyMinCopper !== null ||
      r.item.containerMoneyMaxCopper !== null
    ) {
      const mn = r.item.containerMoneyMinCopper ?? 0;
      const mx = r.item.containerMoneyMaxCopper ?? mn;
      if (mn > 0 || mx > 0) {
        containerMoneyByItemId.set(r.item.id, (mn + mx) / 2);
      }
    }
  }

  const containerLootMap = await loadContainerLootForMarket(
    Array.from(allLootItemIds),
    options.marketId
  );

  // Group creature loot by `${lootMethod}:${creatureId}`
  const creatureById = new Map(creatureMetaRows.map((c) => [c.id, c]));
  const creatureDropsByKey = new Map<string, LootDropInput[]>();

  for (const r of creatureLootRows) {
    if (r.loot.lootMethod !== "pickpocket" && r.loot.lootMethod !== "kill") {
      continue;
    }
    const key = `${r.loot.lootMethod}:${r.loot.creatureId}`;
    let list = creatureDropsByKey.get(key);
    if (!list) {
      list = [];
      creatureDropsByKey.set(key, list);
    }
    list.push({
      itemId: r.item.id,
      itemName: r.item.name,
      itemClass: r.item.itemClass,
      quality: r.item.quality,
      bindType: r.item.bindType,
      vendorSellCopper: r.item.vendorSellCopper,
      isQuestOnly: r.loot.isQuestOnly,
      isCommodity: r.item.isCommodity,
      lootMethod: r.loot.lootMethod,
      dropRate: Number(r.loot.dropRate),
      minQty: r.loot.minQty,
      maxQty: r.loot.maxQty,
      avgQty: Number(r.loot.avgQty),
      avgQtyIsAssumed: r.loot.avgQtyIsAssumed,
      confidenceTier: r.loot.confidenceTier,
      sampleSize: r.loot.sampleSize,
      reporterCount: r.loot.reporterCount,
      ciLow: r.loot.ciLow !== null ? Number(r.loot.ciLow) : null,
      ciHigh: r.loot.ciHigh !== null ? Number(r.loot.ciHigh) : null,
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

  // Group world object loot by objectId
  const objMetaById = new Map<number, typeof schema.worldObjects.$inferSelect>();
  const objDropsById = new Map<number, LootDropInput[]>();
  for (const r of worldObjRows) {
    objMetaById.set(r.obj.id, r.obj);
    let list = objDropsById.get(r.obj.id);
    if (!list) {
      list = [];
      objDropsById.set(r.obj.id, list);
    }
    list.push({
      itemId: r.item.id,
      itemName: r.item.name,
      itemClass: r.item.itemClass,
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

  // Evaluate each distinct source once using our canonical profitability engine + exact container raw coin
  const evaluatedSources = new Map<string, EvaluatedActivitySource>();

  const evaluateLootSource = (
    kind: "pickpocket" | "world_object" | "kill",
    targetId: number,
    targetName: string,
    rawCoinMinCopper: number | null,
    rawCoinMaxCopper: number | null,
    baseLoot: LootDropInput[]
  ): EvaluatedActivitySource => {
    // Expected raw coin inside dropped containers (e.g. Heavy Junkbox 3s-6s, Fat Sack of Coins 62s-187s)
    let containerCoinPerActionCopper = 0;
    for (const drop of baseLoot) {
      const avgContainerCoin = containerMoneyByItemId.get(drop.itemId);
      if (avgContainerCoin && avgContainerCoin > 0) {
        containerCoinPerActionCopper += drop.dropRate * drop.avgQty * avgContainerCoin;
      }
    }

    // Unpack container items (Junkboxes, Clams, Sacks of Gems) cleanly without double-counting
    const unpackedLoot = expandContainerLootDrops(baseLoot, containerLootMap);

    const prof = calculateCreatureProfitability(
      {
        creatureId: targetId,
        creatureName: targetName,
        rawCoinMinCopper,
        rawCoinMaxCopper,
        rawCoinSource: rawCoinMinCopper !== null ? "cmangos_classic_db" : null,
        loot: unpackedLoot,
      },
      {
        killsPerHour: 1,
        hourlyExpensesCopper: 0,
        marketFaction,
        commissionRate,
        timeHorizonDays: 1,
      }
    );

    const key = `${kind}:${targetId}`;
    return {
      key,
      kind,
      targetId,
      targetName,
      expectedAdjCopperPerAction:
        prof.egpkLiquidityAdjustedCopper + containerCoinPerActionCopper,
      expectedGrossCopperPerAction:
        prof.egpkGrossEvCopper + containerCoinPerActionCopper,
      rawCoinPerActionCopper: prof.rawCoinPerKillCopper,
      vendorPerActionCopper: prof.vendorValuePerKillCopper,
      ahAdjPerActionCopper: prof.ahLiquidityAdjustedValuePerKillCopper,
      containerCoinPerActionCopper,
      hasData:
        baseLoot.length > 0 ||
        (rawCoinMinCopper !== null && rawCoinMinCopper > 0),
      drops: prof.items
        .filter((i) => i.expectedGrossEvPerKillCopper > 0)
        .map((i) => ({
          itemId: i.itemId,
          itemName: i.itemName,
          quality: i.quality,
          dropRate: i.dropRate,
          avgQty: i.avgQty,
          unitGrossCopper: i.unitGrossCopper,
          channel: i.liquidationChannel,
          expectedAdjCopperPerAction: i.expectedLiquidityAdjustedPerKillCopper,
          expectedGrossCopperPerAction: i.expectedGrossEvPerKillCopper,
          source: i.source,
        })),
    };
  };

  for (const cid of pickpocketCreatureIds) {
    const c = creatureById.get(cid);
    const loot = creatureDropsByKey.get(`pickpocket:${cid}`) ?? [];
    const ppMin =
      c?.rawCoinMinCopper !== null && c?.rawCoinMinCopper !== undefined
        ? Math.round(c.rawCoinMinCopper * ESTIMATED_PICKPOCKET_COIN_RATIO)
        : null;
    const ppMax =
      c?.rawCoinMaxCopper !== null && c?.rawCoinMaxCopper !== undefined
        ? Math.round(c.rawCoinMaxCopper * ESTIMATED_PICKPOCKET_COIN_RATIO)
        : null;
    const res = evaluateLootSource(
      "pickpocket",
      cid,
      c?.name ?? `Creature #${cid}`,
      ppMin,
      ppMax,
      loot
    );
    evaluatedSources.set(res.key, res);
  }

  for (const cid of killCreatureIds) {
    const c = creatureById.get(cid);
    const loot = creatureDropsByKey.get(`kill:${cid}`) ?? [];
    const res = evaluateLootSource(
      "kill",
      cid,
      c?.name ?? `Creature #${cid}`,
      c?.rawCoinMinCopper ?? null,
      c?.rawCoinMaxCopper ?? null,
      loot
    );
    evaluatedSources.set(res.key, res);
  }

  for (const oid of worldObjectIds) {
    const obj = objMetaById.get(oid);
    const loot = objDropsById.get(oid) ?? [];
    const res = evaluateLootSource(
      "world_object",
      oid,
      obj?.name ?? `Object #${oid}`,
      0,
      0,
      loot
    );
    evaluatedSources.set(res.key, res);
  }

  // Evaluate and filter all Rogue dungeon routes
  const searchLower = options.search?.trim().toLowerCase() ?? "";

  let evaluated = ROGUE_SOLO_DUNGEON_ROUTES.filter((r) => {
    if (options.technique && !r.techniques.includes(options.technique)) {
      return false;
    }
    if (options.difficulty && r.difficulty !== options.difficulty) {
      return false;
    }
    if (
      options.maxLevel !== undefined &&
      r.recommendedRogueLevel > options.maxLevel
    ) {
      return false;
    }
    if (searchLower) {
      const textHit =
        r.dungeonName.toLowerCase().includes(searchLower) ||
        r.wingOrRoute.toLowerCase().includes(searchLower) ||
        r.zone.toLowerCase().includes(searchLower) ||
        r.routeSummary.toLowerCase().includes(searchLower) ||
        r.activities.some((a) => a.label.toLowerCase().includes(searchLower));
      if (!textHit) return false;
    }
    return true;
  }).map((route) =>
    calculateRogueDungeonRunProfitability(route, evaluatedSources, profile)
  );

  const sortBy = options.sortBy ?? "gold_per_hour_adj";
  evaluated = evaluated.sort((a, b) => {
    switch (sortBy) {
      case "gold_per_run_adj":
        return (
          b.goldPerRunAdjustedCopper - a.goldPerRunAdjustedCopper ||
          b.goldPerHourAdjustedCopper - a.goldPerHourAdjustedCopper
        );
      case "gold_per_hour_gross":
        return (
          b.goldPerHourGrossCopper - a.goldPerHourGrossCopper ||
          b.goldPerHourAdjustedCopper - a.goldPerHourAdjustedCopper
        );
      case "quickest_run":
        return (
          a.route.estimatedMinutesPerRun - b.route.estimatedMinutesPerRun ||
          b.goldPerHourAdjustedCopper - a.goldPerHourAdjustedCopper
        );
      case "level":
        return (
          a.route.recommendedRogueLevel - b.route.recommendedRogueLevel ||
          b.goldPerHourAdjustedCopper - a.goldPerHourAdjustedCopper
        );
      case "gold_per_hour_adj":
      default:
        return (
          b.goldPerHourAdjustedCopper - a.goldPerHourAdjustedCopper ||
          b.goldPerRunAdjustedCopper - a.goldPerRunAdjustedCopper
        );
    }
  });

  return {
    market: market ?? null,
    profile,
    total: evaluated.length,
    runs: evaluated.map((r, idx) => ({
      rank: idx + 1,
      ...r,
    })),
  };
}
