import type { ItemContribution } from "./types";

export interface CategoryDropSummary {
  categoryKey: string;
  bestDrop: ItemContribution;
  categoryGrossEvPerKillCopper: number;
  categoryAdjEvPerKillCopper: number;
  maxQuality: number;
  maxDropRate: number;
  maxUnitCopper: number;
  itemCount: number;
}

export const VALID_CLASSIFICATIONS = new Set([
  "normal",
  "elite",
  "rare",
  "rareelite",
  "boss",
]);

/**
 * Builds per-itemClass economic summaries from a creature's evaluated drops.
 * Guarantees that filtering Farm Rankings by a specific category (e.g. Recipe,
 * Consumable, Trade Goods):
 * 1. Excludes creatures with zero valued drops in that category.
 * 2. Surfaces a `bestDrop` strictly belonging to the selected category.
 * 3. Computes the combined EV/kill of ALL drops in that category (never single-item shortcuts).
 */
export function buildCategorySummaries(
  items: readonly ItemContribution[]
): Map<string, CategoryDropSummary> {
  const byCategory = new Map<string, CategoryDropSummary>();

  for (const item of items) {
    if (item.expectedGrossEvPerKillCopper <= 0) continue;
    const rawClass = item.itemClass?.trim();
    if (!rawClass) continue;
    const key = rawClass.toLowerCase();

    const existing = byCategory.get(key);
    if (!existing) {
      byCategory.set(key, {
        categoryKey: key,
        bestDrop: item,
        categoryGrossEvPerKillCopper: item.expectedGrossEvPerKillCopper,
        categoryAdjEvPerKillCopper: item.expectedLiquidityAdjustedPerKillCopper,
        maxQuality: item.quality,
        maxDropRate: item.dropRate,
        maxUnitCopper: item.unitGrossCopper,
        itemCount: 1,
      });
    } else {
      existing.categoryGrossEvPerKillCopper +=
        item.expectedGrossEvPerKillCopper;
      existing.categoryAdjEvPerKillCopper +=
        item.expectedLiquidityAdjustedPerKillCopper;
      existing.itemCount += 1;
      if (item.quality > existing.maxQuality) existing.maxQuality = item.quality;
      if (item.dropRate > existing.maxDropRate) {
        existing.maxDropRate = item.dropRate;
      }
      if (item.unitGrossCopper > existing.maxUnitCopper) {
        existing.maxUnitCopper = item.unitGrossCopper;
      }
      const betterAdj =
        item.expectedLiquidityAdjustedPerKillCopper >
        existing.bestDrop.expectedLiquidityAdjustedPerKillCopper;
      const tieBetterGross =
        item.expectedLiquidityAdjustedPerKillCopper ===
          existing.bestDrop.expectedLiquidityAdjustedPerKillCopper &&
        item.expectedGrossEvPerKillCopper >
          existing.bestDrop.expectedGrossEvPerKillCopper;
      if (betterAdj || tieBetterGross) {
        existing.bestDrop = item;
      }
    }
  }

  return byCategory;
}

export function normalizeExcludedClassifications(
  raw?: readonly string[]
): Set<string> {
  const excluded = new Set<string>();
  if (!raw) return excluded;
  for (const entry of raw) {
    const norm = entry.trim().toLowerCase();
    if (VALID_CLASSIFICATIONS.has(norm)) {
      excluded.add(norm);
    }
  }
  return excluded;
}

export function isClassificationExcluded(
  classification: string | null | undefined,
  excluded: ReadonlySet<string>
): boolean {
  if (excluded.size === 0) return false;
  const norm = (classification ?? "normal").trim().toLowerCase();
  return excluded.has(norm);
}
