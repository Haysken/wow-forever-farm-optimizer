"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  ExternalLink,
  KeyRound,
  Leaf,
  Pickaxe,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Swords,
} from "lucide-react";
import type {
  DungeonDifficulty,
  EvaluatedRogueDungeonRun,
  RogueTechnique,
} from "@/domain/dungeons/rogue-dungeons";
import {
  CONFIDENCE_BADGE,
  factionBadgeClass,
  formatCopperFull,
  formatCopperShort,
  formatRelativeAge,
  getRarityMeta,
} from "@/lib/wow-ui";
import type { MarketFaction } from "@/providers/types";

interface MarketOption {
  id: string;
  region: string;
  houseId: number;
  faction: MarketFaction;
  displayName: string;
  defaultCommissionRate: string;
  lastSnapshotAt: string | null;
}

const TECHNIQUE_META: Record<
  RogueTechnique,
  { label: string; className: string }
> = {
  pickpocket: {
    label: "Pick Pocket",
    className: "border-yellow-500/40 bg-yellow-500/15 text-yellow-200",
  },
  lockpicking: {
    label: "Lockpicking",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  },
  stealth_herbalism: {
    label: "Stealth Herbs",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  },
  stealth_mining: {
    label: "Stealth Mining",
    className: "border-orange-500/40 bg-orange-500/15 text-orange-200",
  },
  chest_run: {
    label: "Chests / Nodes",
    className: "border-sky-500/40 bg-sky-500/15 text-sky-200",
  },
  boss_solo: {
    label: "Solo Bosses",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-200",
  },
  grave_farm: {
    label: "Graves",
    className: "border-purple-500/40 bg-purple-500/15 text-purple-200",
  },
};

const DIFFICULTY_BADGE: Record<DungeonDifficulty, string> = {
  Easy: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  Moderate: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Advanced: "border-red-500/40 bg-red-500/15 text-red-300",
};

