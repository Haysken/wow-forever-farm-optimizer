import { describe, expect, it } from "vitest";
import {
  buildCategorySummaries,
  isClassificationExcluded,
  normalizeExcludedClassifications,
} from "@/domain/profitability/ranking-filters";
import type { ItemContribution } from "@/domain/profitability/types";

function makeContrib(overrides: Partial<ItemContribution>): ItemContribution {
  return {
    itemId: 1,
    variantId: null,
    suffixId: null,
    suffixName: null,
    variantCountForBase: null,
    variantPriceNote: null,
    itemName: "Test Item",
    itemClass: "Trade Goods",
    quality: 1,
    lootMethod: "kill",
    liquidationChannel: "auction_house",
    dropRate: 0.1,
    avgQty: 1,
    avgQtyIsAssumed: false,
    unitGrossCopper: 1_000,
    effectiveCommissionRate: 0.05,
    depositPenaltyPerUnitCopper: 0,
    expectedGrossEvPerKillCopper: 95,
    expectedLiquidityAdjustedPerKillCopper: 90,
    unknownLiquidityEvPerKillCopper: 0,
    liquidity: {
      score: 80,
      sellingProbability: 0.95,
      daysOfSupply: 0.5,
      status: "ESTIMATED",
      factors: {
        demandScore: 80,
        supplyCompetitionScore: 80,
        stabilityScore: 80,
        observationScore: 80,
      },
    },
    dropMetrics: {
      dropRate: 0.1,
      expectedKillsPerDrop: 10,
      killsFor50Pct: 7,
      killsFor90Pct: 22,
    },
    confidenceTier: "OBSERVED",
    sampleSize: 100,
    source: "everloot",
    priceStatus: "ACTUAL",
    salesDataStatus: "ESTIMATED",
    ...overrides,
  };
}

describe("ranking-filters (category isolation & creature classification)", () => {
  it("groups drops strictly by itemClass, picks the best drop inside each category, and sums category EV", () => {
    const items: ItemContribution[] = [
      makeContrib({
        itemId: 10,
        itemName: "Hand of Edward the Odd",
        itemClass: "Weapon",
        quality: 4,
        unitGrossCopper: 5_000_000,
        expectedGrossEvPerKillCopper: 10_000,
        expectedLiquidityAdjustedPerKillCopper: 8_000,
      }),
      makeContrib({
        itemId: 20,
        itemName: "Recipe: Elixir of Strength",
        itemClass: "Recipe",
        quality: 2,
        unitGrossCopper: 70_000,
        expectedGrossEvPerKillCopper: 665,
        expectedLiquidityAdjustedPerKillCopper: 500,
      }),
      makeContrib({
        itemId: 21,
        itemName: "Plans: Frostguard",
        itemClass: "Recipe",
        quality: 3,
        unitGrossCopper: 250_000,
        expectedGrossEvPerKillCopper: 1_200,
        expectedLiquidityAdjustedPerKillCopper: 1_000,
      }),
      makeContrib({
        itemId: 30,
        itemName: "Zero-EV Potion",
        itemClass: "Consumable",
        expectedGrossEvPerKillCopper: 0,
        expectedLiquidityAdjustedPerKillCopper: 0,
      }),
    ];

    const summaries = buildCategorySummaries(items);
    // Consumable with 0 EV must NOT appear
    expect(summaries.has("consumable")).toBe(false);
    // Recipe category picks Plans: Frostguard (NOT Hand of Edward the Odd!) and sums both recipes
    const recipe = summaries.get("recipe");
    expect(recipe?.bestDrop.itemId).toBe(21);
    expect(recipe?.bestDrop.itemClass).toBe("Recipe");
    expect(recipe?.categoryAdjEvPerKillCopper).toBe(1_500);
    expect(recipe?.categoryGrossEvPerKillCopper).toBe(1_865);
    expect(recipe?.itemCount).toBe(2);
  });

  it("excludes rare, elite, rareelite, and boss classifications cleanly", () => {
    const excluded = normalizeExcludedClassifications([
      "Rare",
      "elite",
      "rareelite",
      "invalid_value",
    ]);
    expect(isClassificationExcluded("normal", excluded)).toBe(false);
    expect(isClassificationExcluded("boss", excluded)).toBe(false);
    expect(isClassificationExcluded("rare", excluded)).toBe(true);
    expect(isClassificationExcluded("elite", excluded)).toBe(true);
    expect(isClassificationExcluded("rareelite", excluded)).toBe(true);
  });
});
