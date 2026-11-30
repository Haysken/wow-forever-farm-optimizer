import type { BindType, DataStatus } from "@/providers/types";
import type { LootDropInput } from "@/domain/profitability/types";

export interface ContainerContainedItem {
  containerItemId: number;
  containedItemId: number;
  containedItemName: string;
  itemClass?: string | null;
  quality: number;
  bindType: BindType;
  vendorSellCopper: number;
  isCommodity: boolean;
  dropRate: number;
  minQty: number;
  maxQty: number;
  avgQty: number;
  lowestBuyoutCopper: number | null;
  p10Copper: number | null;
  medianCopper: number | null;
  marketValueCopper: number | null;
  clearingPriceCopper: number | null;
  availableQty: number;
  listingCount: number;
  trend7dPct: number | null;
  trend30dPct: number | null;
  priceStatus: DataStatus;
  snapshotAt: Date | null;
  estimatedSoldPerDay: number | null;
  daysSeen: number | null;
  salesDataStatus: DataStatus;
  source: string;
}

/**
 * Unpacks openable container drops (e.g. Big-mouth Clam -> Zesty Clam Meat + Golden Pearl
 * + Black Pearl + Iridescent Pearl) into their expected contained items when opening
 * yields more expected value than selling the unopened container.
 *
 * ZERO DOUBLE-COUNTING GUARANTEE:
 * When a container is unpacked, the unopened container row is replaced by its contained
 * items scaled by `containerDropRate * insideDropRate`, clearly labeled `via <Container>`.
 */
export function expandContainerLootDrops(
  loot: readonly LootDropInput[],
  contentsByContainerId: ReadonlyMap<number, readonly ContainerContainedItem[]>
): LootDropInput[] {
  const expanded: LootDropInput[] = [];

  for (const drop of loot) {
    const contents = contentsByContainerId.get(drop.itemId);
    if (!contents || contents.length === 0) {
      expanded.push(drop);
      continue;
    }

    const unopenedValueCopper = Math.max(
      drop.vendorSellCopper,
      drop.clearingPriceCopper ?? 0
    );
    const expectedOpenedGrossCopper = contents.reduce((sum, c) => {
      const unit = Math.max(c.vendorSellCopper, c.clearingPriceCopper ?? 0);
      return sum + c.dropRate * c.avgQty * unit;
    }, 0);

    // Only unpack when opening actually beats keeping/selling the container unopened
    if (expectedOpenedGrossCopper <= unopenedValueCopper) {
      expanded.push(drop);
      continue;
    }

    for (const c of contents) {
      const effectiveDropRate = Math.min(1, drop.dropRate * c.dropRate);
      if (effectiveDropRate <= 0) continue;

      expanded.push({
        itemId: c.containedItemId,
        itemName: c.containedItemName,
        itemClass: c.itemClass ?? null,
        quality: c.quality,
        bindType: c.bindType,
        vendorSellCopper: c.vendorSellCopper,
        isQuestOnly: false,
        isCommodity: c.isCommodity,
        lootMethod: drop.lootMethod,
        dropRate: effectiveDropRate,
        minQty: c.minQty,
        maxQty: c.maxQty,
        avgQty: drop.avgQty * c.avgQty,
        avgQtyIsAssumed: drop.avgQtyIsAssumed,
        confidenceTier: "ESTIMATED",
        sampleSize: drop.sampleSize,
        reporterCount: drop.reporterCount,
        ciLow: null,
        ciHigh: null,
        source: `${drop.source} · via ${drop.itemName}`,
        lowestBuyoutCopper: c.lowestBuyoutCopper,
        p10Copper: c.p10Copper,
        medianCopper: c.medianCopper,
        marketValueCopper: c.marketValueCopper,
        clearingPriceCopper: c.clearingPriceCopper,
        availableQty: c.availableQty,
        listingCount: c.listingCount,
        trend7dPct: c.trend7dPct,
        trend30dPct: c.trend30dPct,
        priceStatus: c.priceStatus,
        snapshotAt: c.snapshotAt,
        estimatedSoldPerDay: c.estimatedSoldPerDay,
        daysSeen: c.daysSeen,
        salesDataStatus: c.salesDataStatus,
      });
    }
  }

  return expanded;
}