export function RogueDungeonsClient() {
  const [markets, setMarkets] = useState<MarketOption[]>([]);
  const [region, setRegion] = useState<string>("us");
  const [faction, setFaction] = useState<MarketFaction>("unified");
  const [marketId, setMarketId] = useState<string>("us:0");

  // Rogue character profile controls
  const [lockpickingSkill, setLockpickingSkill] = useState<number>(300);
  const [hasHerbalism, setHasHerbalism] = useState<boolean>(true);
  const [herbalismSkill, setHerbalismSkill] = useState<number>(300);
  const [hasMining, setHasMining] = useState<boolean>(false);
  const [miningSkill, setMiningSkill] = useState<number>(300);
  const [includeBossKills, setIncludeBossKills] = useState<boolean>(true);
  const [enforceLockout, setEnforceLockout] = useState<boolean>(true);
  const [expensesGold, setExpensesGold] = useState<number>(0);
  const [commissionOverridePct, setCommissionOverridePct] = useState<string>("");

  // Route filters
  const [technique, setTechnique] = useState<string>("");
  const [difficulty, setDifficulty] = useState<string>("");
  const [maxLevel, setMaxLevel] = useState<string>("60");
  const [search, setSearch] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("gold_per_hour_adj");

  // Data state
  const [runs, setRuns] = useState<EvaluatedRogueDungeonRun[]>([]);
  const [activeMarket, setActiveMarket] = useState<MarketOption | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/markets")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.markets) && data.markets.length > 0) {
          setMarkets(data.markets);
          const first =
            data.markets.find(
              (m: MarketOption) => m.region === "us" && m.faction === "unified"
            ) ?? data.markets[0];
          if (first) {
            setRegion(first.region);
            setFaction(first.faction);
            setMarketId(first.id);
          }
        }
      })
      .catch(() => {
        // handled by main fetch
      });
  }, []);

  const availableRegions = useMemo(() => {
    const set = new Set(markets.map((m) => m.region));
    return set.size > 0 ? Array.from(set) : ["us", "eu"];
  }, [markets]);

  const filteredMarkets = useMemo(() => {
    return markets.filter(
      (m) => m.region === region && m.faction === faction
    );
  }, [markets, region, faction]);

  useEffect(() => {
    if (
      filteredMarkets.length > 0 &&
      !filteredMarkets.some((m) => m.id === marketId)
    ) {
      setMarketId(filteredMarkets[0]!.id);
    }
  }, [filteredMarkets, marketId]);

  const fetchRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set("marketId", marketId);
    params.set("lockpickingSkill", String(lockpickingSkill));
    params.set("herbalismSkill", String(hasHerbalism ? herbalismSkill : 0));
    params.set("miningSkill", String(hasMining ? miningSkill : 0));
    params.set("includeBossKills", includeBossKills ? "true" : "false");
    params.set("enforceLockout", enforceLockout ? "true" : "false");
    params.set(
      "hourlyExpensesCopper",
      String(Math.round(Math.max(0, expensesGold) * 10_000))
    );
    if (commissionOverridePct.trim() !== "") {
      const parsed = Number(commissionOverridePct) / 100;
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < 1) {
        params.set("commissionOverride", String(parsed));
      }
    }
    if (technique) params.set("technique", technique);
    if (difficulty) params.set("difficulty", difficulty);
    if (maxLevel && Number(maxLevel) > 0 && Number(maxLevel) < 60) {
      params.set("maxLevel", maxLevel);
    }
    if (search.trim()) params.set("search", search.trim());
    params.set("sortBy", sortBy);

    try {
      const res = await fetch(`/api/v1/dungeons/rogue?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to load Rogue solo dungeon runs");
      }
      setRuns(data.runs ?? []);
      setActiveMarket(data.market ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Rogue dungeon runs"
      );
    } finally {
      setLoading(false);
    }
  }, [
    marketId,
    lockpickingSkill,
    hasHerbalism,
    herbalismSkill,
    hasMining,
    miningSkill,
    includeBossKills,
    enforceLockout,
    expensesGold,
    commissionOverridePct,
    technique,
    difficulty,
    maxLevel,
    search,
    sortBy,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchRuns();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchRuns]);

  const bestHourlyRun = runs[0] ?? null;
  const bestPerRun = useMemo(() => {
    if (runs.length === 0) return null;
    return [...runs].sort(
      (a, b) => b.goldPerRunAdjustedCopper - a.goldPerRunAdjustedCopper
    )[0]!;
  }, [runs]);

  const bestPureStealth = useMemo(() => {
    const candidates = runs.filter(
      (r) =>
        r.breakdownByCategory.pickpocketAdjCopper +
          r.breakdownByCategory.lockpickingAdjCopper >
        0
    );
    if (candidates.length === 0) return null;
    return [...candidates].sort(
      (a, b) =>
        (b.breakdownByCategory.pickpocketAdjCopper +
          b.breakdownByCategory.lockpickingAdjCopper) *
          b.effectiveRunsPerHour -
        (a.breakdownByCategory.pickpocketAdjCopper +
          a.breakdownByCategory.lockpickingAdjCopper) *
          a.effectiveRunsPerHour
    )[0]!;
  }, [runs]);

  return (
    <div className="space-y-5">
      {/* Rogue Hero Banner */}
      <section className="rounded-xl border border-yellow-500/30 bg-gradient-to-r from-[#171612] via-[#13161f] to-[#1a1514] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-yellow-500/45 bg-yellow-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-200">
                <KeyRound className="h-3 w-3" />
                Rogue Solo Optimization
              </span>
              <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                Classic 1.12 Loot (ESTIMATED) × Live Forever AH (ACTUAL)
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-yellow-100 sm:text-2xl">
              Rogue Solo Dungeon Runs — Pick Pocket, Lockpicking &amp; Stealth Gold
            </h1>
            <p className="mt-1 max-w-3xl text-xs text-zinc-400 sm:text-sm">
              Every Classic/WoW Forever dungeon a Rogue can solo using{" "}
              <strong className="text-yellow-200">Pick Pocket</strong> (including
              unpacked Junkbox coin &amp; drops),{" "}
              <strong className="text-amber-200">Lockpicking</strong> (Relic
              Coffers, Mithril/Iron Bound Chests),{" "}
              <strong className="text-emerald-300">Stealth Herbalism</strong>,{" "}
              <strong className="text-orange-300">Stealth Mining</strong>, and{" "}
              <strong className="text-rose-300">Solo Boss Kills</strong> — priced
              live against the WoW Forever Auction House and capped at 5
              instances/hour.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activeMarket && (
              <span
                className={`rounded-full border px-2.5 py-1 font-medium ${factionBadgeClass(activeMarket.faction)}`}
              >
                {activeMarket.displayName} · Snapshot{" "}
                {formatRelativeAge(activeMarket.lastSnapshotAt)}
              </span>
            )}
            <span className="rounded-full border border-yellow-500/35 bg-yellow-500/10 px-2.5 py-1 text-yellow-200">
              {runs.length} Soloable Rogue Routes
            </span>
          </div>
        </div>
      </section>

      {/* Top KPI Cards */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-yellow-500/30 bg-[#12161f] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">
            #1 Gold / Hour (Your Build)
          </div>
          {bestHourlyRun ? (
            <>
              <div className="mt-1 truncate text-sm font-bold text-yellow-200">
                {bestHourlyRun.route.dungeonName}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-300">
                {formatCopperFull(bestHourlyRun.goldPerHourAdjustedCopper)}/hr
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                Avg {formatCopperShort(bestHourlyRun.goldPerRunAdjustedCopper)}/run ·{" "}
                {bestHourlyRun.effectiveRunsPerHour.toFixed(1)} runs/hr
              </div>
            </>
          ) : (
            <div className="mt-2 text-xs text-zinc-500">Calculating...</div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#12161f] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">
            Highest Avg Gold / Single Run
          </div>
          {bestPerRun ? (
            <>
              <div className="mt-1 truncate text-sm font-bold text-zinc-100">
                {bestPerRun.route.dungeonName}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-200">
                {formatCopperFull(bestPerRun.goldPerRunAdjustedCopper)}/run
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                ~{bestPerRun.route.estimatedMinutesPerRun} min/run · Gross{" "}
                {formatCopperShort(bestPerRun.goldPerRunGrossCopper)}/run
              </div>
            </>
          ) : (
            <div className="mt-2 text-xs text-zinc-500">Calculating...</div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#12161f] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">
            Top Pickpocket + Lockpicking
          </div>
          {bestPureStealth ? (
            <>
              <div className="mt-1 truncate text-sm font-bold text-zinc-100">
                {bestPureStealth.route.dungeonName}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-yellow-300">
                {formatCopperFull(
                  Math.round(
                    (bestPureStealth.breakdownByCategory.pickpocketAdjCopper +
                      bestPureStealth.breakdownByCategory.lockpickingAdjCopper) *
                      bestPureStealth.effectiveRunsPerHour
                  )
                )}
                /hr
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                Stealth pockets &amp; locked coffers/chests only
              </div>
            </>
          ) : (
            <div className="mt-2 text-xs text-zinc-500">Calculating...</div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#12161f] p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">
            Instance Lockout &amp; Build
          </div>
          <div className="mt-1 text-sm font-bold text-zinc-100">
            {enforceLockout ? "Capped at 5 Resets / Hr" : "Uncapped Resets / Hr"}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
            <span className="rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-amber-200">
              LP {lockpickingSkill}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono ${
                hasHerbalism
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                  : "border-zinc-700 bg-zinc-900 text-zinc-500"
              }`}
            >
              Herb {hasHerbalism ? herbalismSkill : "Off"}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono ${
                hasMining
                  ? "border-orange-500/35 bg-orange-500/15 text-orange-200"
                  : "border-zinc-700 bg-zinc-900 text-zinc-500"
              }`}
            >
              Mine {hasMining ? miningSkill : "Off"}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono ${
                includeBossKills
                  ? "border-rose-500/35 bg-rose-500/15 text-rose-200"
                  : "border-zinc-700 bg-zinc-900 text-zinc-500"
              }`}
            >
              Bosses {includeBossKills ? "On" : "Off"}
            </span>
          </div>
          <div className="mt-1.5 text-[10px] text-zinc-500">
            Toggle skills below to match your exact Rogue.
          </div>
        </div>
      </section>

      {/* Market + Rogue Character Profile Controls */}
      <section className="grid gap-4 rounded-xl border border-zinc-800 bg-[#12161f] p-4 lg:grid-cols-12">
        {/* Market Selector */}
        <div className="space-y-2 lg:col-span-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Auction House Market &amp; Costs</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Region
              </label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-[#0d1016] px-2 py-1.5 text-xs text-zinc-100"
              >
                {availableRegions.map((r) => (
                  <option key={r} value={r}>
                    {r.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Faction AH
              </label>
              <select
                value={faction}
                onChange={(e) => setFaction(e.target.value as MarketFaction)}
                className="w-full rounded border border-zinc-700 bg-[#0d1016] px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="unified">All Houses (5%)</option>
                <option value="alliance">Alliance (5%)</option>
                <option value="horde">Horde (5%)</option>
                <option value="neutral">Neutral (15%)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                House
              </label>
              <select
                value={marketId}
                onChange={(e) => setMarketId(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-[#0d1016] px-2 py-1.5 text-xs text-zinc-100"
              >
                {filteredMarkets.length === 0 ? (
                  <option value={marketId}>{marketId}</option>
                ) : (
                  filteredMarkets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.houseId === 0
                        ? "All Houses (Unified)"
                        : `House #${m.houseId}`}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Expenses (g/hr)
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={expensesGold}
                onChange={(e) =>
                  setExpensesGold(Math.max(0, Number(e.target.value) || 0))
                }
                title="Flash Powder, Blinding Powder, Thistle Tea, potions, repairs"
                className="w-full rounded border border-zinc-700 bg-[#0d1016] px-2 py-1.5 text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                AH Cut Override %
              </label>
              <input
                type="number"
                min={0}
                max={95}
                placeholder="Auto"
                value={commissionOverridePct}
                onChange={(e) => setCommissionOverridePct(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-[#0d1016] px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Your Rogue Level
              </label>
              <input
                type="number"
                min={15}
                max={60}
                value={maxLevel}
                onChange={(e) => setMaxLevel(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-[#0d1016] px-2 py-1.5 text-xs text-zinc-100"
              />
            </div>
          </div>
        </div>

        {/* Rogue Skills & Toggles */}
        <div className="space-y-2.5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-yellow-300">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" />
              Rogue Skills, Professions &amp; Combat Mode
            </span>
            <div className="flex flex-wrap gap-1.5 font-normal normal-case">
              <button
                type="button"
                onClick={() => {
                  setLockpickingSkill(300);
                  setHasHerbalism(false);
                  setHasMining(false);
                  setIncludeBossKills(false);
                }}
                className="rounded border border-yellow-500/35 bg-yellow-500/10 px-2 py-0.5 text-[11px] text-yellow-200 hover:bg-yellow-500/20"
              >
                Preset: Pure Stealth (No Profs)
              </button>
              <button
                type="button"
                onClick={() => {
                  setLockpickingSkill(300);
                  setHasHerbalism(true);
                  setHerbalismSkill(300);
                  setHasMining(true);
                  setMiningSkill(300);
                  setIncludeBossKills(true);
                }}
                className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
              >
                Preset: Max All (LP+Herb+Mine+Boss)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-zinc-800 bg-[#0d1016] p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-amber-200">Lockpicking</span>
                <span className="font-mono font-bold text-amber-300">
                  {lockpickingSkill} / 300
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={300}
                step={25}
                value={lockpickingSkill}
                onChange={(e) => setLockpickingSkill(Number(e.target.value))}
                className="mt-1.5 w-full accent-amber-400"
              />
              <div className="mt-0.5 flex justify-between font-mono text-[9px] text-zinc-500">
                <span>0</span>
                <span>125</span>
                <span>175</span>
                <span>225</span>
                <span>250</span>
                <span>300</span>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#0d1016] p-2.5">
              <label className="flex cursor-pointer items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                  <Leaf className="h-3 w-3" />
                  Herbalism
                </span>
                <input
                  type="checkbox"
                  checked={hasHerbalism}
                  onChange={(e) => setHasHerbalism(e.target.checked)}
                  className="accent-emerald-400"
                />
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={300}
                  step={25}
                  disabled={!hasHerbalism}
                  value={herbalismSkill}
                  onChange={(e) => setHerbalismSkill(Number(e.target.value))}
                  className="w-full accent-emerald-400 disabled:opacity-40"
                />
                <span className="w-8 text-right font-mono text-[11px] text-zinc-300">
                  {hasHerbalism ? herbalismSkill : "Off"}
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#0d1016] p-2.5">
              <label className="flex cursor-pointer items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-medium text-orange-300">
                  <Pickaxe className="h-3 w-3" />
                  Mining
                </span>
                <input
                  type="checkbox"
                  checked={hasMining}
                  onChange={(e) => setHasMining(e.target.checked)}
                  className="accent-orange-400"
                />
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={300}
                  step={25}
                  disabled={!hasMining}
                  value={miningSkill}
                  onChange={(e) => setMiningSkill(Number(e.target.value))}
                  className="w-full accent-orange-400 disabled:opacity-40"
                />
                <span className="w-8 text-right font-mono text-[11px] text-zinc-300">
                  {hasMining ? miningSkill : "Off"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-200">
              <input
                type="checkbox"
                checked={includeBossKills}
                onChange={(e) => setIncludeBossKills(e.target.checked)}
                className="accent-rose-400"
              />
              <Swords className="h-3.5 w-3.5" />
              <span>Include Solo Boss / Trash Kills</span>
            </label>

            <label
              title="World of Warcraft Classic limits dungeon resets to 5 instances per hour."
              className="flex cursor-pointer items-center gap-2 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-sky-200"
            >
              <input
                type="checkbox"
                checked={enforceLockout}
                onChange={(e) => setEnforceLockout(e.target.checked)}
                className="accent-sky-400"
              />
              <Clock className="h-3.5 w-3.5" />
              <span>Enforce 5 Instances / Hr Lockout</span>
            </label>
          </div>
        </div>
      </section>

      {/* Technique Chips + Filter & Sort Bar */}
      <section className="rounded-xl border border-zinc-800 bg-[#12161f] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTechnique("")}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                technique === ""
                  ? "border-yellow-400/60 bg-yellow-500/20 text-yellow-100"
                  : "border-zinc-800 bg-[#0d1016] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              All Techniques
            </button>
            {(
              [
                "pickpocket",
                "lockpicking",
                "stealth_herbalism",
                "stealth_mining",
                "chest_run",
                "boss_solo",
                "grave_farm",
              ] as RogueTechnique[]
            ).map((tech) => {
              const active = technique === tech;
              const meta = TECHNIQUE_META[tech];
              return (
                <button
                  key={tech}
                  type="button"
                  onClick={() => setTechnique(active ? "" : tech)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? meta.className
                      : "border-zinc-800 bg-[#0d1016] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              placeholder="Search dungeon, zone, chest..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-52 rounded border border-zinc-800 bg-[#0d1016] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded border border-zinc-700 bg-[#0d1016] px-2 py-1 text-xs text-zinc-100"
            >
              <option value="">Any Difficulty</option>
              <option value="Easy">Easy</option>
              <option value="Moderate">Moderate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <div className="flex items-center gap-1">
              <ArrowUpDown className="h-3.5 w-3.5 text-zinc-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded border border-zinc-700 bg-[#0d1016] px-2 py-1 text-xs text-zinc-100"
              >
                <option value="gold_per_hour_adj">Sort: Gold / Hour (Adj)</option>
                <option value="gold_per_run_adj">Sort: Avg Gold / Run (Adj)</option>
                <option value="gold_per_hour_gross">Sort: Gross EV / Hour</option>
                <option value="quickest_run">Sort: Fastest Run Time</option>
                <option value="level">Sort: Rogue Level</option>
              </select>
            </div>
            <button
              type="button"
              onClick={fetchRuns}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:border-amber-500/40 hover:text-amber-200"
            >
              <RefreshCw
                className={`h-3 w-3 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Ranked Rogue Solo Dungeons Table */}
      <section className="overflow-hidden rounded-xl border border-zinc-800 bg-[#12161f]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 bg-[#0d1017] text-[11px] uppercase tracking-wider text-zinc-400">
                <th className="px-3 py-2.5">Rank</th>
                <th className="px-3 py-2.5">Dungeon &amp; Rogue Route</th>
                <th className="px-3 py-2.5">Level / Req</th>
                <th className="px-3 py-2.5">Techniques</th>
                <th className="px-3 py-2.5 text-right">Time &amp; Pace</th>
                <th className="px-3 py-2.5 text-right">Avg Gold / Run</th>
                <th className="px-3 py-2.5 text-right">Gold / Hour (Adj)</th>
                <th className="px-3 py-2.5">Revenue Breakdown</th>
                <th className="px-3 py-2.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {loading && runs.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-12 text-center text-zinc-500"
                  >
                    Evaluating live Pick Pocket, Lockpicking, Herb, Mining &amp;
                    Boss profitability across all soloable Rogue dungeons...
                  </td>
                </tr>
              ) : runs.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-12 text-center text-zinc-500"
                  >
                    No Rogue dungeon routes match your current filters.
                  </td>
                </tr>
              ) : (
                runs.map((run) => {
                  const isExpanded = expandedId === run.route.id;
                  const b = run.breakdownByCategory;
                  const totalRun = Math.max(1, run.goldPerRunAdjustedCopper);
                  const conf = CONFIDENCE_BADGE[run.confidenceTier];

                  const pillars = [
                    {
                      label: "PP",
                      full: "Pick Pocket",
                      val: b.pickpocketAdjCopper,
                      bar: "bg-yellow-400",
                      text: "text-yellow-300",
                    },
                    {
                      label: "LP/Chest",
                      full: "Lockpicking & Chests",
                      val: b.lockpickingAdjCopper,
                      bar: "bg-amber-500",
                      text: "text-amber-300",
                    },
                    {
                      label: "Herb",
                      full: "Stealth Herbalism",
                      val: b.herbalismAdjCopper,
                      bar: "bg-emerald-400",
                      text: "text-emerald-300",
                    },
                    {
                      label: "Mine",
                      full: "Stealth Mining",
                      val: b.miningAdjCopper,
                      bar: "bg-orange-400",
                      text: "text-orange-300",
                    },
                    {
                      label: "Boss",
                      full: "Solo Boss Kills",
                      val: b.bossKillAdjCopper,
                      bar: "bg-rose-400",
                      text: "text-rose-300",
                    },
                  ].filter((p) => p.val > 0);

                  return (
                    <FragmentRow
                      key={run.route.id}
                      run={run}
                      isExpanded={isExpanded}
                      onToggle={() =>
                        setExpandedId(isExpanded ? null : run.route.id)
                      }
                      pillars={pillars}
                      totalRun={totalRun}
                      conf={conf}
                      marketId={marketId}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Methodology & Transparency Footer */}
      <section className="rounded-xl border border-amber-500/20 bg-[#12161f] p-4 text-[11px] text-zinc-400 space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-amber-200">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
          <span>Data Provenance &amp; Calculation Methodology</span>
        </div>
        <p>
          • <strong>Zero fabricated gold numbers:</strong> Every Avg Gold / Run
          figure is computed live from CMaNGOS Classic 1.12{" "}
          <code>pickpocketing_loot_template</code>,{" "}
          <code>gameobject_loot_template</code> (locked chests, Relic Coffers,
          herbs, mineral veins, clams, graves),{" "}
          <code>item_loot_template</code> + <code>item_template</code> container
          coin (Battered/Worn/Sturdy/Heavy Junkboxes, Fat Sack of Coins), and
          creature boss loot tables (<code>ESTIMATED</code>) combined with live
          WoW Forever Auction House prices (<code>ACTUAL</code>), faction AH
          commissions, vendor floors, and liquidity selling probability.
        </p>
        <p>
          • <strong>Pick Pocket raw copper:</strong> Estimated at 50% of each
          creature&apos;s Classic 1.12 base copper range alongside exact
          Junkbox raw coin (<code>25c–600c</code>) and unpacked items. Adjust
          your Rogue skills and combat toggles above to match your exact setup.
        </p>
      </section>
    </div>
  );
}

function FragmentRow({
  run,
  isExpanded,
  onToggle,
  pillars,
  totalRun,
  conf,
  marketId,
}: {
  run: EvaluatedRogueDungeonRun;
  isExpanded: boolean;
  onToggle: () => void;
  pillars: Array<{
    label: string;
    full: string;
    val: number;
    bar: string;
    text: string;
  }>;
  totalRun: number;
  conf: { short: string; className: string; tooltip: string };
  marketId: string;
}) {
  const b = run.breakdownByCategory;

  return (
    <>
      <tr
        onClick={onToggle}
        className={`cursor-pointer transition-colors hover:bg-yellow-500/[0.04] ${
          isExpanded ? "bg-yellow-500/[0.06]" : ""
        }`}
      >
        <td className="px-3 py-3 font-mono text-zinc-500">#{run.rank}</td>
        <td className="px-3 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-zinc-100">
              {run.route.dungeonName}
            </span>
            <span
              className={`rounded border px-1.5 py-0.2 text-[9px] font-semibold uppercase ${DIFFICULTY_BADGE[run.route.difficulty]}`}
            >
              {run.route.difficulty}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-400">
            {run.route.wingOrRoute}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-500">
            {run.route.zone} · {run.activeActivityCount}/{run.totalActivityCount}{" "}
            route steps active
          </div>
        </td>
        <td className="px-3 py-3 whitespace-nowrap">
          <div className="font-mono text-zinc-200">
            Rogue Lv {run.route.recommendedRogueLevel}+
          </div>
          <div className="text-[10px] text-zinc-500">
            Dungeon {run.route.dungeonLevelRange}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-1 text-[10px]">
            {run.route.minLockpicking > 0 && (
              <span className="rounded bg-amber-500/15 px-1 text-amber-300">
                LP {run.route.minLockpicking}
              </span>
            )}
            {run.route.optionalProfessions.map((p) => (
              <span
                key={p}
                className="rounded bg-zinc-800 px-1 text-zinc-400"
              >
                {p} opt.
              </span>
            ))}
          </div>
        </td>
        <td className="px-3 py-3">
          <div className="flex max-w-[170px] flex-wrap gap-1">
            {run.route.techniques.map((t) => (
              <span
                key={t}
                className={`rounded border px-1.5 py-0.2 text-[9px] font-semibold ${TECHNIQUE_META[t].className}`}
              >
                {TECHNIQUE_META[t].label}
              </span>
            ))}
          </div>
        </td>
        <td className="px-3 py-3 text-right whitespace-nowrap font-mono">
          <div className="text-zinc-200">
            ~{run.route.estimatedMinutesPerRun} min
          </div>
          <div className="text-[10px] text-zinc-400">
            {run.effectiveRunsPerHour.toFixed(1)} runs/hr
          </div>
          {run.isLockoutCapped && (
            <div className="text-[9px] text-sky-300">5/hr lockout cap</div>
          )}
        </td>
        <td className="px-3 py-3 text-right whitespace-nowrap font-mono">
          <div className="text-sm font-bold text-yellow-200">
            {formatCopperFull(run.goldPerRunAdjustedCopper)}
          </div>
          <div className="text-[10px] text-zinc-500">
            Gross: {formatCopperShort(run.goldPerRunGrossCopper)}
          </div>
          {run.rawCoinPerRunCopper > 0 && (
            <div className="text-[10px] text-amber-400/80">
              Coin: {formatCopperShort(run.rawCoinPerRunCopper)}
            </div>
          )}
        </td>
        <td className="px-3 py-3 text-right whitespace-nowrap font-mono">
          <div className="text-sm font-bold text-amber-300">
            {formatCopperFull(run.goldPerHourAdjustedCopper)}
          </div>
          <div className="text-[10px] text-zinc-500">
            Gross: {formatCopperShort(run.goldPerHourGrossCopper)}
          </div>
          <span
            title={conf.tooltip}
            className={`mt-0.5 inline-block rounded border px-1 py-0.2 text-[9px] font-semibold ${conf.className}`}
          >
            {conf.short}
          </span>
        </td>
        <td className="px-3 py-3 min-w-[160px]">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            {pillars.map((p) => (
              <div
                key={p.label}
                style={{ width: `${Math.max(4, (p.val / totalRun) * 100)}%` }}
                title={`${p.full}: ${formatCopperFull(p.val)}/run`}
                className={p.bar}
              />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px]">
            {pillars.map((p) => (
              <span key={p.label} className={`font-mono ${p.text}`}>
                {p.label}: {formatCopperShort(p.val)}
              </span>
            ))}
          </div>
        </td>
        <td className="px-3 py-3 text-right whitespace-nowrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            className="inline-flex items-center gap-1 rounded border border-yellow-500/35 bg-yellow-500/10 px-2.5 py-1 text-[11px] font-semibold text-yellow-200 hover:bg-yellow-500/20"
          >
            <span>{isExpanded ? "Hide" : "Route"}</span>
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-[#0d1017]">
          <td colSpan={9} className="p-4">
            <div className="space-y-4">
              {/* Summary & Category Breakdown Cards */}
              <div className="grid gap-3 md:grid-cols-12">
                <div className="rounded-lg border border-zinc-800 bg-[#12161f] p-3.5 md:col-span-7 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-yellow-200">
                    <Sparkles className="h-3.5 w-3.5 text-yellow-400" />
                    <span>
                      {run.route.dungeonName} — Tactical Rogue Route Guide
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    {run.route.routeSummary}
                  </p>
                  <div className="text-[11px] text-zinc-400">
                    <strong className="text-zinc-200">Recommended Spec:</strong>{" "}
                    {run.route.recommendedSpec}
                  </div>
                  <ol className="list-decimal space-y-1 pl-4 text-[11px] text-zinc-300">
                    {run.route.tacticalSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                  {run.route.stealthHazards.length > 0 && (
                    <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200 space-y-0.5">
                      <div className="font-semibold">
                        Stealth Hazards &amp; Tips:
                      </div>
                      {run.route.stealthHazards.map((h, i) => (
                        <div key={i}>• {h}</div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-zinc-800 bg-[#12161f] p-3.5 md:col-span-5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Coins className="h-3.5 w-3.5 text-amber-400" />
                    <span>Gold per Run Breakdown (Live AH + Vendor)</span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {[
                      {
                        label: "Pick Pocket (Items + Junkboxes + Est. Coin)",
                        adj: b.pickpocketAdjCopper,
                        gross: b.pickpocketGrossCopper,
                        color: "text-yellow-300",
                      },
                      {
                        label: "Lockpicking, Coffers, Chests & Nodes",
                        adj: b.lockpickingAdjCopper,
                        gross: b.lockpickingGrossCopper,
                        color: "text-amber-300",
                      },
                      {
                        label: "Stealth Herbalism",
                        adj: b.herbalismAdjCopper,
                        gross: b.herbalismGrossCopper,
                        color: "text-emerald-300",
                      },
                      {
                        label: "Stealth Mining",
                        adj: b.miningAdjCopper,
                        gross: b.miningGrossCopper,
                        color: "text-orange-300",
                      },
                      {
                        label: "Solo Boss & Trash Kills",
                        adj: b.bossKillAdjCopper,
                        gross: b.bossKillGrossCopper,
                        color: "text-rose-300",
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between rounded border border-zinc-800/80 bg-[#0d1016] px-2.5 py-1.5"
                      >
                        <span className="text-zinc-300">{row.label}</span>
                        <span className={`font-mono font-semibold ${row.color}`}>
                          {formatCopperFull(row.adj)}
                          {row.gross > row.adj && (
                            <span className="ml-1 text-[10px] font-normal text-zinc-500">
                              (gross {formatCopperShort(row.gross)})
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-zinc-700 pt-2 font-bold">
                      <span className="text-zinc-100">
                        Total Avg Gold / Run ({run.effectiveRunsPerHour.toFixed(1)}{" "}
                        runs/hr)
                      </span>
                      <span className="font-mono text-sm text-yellow-200">
                        {formatCopperFull(run.goldPerRunAdjustedCopper)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Activities Table + Top Drops per Run Table */}
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="overflow-hidden rounded-lg border border-zinc-800 bg-[#12161f] lg:col-span-7">
                  <div className="border-b border-zinc-800 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Run Targets &amp; Lockpicking / Gathering Steps (
                    {run.activities.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#0d1016] text-[10px] uppercase text-zinc-500">
                        <tr>
                          <th className="px-2.5 py-1.5">Target / Object</th>
                          <th className="px-2.5 py-1.5 text-right">Qty/Run</th>
                          <th className="px-2.5 py-1.5 text-right">EV / Each</th>
                          <th className="px-2.5 py-1.5 text-right">
                            Total / Run
                          </th>
                          <th className="px-2.5 py-1.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {run.activities.map((act, idx) => (
                          <tr
                            key={`${act.kind}-${act.targetId}-${idx}`}
                            className={
                              act.active ? "" : "bg-zinc-900/50 opacity-55"
                            }
                          >
                            <td className="px-2.5 py-1.5">
                              {act.kind === "world_object" ? (
                                <a
                                  href={`https://everlookdb.com/object/${act.targetId}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-emerald-200 hover:underline"
                                >
                                  <span>{act.label}</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              ) : (
                                <Link
                                  href={`/creatures/${act.targetId}?marketId=${encodeURIComponent(marketId)}`}
                                  className="font-medium text-zinc-100 hover:text-amber-300 hover:underline"
                                >
                                  {act.label}
                                </Link>
                              )}
                              {act.notes && (
                                <div className="text-[10px] text-zinc-500">
                                  {act.notes}
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-zinc-300">
                              ×{act.countPerRun}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-zinc-400">
                              {formatCopperShort(act.perActionAdjCopper)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-amber-200">
                              {act.active
                                ? formatCopperFull(act.totalRunAdjCopper)
                                : "—"}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {act.active ? (
                                <span className="rounded border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.2 text-[9px] font-semibold text-emerald-300">
                                  ACTIVE
                                </span>
                              ) : (
                                <span className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.2 text-[9px] text-zinc-400">
                                  {act.skippedReason}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="overflow-hidden rounded-lg border border-zinc-800 bg-[#12161f] lg:col-span-5">
                  <div className="border-b border-zinc-800 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Top Expected Drops per Run ({run.topDropsPerRun.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#0d1016] text-[10px] uppercase text-zinc-500">
                        <tr>
                          <th className="px-2.5 py-1.5">Item</th>
                          <th className="px-2.5 py-1.5 text-right">Est. Qty</th>
                          <th className="px-2.5 py-1.5 text-right">Unit</th>
                          <th className="px-2.5 py-1.5 text-right">EV / Run</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {run.topDropsPerRun.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-3 py-6 text-center text-zinc-500"
                            >
                              No valued item drops active with current skill
                              settings.
                            </td>
                          </tr>
                        ) : (
                          run.topDropsPerRun.map((d) => {
                            const rarity = getRarityMeta(d.quality);
                            return (
                              <tr key={d.itemId}>
                                <td className="px-2.5 py-1.5">
                                  <Link
                                    href={`/items/${d.itemId}?marketId=${encodeURIComponent(marketId)}`}
                                    className={`font-medium hover:underline ${rarity.textClass}`}
                                  >
                                    {d.itemName}
                                  </Link>
                                  <div className="text-[9px] uppercase text-zinc-500">
                                    {d.channel === "auction_house"
                                      ? "AH"
                                      : d.channel}
                                  </div>
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-zinc-300">
                                  {d.expectedQtyPerRun.toFixed(2)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono text-zinc-400">
                                  {formatCopperShort(d.unitGrossCopper)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-amber-300">
                                  {formatCopperShort(d.expectedAdjCopperPerRun)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
