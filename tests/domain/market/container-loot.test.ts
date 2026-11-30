import { describe, expect, it } from "vitest";
import {
  expandContainerLootDrops,
  type ContainerContainedItem,
} from "@/domain/market/container-loot";
import { calculateCreatureProfitability } from "@/domain/profitability/engine";
import type { LootDropInput } from "@/domain/profitability/types";

function makeClamDrop(): LootDropInput {
  return {
    itemId: 7973,
    itemName: "Big-mouth Clam",
    quality: 1,
    bindType: "none",
    vendorSellCopper: 46,
    isQuestOnly: false,
    isCommodity: true,
    lootMethod: "kill",
    dropRate: 0.3864,
    minQty: 1,
    maxQty: 1,
    avgQty: 1,
    avgQtyIsAssumed: false,
    confidenceTier: "ESTIMATED",
    sampleSize: null,
    reporterCount: null,
    ciLow: null,
    ciHigh: null,
    source: "cmangos_classic_db",
    lowestBuyoutCopper: null,
    p10Copper: null,
    medianCopper: null,
    marketValueCopper: null,
    clearingPriceCopper: null,
    availableQty: 0,
    listingCount: 0,
    trend7dPct: null,
    trend30dPct: null,
    priceStatus: "MISSING",
    snapshotAt: null,
    estimatedSoldPerDay: null,
    daysSeen: null,
    salesDataStatus: "MISSING",
  };
}

describe("expandContainerLootDrops", () => {
  it("unpacks Big-mouth Clam into Zesty Clam Meat and Golden Pearl without double-counting the unopened clam", () => {
    const contents = new Map<number, ContainerContainedItem[]>([
      [
        7973,
        [
          {
            containerItemId: 7973,
            containedItemId: 7974,
            containedItemName: "Zesty Clam Meat",
            quality: 1,
            bindType: "none",
            vendorSellCopper: 45,
            isCommodity: true,
            dropRate: 1.0,
            minQty: 1,
            maxQty: 1,
            avgQty: 1,
            lowestBuyoutCopper: 300,
            p10Copper: 300,
            medianCopper: 350,
            marketValueCopper: 300,
            clearingPriceCopper: 300,
            availableQty: 500,
            listingCount: 40,
            trend7dPct: 0,
            trend30dPct: null,
            priceStatus: "ACTUAL",
            snapshotAt: new Date("2026-11-30T09:00:00Z"),
            estimatedSoldPerDay: 2000,
            daysSeen: 10,
            salesDataStatus: "ESTIMATED",
            source: "cmangos_classic_db",
          },
          {
            containerItemId: 7973,
            containedItemId: 13926,
            containedItemName: "Golden Pearl",
            quality: 2,
            bindType: "none",
            vendorSellCopper: 10_000,
            isCommodity: true,
            dropRate: 0.02,
            minQty: 1,
            maxQty: 1,
            avgQty: 1,
            lowestBuyoutCopper: 250_000,
            p10Copper: 250_000,
            medianCopper: 260_000,
            marketValueCopper: 250_000,
            clearingPriceCopper: 250_000,
            availableQty: 80,
            listingCount: 40,
            trend7dPct: 5,
            trend30dPct: null,
            priceStatus: "ACTUAL",
            snapshotAt: new Date("2026-11-30T09:00:00Z"),
            estimatedSoldPerDay: 120,
            daysSeen: 10,
            salesDataStatus: "ESTIMATED",
            source: "cmangos_classic_db",
          },
        ],
      ],
    ]);

    const expanded = expandContainerLootDrops([makeClamDrop()], contents);
    expect(expanded).toHaveLength(2);
    // Original unopened clam is NOT present (no double counting)
    expect(expanded.some((d) => d.itemId === 7973)).toBe(false);

    const pearl = expanded.find((d) => d.itemId === 13926);
    expect(pearl?.dropRate).toBeCloseTo(0.3864 * 0.02, 8);
    expect(pearl?.source).toContain("via Big-mouth Clam");

    const prof = calculateCreatureProfitability(
      {
        creatureId: 5431,
        creatureName: "Surf Glider",
        rawCoinMinCopper: 0,
        rawCoinMaxCopper: 0,
        rawCoinSource: null,
        loot: expanded,
      },
      { killsPerHour: 60, marketFaction: "alliance", commissionRate: 0.05 }
    );
    expect(prof.egphGrossEvCopper).toBeGreaterThan(100_000);
  });

  it("keeps unopened container when selling unopened exceeds expected opened value", () => {
    const unopenedHighPrice = {
      ...makeClamDrop(),
      clearingPriceCopper: 500_000,
      priceStatus: "ACTUAL" as const,
    };
    const contents = new Map<number, ContainerContainedItem[]>([
      [
        7973,
        [
          {
            containerItemId: 7973,
            containedItemId: 7974,
            containedItemName: "Zesty Clam Meat",
            quality: 1,
            bindType: "none",
            vendorSellCopper: 45,
            isCommodity: true,
            dropRate: 1.0,
            minQty: 1,
            maxQty: 1,
            avgQty: 1,
            lowestBuyoutCopper: 100,
            p10Copper: 100,
            medianCopper: 100,
            marketValueCopper: 100,
            clearingPriceCopper: 100,
            availableQty: 10,
            listingCount: 5,
            trend7dPct: null,
            trend30dPct: null,
            priceStatus: "ACTUAL",
            snapshotAt: null,
            estimatedSoldPerDay: 5,
            daysSeen: 5,
            salesDataStatus: "ESTIMATED",
            source: "cmangos_classic_db",
          },
        ],
      ],
    ]);

    const expanded = expandContainerLootDrops([unopenedHighPrice], contents);
    expect(expanded).toHaveLength(1);
    expect(expanded[0]?.itemId).toBe(7973);
  });
});
