export type SpawnDensityTier =
  | "abundant"
  | "moderate"
  | "scarce"
  | "very_rare"
  | "unknown";

export interface SpawnCapacityInfo {
  spawnCount: number | null;
  respawnSecsMin: number | null;
  respawnSecsMax: number | null;
  avgRespawnSecs: number | null;
  /** Theoretical maximum kills or node harvests per hour based on Classic 1.12 spawns & respawn timer */
  maxKillsPerHour: number | null;
  densityTier: SpawnDensityTier;
}

export interface ZoneSourceCreatureInput {
  creatureId: number;
  creatureName: string;
  zoneName: string | null;
  dropRate: number;
  spawnCount: number | null;
  avgRespawnSecs: number | null;
}

export interface ZoneDiversitySummary {
  zoneName: string;
  /** Number of distinct creature species dropping this item in the zone */
  distinctCreatureTypes: number;
  /** Sum of known Classic 1.12 spawn points across all dropping mobs in the zone */
  totalSpawnsInZone: number;
  /** Spawn-weighted average drop rate across mobs in this zone */
  weightedAvgDropRate: number;
  /** Combined expected drops per full zone sweep: SUM(spawnCount * dropRate) */
  expectedDropsPerSweep: number;
  densityTier: SpawnDensityTier;
  mobs: Array<{
    creatureId: number;
    creatureName: string;
    spawnCount: number | null;
    dropRate: number;
  }>;
}

export function classifySpawnDensity(spawnCount: number | null): SpawnDensityTier {
  if (spawnCount === null || !Number.isFinite(spawnCount) || spawnCount <= 0) {
    return "unknown";
  }
  if (spawnCount >= 25) return "abundant";
  if (spawnCount >= 8) return "moderate";
  if (spawnCount >= 3) return "scarce";
  return "very_rare";
}

export function computeSpawnCapacity(
  spawnCount: number | null,
  respawnSecsMin: number | null,
  respawnSecsMax: number | null
): SpawnCapacityInfo {
  const count =
    spawnCount !== null && Number.isFinite(spawnCount) && spawnCount > 0
      ? Math.round(spawnCount)
      : null;

  const minS =
    respawnSecsMin !== null && Number.isFinite(respawnSecsMin) && respawnSecsMin > 0
      ? Math.round(respawnSecsMin)
      : null;
  const maxS =
    respawnSecsMax !== null && Number.isFinite(respawnSecsMax) && respawnSecsMax > 0
      ? Math.round(respawnSecsMax)
      : null;

  const avgRespawnSecs =
    minS !== null && maxS !== null
      ? Math.round((minS + maxS) / 2)
      : (minS ?? maxS);

  const maxKillsPerHour =
    count !== null && avgRespawnSecs !== null && avgRespawnSecs > 0
      ? Number(((count * 3600) / avgRespawnSecs).toFixed(1))
      : null;

  return {
    spawnCount: count,
    respawnSecsMin: minS,
    respawnSecsMax: maxS,
    avgRespawnSecs,
    maxKillsPerHour,
    densityTier: classifySpawnDensity(count),
  };
}

/**
 * Optionally caps user-requested KPH to the creature/object's physical respawn
 * capacity (`spawnCount * 3600 / avgRespawnSecs`), preventing 1-spawn rares or
 * long-respawn world bosses from assuming an impossible 60 kills/hr.
 */
export function computeEffectiveKph(
  requestedKph: number,
  capacity: SpawnCapacityInfo,
  capBySpawns: boolean
): number {
  const req = Math.max(1, requestedKph);
  if (!capBySpawns || capacity.maxKillsPerHour === null) {
    return req;
  }
  return Math.max(0.01, Math.min(req, capacity.maxKillsPerHour));
}

export function formatRespawnDuration(secs: number | null): string {
  if (secs === null || !Number.isFinite(secs) || secs <= 0) return "—";
  if (secs < 60) return `${secs}s`;
  if (secs < 3600) return `${Math.round(secs / 60)}m`;
  const hrs = secs / 3600;
  return hrs >= 10 ? `${Math.round(hrs)}h` : `${hrs.toFixed(1)}h`;
}

/**
 * Aggregates dropping creatures by zone to measure BOTH diversity (how many distinct
 * creature species drop the item in that zone) and quantity (total spawns in that zone),
 * ranked by expected drops per full zone sweep (`SUM(spawns * dropRate)`).
 */
export function aggregateZoneSourceDiversity(
  sources: readonly ZoneSourceCreatureInput[]
): ZoneDiversitySummary[] {
  const byZone = new Map<
    string,
    {
      mobsById: Map<
        number,
        {
          creatureId: number;
          creatureName: string;
          spawnCount: number | null;
          dropRate: number;
        }
      >;
    }
  >();

  for (const s of sources) {
    const zone = s.zoneName?.trim() || "Unknown Zone";
    let entry = byZone.get(zone);
    if (!entry) {
      entry = { mobsById: new Map() };
      byZone.set(zone, entry);
    }
    const existing = entry.mobsById.get(s.creatureId);
    if (!existing || s.dropRate > existing.dropRate) {
      entry.mobsById.set(s.creatureId, {
        creatureId: s.creatureId,
        creatureName: s.creatureName,
        spawnCount: s.spawnCount,
        dropRate: s.dropRate,
      });
    }
  }

  const summaries: ZoneDiversitySummary[] = [];

  for (const [zoneName, { mobsById }] of byZone.entries()) {
    const mobs = Array.from(mobsById.values()).sort(
      (a, b) =>
        (b.spawnCount ?? 0) * b.dropRate - (a.spawnCount ?? 0) * a.dropRate ||
        b.dropRate - a.dropRate
    );

    let totalSpawnsInZone = 0;
    let weightedDropNum = 0;
    let weightedDropDen = 0;
    let expectedDropsPerSweep = 0;

    for (const m of mobs) {
      const sp = m.spawnCount !== null && m.spawnCount > 0 ? m.spawnCount : 0;
      totalSpawnsInZone += sp;
      if (sp > 0) {
        weightedDropNum += sp * m.dropRate;
        weightedDropDen += sp;
        expectedDropsPerSweep += sp * m.dropRate;
      }
    }

    const weightedAvgDropRate =
      weightedDropDen > 0
        ? weightedDropNum / weightedDropDen
        : mobs.reduce((acc, m) => acc + m.dropRate, 0) / Math.max(1, mobs.length);

    summaries.push({
      zoneName,
      distinctCreatureTypes: mobs.length,
      totalSpawnsInZone,
      weightedAvgDropRate,
      expectedDropsPerSweep: Number(expectedDropsPerSweep.toFixed(2)),
      densityTier: classifySpawnDensity(
        totalSpawnsInZone > 0 ? totalSpawnsInZone : null
      ),
      mobs,
    });
  }

  summaries.sort(
    (a, b) =>
      b.expectedDropsPerSweep - a.expectedDropsPerSweep ||
      b.totalSpawnsInZone - a.totalSpawnsInZone ||
      b.distinctCreatureTypes - a.distinctCreatureTypes
  );

  return summaries;
}
