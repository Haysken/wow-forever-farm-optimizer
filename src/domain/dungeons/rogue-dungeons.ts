import type { ConfidenceTier, MarketFaction } from "@/providers/types";

export type RogueTechnique =
  | "pickpocket"
  | "lockpicking"
  | "stealth_herbalism"
  | "stealth_mining"
  | "boss_solo"
  | "chest_run"
  | "grave_farm";

export type DungeonDifficulty = "Easy" | "Moderate" | "Advanced";

export type ActivityCategory =
  | "pickpocket"
  | "lockpicking"
  | "herbalism"
  | "mining"
  | "boss_kill";

export interface DungeonActivitySpec {
  kind: "pickpocket" | "world_object" | "kill";
  /** Creature ID (for pickpocket/kill) or World Object ID (for world_object) */
  targetId: number;
  label: string;
  category: ActivityCategory;
  /** Realistic average targets/nodes looted per single dungeon reset */
  countPerRun: number;
  requiredLockpicking?: number;
  requiredHerbalism?: number;
  requiredMining?: number;
  optional?: boolean;
  notes?: string;
}

export interface RogueDungeonRouteSpec {
  id: string;
  dungeonName: string;
  wingOrRoute: string;
  zone: string;
  mapId: number;
  recommendedRogueLevel: number;
  dungeonLevelRange: string;
  difficulty: DungeonDifficulty;
  estimatedMinutesPerRun: number;
  techniques: RogueTechnique[];
  minLockpicking: number;
  optionalProfessions: Array<"Herbalism" | "Mining">;
  recommendedSpec: string;
  stealthHazards: string[];
  routeSummary: string;
  tacticalSteps: string[];
  activities: DungeonActivitySpec[];
}

export interface RogueProfileParams {
  lockpickingSkill: number;
  herbalismSkill: number;
  miningSkill: number;
  includeBossKills: boolean;
  enforceLockout: boolean;
  hourlyExpensesCopper: number;
  marketFaction: MarketFaction;
  commissionRate: number;
}

export interface EvaluatedSourceDrop {
  itemId: number;
  itemName: string;
  quality: number;
  dropRate: number;
  avgQty: number;
  unitGrossCopper: number;
  channel: string;
  expectedAdjCopperPerAction: number;
  expectedGrossCopperPerAction: number;
  source: string;
}

export interface EvaluatedActivitySource {
  key: string; // `${kind}:${targetId}`
  kind: "pickpocket" | "world_object" | "kill";
  targetId: number;
  targetName: string;
  expectedAdjCopperPerAction: number;
  expectedGrossCopperPerAction: number;
  rawCoinPerActionCopper: number;
  vendorPerActionCopper: number;
  ahAdjPerActionCopper: number;
  containerCoinPerActionCopper: number;
  hasData: boolean;
  drops: EvaluatedSourceDrop[];
}

export interface EvaluatedDungeonActivity {
  kind: "pickpocket" | "world_object" | "kill";
  targetId: number;
  label: string;
  category: ActivityCategory;
  countPerRun: number;
  active: boolean;
  skippedReason: string | null;
  perActionAdjCopper: number;
  perActionGrossCopper: number;
  totalRunAdjCopper: number;
  totalRunGrossCopper: number;
  rawCoinRunCopper: number;
  hasData: boolean;
  requiredLockpicking?: number;
  requiredHerbalism?: number;
  requiredMining?: number;
  notes?: string;
}

export interface DungeonTopDrop {
  itemId: number;
  itemName: string;
  quality: number;
  expectedQtyPerRun: number;
  unitGrossCopper: number;
  channel: string;
  expectedAdjCopperPerRun: number;
  expectedGrossCopperPerRun: number;
  sources: string[];
}

export interface EvaluatedRogueDungeonRun {
  rank: number;
  route: RogueDungeonRouteSpec;
  runsPerHourRaw: number;
  effectiveRunsPerHour: number;
  isLockoutCapped: boolean;
  goldPerRunAdjustedCopper: number;
  goldPerRunGrossCopper: number;
  goldPerHourAdjustedCopper: number;
  goldPerHourGrossCopper: number;
  breakdownByCategory: {
    pickpocketAdjCopper: number;
    lockpickingAdjCopper: number;
    herbalismAdjCopper: number;
    miningAdjCopper: number;
    bossKillAdjCopper: number;
    pickpocketGrossCopper: number;
    lockpickingGrossCopper: number;
    herbalismGrossCopper: number;
    miningGrossCopper: number;
    bossKillGrossCopper: number;
  };
  rawCoinPerRunCopper: number;
  activeActivityCount: number;
  totalActivityCount: number;
  confidenceTier: ConfidenceTier;
  activities: EvaluatedDungeonActivity[];
  topDropsPerRun: DungeonTopDrop[];
}

export const CLASSIC_INSTANCE_LOCKOUT_PER_HOUR = 5;

/**
 * Curated catalog of all soloable Classic 1.12 / WoW Forever Rogue dungeon routes.
 * Every targetId references a verified CMaNGOS Classic 1.12 creature or world object
 * synced into PostgreSQL; zero gold figures are hardcoded — all valuations derive
 * live from database loot/pickpocket/container tables × live WoW Forever AH prices.
 */
export const ROGUE_SOLO_DUNGEON_ROUTES: readonly RogueDungeonRouteSpec[] = [
  {
    id: "brd-pickpocket-coffer",
    dungeonName: "Blackrock Depths",
    wingOrRoute: "Pickpocket Loop + Coffer Vault + Grim Guzzler",
    zone: "Blackrock Mountain",
    mapId: 230,
    recommendedRogueLevel: 54,
    dungeonLevelRange: "52–60",
    difficulty: "Moderate",
    estimatedMinutesPerRun: 12,
    techniques: ["pickpocket", "lockpicking", "stealth_mining", "boss_solo"],
    minLockpicking: 250,
    optionalProfessions: ["Mining"],
    recommendedSpec: "Subtlety 21+ (Master of Deception 5/5, Camouflage 5/5, Preparation, Elusiveness)",
    stealthHazards: [
      "Bloodhound patrols see through stealth — Sap or Distract before crossing the Arena ramp.",
      "Pickpocket resist triggers combat: keep Vanish, Blind, and Sprint off cooldown.",
    ],
    routeSummary:
      "The iconic Classic Rogue solo gold farm: stealth-pickpocket ~90 dwarves across Ring of Law, Hall of Crafting, and Grim Guzzler for Heavy/Sturdy Junkboxes, potions, gems, and Relic Coffer Keys, unlock Relic Coffers in the Vault (Fat Sack of Coins + gems), and optionally solo Plugger Spazzring or mine Dark Iron.",
    tacticalSteps: [
      "Enter BRD, stealth past the entrance guards, and pickpocket the Arena spectators and Ring of Law hallway.",
      "Clear pockets along East Garrison & Hall of Crafting (Anvilrage Guardsmen, Footmen, Soldiers, and Shadowforge Senators).",
      "Use accumulated Relic Coffer Keys (or Lockpicking 250+) in the Vault for Fat Sack of Coins, Sack of Gems, and vendor jewelry.",
      "Optional: head to the Grim Guzzler to pickpocket Plugger Spazzring (Grim Guzzler Key) and solo him for Barman Shanker / vendorables, or mine Dark Iron Deposits.",
      "Reset instance (capped at 5 resets/hr) and open Heavy/Sturdy Junkboxes between lockouts.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 8891,
        label: "Anvilrage Guardsman (Pickpocket)",
        category: "pickpocket",
        countPerRun: 30,
        notes: "Ring of Law & Garrison loop — Sturdy Junkbox + Star Ruby + Superior Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 8892,
        label: "Anvilrage Footman (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "East Garrison & Prison Wing patrols",
      },
      {
        kind: "pickpocket",
        targetId: 8904,
        label: "Shadowforge Senator (Pickpocket)",
        category: "pickpocket",
        countPerRun: 20,
        notes: "Domicile & Lyceum approach — Heavy Junkbox + Star Ruby",
      },
      {
        kind: "pickpocket",
        targetId: 8893,
        label: "Anvilrage Soldier (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "West Garrison & Coffer approach",
      },
      {
        kind: "world_object",
        targetId: 160836,
        label: "Relic Coffer (Vault)",
        category: "lockpicking",
        countPerRun: 6,
        requiredLockpicking: 250,
        notes: "Up to 12 coffers in Vault (uses Relic Coffer Keys / Lockpicking 250): Fat Sack of Coins + Sack of Gems",
      },
      {
        kind: "world_object",
        targetId: 161495,
        label: "Secret Safe (Dark Keeper Vault)",
        category: "lockpicking",
        countPerRun: 0.5,
        requiredLockpicking: 250,
        notes: "Available on runs where you loot the Dark Keeper portrait & key",
      },
      {
        kind: "world_object",
        targetId: 165658,
        label: "Dark Iron Deposit",
        category: "mining",
        countPerRun: 2,
        requiredMining: 230,
        optional: true,
        notes: "Optional Mining 230 nodes near Highway & Hall of Crafting (Dark Iron Ore / Blood of the Mountain)",
      },
      {
        kind: "kill",
        targetId: 9499,
        label: "Plugger Spazzring (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Soloable in Grim Guzzler with Evasion + Vanish/Blind reset — drops Barman Shanker & BoP vendor blues",
      },
      {
        kind: "kill",
        targetId: 9024,
        label: "Pyromancer Loregrain (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Optional Lv 52 boss near Vault (drops vendor blues & enchanting formula)",
      },
    ],
  },
  {
    id: "dme-stealth-herbs-tomes",
    dungeonName: "Dire Maul East",
    wingOrRoute: "Stealth Herbs + Dusty Tomes + Locked Chests + Optional Thorium",
    zone: "Feralas",
    mapId: 429,
    recommendedRogueLevel: 60,
    dungeonLevelRange: "55–60",
    difficulty: "Moderate",
    estimatedMinutesPerRun: 10,
    techniques: ["stealth_herbalism", "lockpicking", "chest_run", "stealth_mining"],
    minLockpicking: 225,
    optionalProfessions: ["Herbalism", "Mining"],
    recommendedSpec: "Subtlety 21+ (Master of Deception 5/5, Preparation, Vanish, Distract)",
    stealthHazards: [
      "Stealthing past Whip Lasher packs requires hugging walls; keep Sprint + Vanish ready.",
      "Rich Thorium Veins behind Alzzin require either soloing/skipping or a jump-run partner; toggle Mining off if doing pure herb/tome stealth runs.",
    ],
    routeSummary:
      "Ultra-fast 10-minute stealth loop in Dire Maul East harvesting Ghost Mushroom, Dreamfoil, Gromsblood, Warpwood Pods, A Dusty Tome (class books / Foror's Compendium), and Large Mithril Bound Chests — easily hitting the 5 runs/hour lockout cap.",
    tacticalSteps: [
      "Enter DME via the side entrance, stealth down into the Conservatory garden.",
      "Loot all reachable Ghost Mushroom, Dreamfoil, and Gromsblood nodes plus Warpwood Pods along the perimeter.",
      "Check all 4 Dusty Tome spawn points for Foror's Compendium of Dragon Slaying and class books.",
      "Sap guards next to Large Mithril Bound Chests (Lockpicking 225) and Large Solid Chests.",
      "Optional (Mining 275): drop to the lower tunnel if clearing to Rich Thorium Veins, otherwise logout-reset to entrance.",
    ],
    activities: [
      {
        kind: "world_object",
        targetId: 142144,
        label: "Ghost Mushroom (Conservatory)",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 245,
        optional: true,
        notes: "High-value Shadow Protection / Elixir herb (2–4 nodes per DME reset)",
      },
      {
        kind: "world_object",
        targetId: 176584,
        label: "Dreamfoil",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 270,
        optional: true,
        notes: "Guaranteed raid consumable demand in Conservatory garden",
      },
      {
        kind: "world_object",
        targetId: 142145,
        label: "Gromsblood",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 250,
        optional: true,
        notes: "Satyr wing & garden edges",
      },
      {
        kind: "world_object",
        targetId: 179548,
        label: "A Dusty Tome (Book Spawn)",
        category: "lockpicking",
        countPerRun: 1.5,
        notes: "Free-loot book spawns across DM wings — drops class books & high-value tomes",
      },
      {
        kind: "world_object",
        targetId: 179528,
        label: "Warpwood Pod",
        category: "lockpicking",
        countPerRun: 4,
        notes: "No skill required — opens for potions, herbs, and occasional green BoEs",
      },
      {
        kind: "world_object",
        targetId: 153469,
        label: "Large Mithril Bound Chest",
        category: "lockpicking",
        countPerRun: 1,
        requiredLockpicking: 225,
        notes: "Requires Lockpicking 225 + Sap/Blind on nearby Satyr",
      },
      {
        kind: "world_object",
        targetId: 153464,
        label: "Large Solid Chest",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked chest spawns in Conservatory / Satyr side rooms",
      },
      {
        kind: "world_object",
        targetId: 175404,
        label: "Rich Thorium Vein (Alzzin Tunnel)",
        category: "mining",
        countPerRun: 2,
        requiredMining: 275,
        optional: true,
        notes: "Arcane Crystals & Thorium Ore (requires Mining 275 & tunnel access)",
      },
    ],
  },
  {
    id: "zg-stealth-bloodvine-pickpocket",
    dungeonName: "Zul'Gurub (20-Man)",
    wingOrRoute: "Stealth Bloodvine Herbs + Gurubashi Pickpocket",
    zone: "Stranglethorn Vale",
    mapId: 309,
    recommendedRogueLevel: 60,
    dungeonLevelRange: "60 Raid",
    difficulty: "Advanced",
    estimatedMinutesPerRun: 15,
    techniques: ["stealth_herbalism", "pickpocket"],
    minLockpicking: 0,
    optionalProfessions: ["Herbalism"],
    recommendedSpec: "Subtlety (Master of Deception 5/5, Camouflage 5/5, Preparation, Imp. Sap)",
    stealthHazards: [
      "Panthers and Stealth-detecting Bat Riders will pull on sight — map safe pathing carefully.",
      "Requires being in a raid group (or un-saved raid ID) to zone in; herbs only spawn on fresh/un-cleared ZG trash.",
    ],
    routeSummary:
      "High-ceiling Lv 60 Rogue solo stealth route inside Zul'Gurub: gather ZG-exclusive herbs (20% chance for Bloodvine on every Dreamfoil, Mountain Silversage, Golden Sansam, Purple Lotus, and Sungrass node!) while pickpocketing Gurubashi/Hakkari mobs for 20% Heavy Junkboxes.",
    tacticalSteps: [
      "Enter an un-saved Zul'Gurub raid instance in stealth.",
      "Sweep safe Dreamfoil, Mountain Silversage, Golden Sansam, Purple Lotus, and Sungrass nodes (each rolls Bloodvine at ~20% with Blood Scythe equipped).",
      "Pickpocket isolated Gurubashi Blood Drinkers, Axe Throwers, and Hakkari Priests (high 20% Heavy Junkbox drop rate!).",
      "Use Blind/Sap + Vanish to grab contested herb spawns safely, then zone out and reset (do not kill any bosses to avoid raid lockout!).",
    ],
    activities: [
      {
        kind: "world_object",
        targetId: 180168,
        label: "ZG Dreamfoil (Bloodvine Node)",
        category: "herbalism",
        countPerRun: 4,
        requiredHerbalism: 270,
        optional: true,
        notes: "Drops Dreamfoil + 20% Bloodvine",
      },
      {
        kind: "world_object",
        targetId: 180166,
        label: "ZG Mountain Silversage (Bloodvine Node)",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 280,
        optional: true,
        notes: "Drops Mountain Silversage + 20% Bloodvine",
      },
      {
        kind: "world_object",
        targetId: 180167,
        label: "ZG Golden Sansam (Bloodvine Node)",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 260,
        optional: true,
        notes: "Drops Golden Sansam + 20% Bloodvine",
      },
      {
        kind: "world_object",
        targetId: 180165,
        label: "ZG Purple Lotus (Bloodvine Node)",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 210,
        optional: true,
        notes: "Drops Purple Lotus + 20% Bloodvine",
      },
      {
        kind: "world_object",
        targetId: 180164,
        label: "ZG Sungrass (Bloodvine Node)",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 230,
        optional: true,
        notes: "Drops Sungrass + 20% Bloodvine",
      },
      {
        kind: "pickpocket",
        targetId: 11353,
        label: "Gurubashi Blood Drinker (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "20% Heavy Junkbox drop rate + high base coin tier",
      },
      {
        kind: "pickpocket",
        targetId: 11350,
        label: "Gurubashi Axe Thrower (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "Entry courtyard & Venoxis ramp",
      },
      {
        kind: "pickpocket",
        targetId: 11830,
        label: "Hakkari Priest (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Temple stairs & bridge packs",
      },
    ],
  },
  {
    id: "maraudon-stealth-herbs-bosses",
    dungeonName: "Maraudon",
    wingOrRoute: "Ghost Mushroom / Mithril Stealth + Tinkerer & Rotgrip Solo",
    zone: "Desolace",
    mapId: 349,
    recommendedRogueLevel: 52,
    dungeonLevelRange: "45–52",
    difficulty: "Moderate",
    estimatedMinutesPerRun: 14,
    techniques: ["stealth_herbalism", "stealth_mining", "pickpocket", "boss_solo"],
    minLockpicking: 0,
    optionalProfessions: ["Herbalism", "Mining"],
    recommendedSpec: "Combat / Hybrid (Riposte, Evasion, Sprint, Blade Flurry) or Subtlety for pure herb/mine",
    stealthHazards: [
      "Slimes and hydras do not detect stealth, making Purple/Orange herb routes extremely safe.",
      "Tinkerer Gizlock & Rotgrip are soloable at Lv 60 with Evasion + cooldowns; disable Boss Kills if pure stealthing.",
    ],
    routeSummary:
      "Classic Rogue double-gathering & solo-boss powerhouse: Maraudon contains 29 Ghost Mushroom spawns (~5–6 per reset!), Blindweed, Mithril & Truesilver veins, Satyr pickpocketing, plus soloable bosses (Tinkerer Gizlock, Rotgrip, Lord Vyletongue) dropping high-vendor blues.",
    tacticalSteps: [
      "Enter via Purple or Scepter portal (Inner Maraudon) in stealth.",
      "Harvest all Ghost Mushroom and Blindweed nodes along the waterfall and cavern ledges.",
      "Mine Mithril and Truesilver Deposits along the rock walls (Mining 175–230).",
      "Pickpocket Putridus Satyrs & Tricksters along the Purple corridor for Sturdy Junkboxes & Aquamarines.",
      "Optional (Lv 60 Combat/Geared): solo Tinkerer Gizlock, Rotgrip, and Lord Vyletongue for guaranteed high-vendor blue drops.",
    ],
    activities: [
      {
        kind: "world_object",
        targetId: 142144,
        label: "Ghost Mushroom",
        category: "herbalism",
        countPerRun: 5,
        requiredHerbalism: 245,
        optional: true,
        notes: "29 spawn points in Maraudon — best solo Ghost Mushroom density in Classic",
      },
      {
        kind: "world_object",
        targetId: 142143,
        label: "Blindweed",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 235,
        optional: true,
        notes: "Waterfalls & Poison Falls shore",
      },
      {
        kind: "world_object",
        targetId: 2040,
        label: "Mithril Deposit",
        category: "mining",
        countPerRun: 3,
        requiredMining: 175,
        optional: true,
        notes: "18 spawn locations across Orange/Purple/Inner tunnels",
      },
      {
        kind: "world_object",
        targetId: 2047,
        label: "Truesilver Deposit",
        category: "mining",
        countPerRun: 1,
        requiredMining: 230,
        optional: true,
        notes: "Rare upgrade spawn on Mithril nodes",
      },
      {
        kind: "pickpocket",
        targetId: 11791,
        label: "Putridus Trickster (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Purple Wing satyrs — Sturdy Junkbox (10.4%) + Aquamarine",
      },
      {
        kind: "pickpocket",
        targetId: 11790,
        label: "Putridus Satyr (Pickpocket)",
        category: "pickpocket",
        countPerRun: 10,
        notes: "Purple Wing entrance & ramp",
      },
      {
        kind: "kill",
        targetId: 13601,
        label: "Tinkerer Gizlock (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Guaranteed blue drop (high vendor value) + ~1g raw coin",
      },
      {
        kind: "kill",
        targetId: 13596,
        label: "Rotgrip (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Underwater boss — straightforward solo with Evasion + healing potion",
      },
      {
        kind: "kill",
        targetId: 12236,
        label: "Lord Vyletongue (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Purple wing boss — drops BoP blues (vendor/DE) + raw coin",
      },
    ],
  },
  {
    id: "sm-stealth-chests-herbs",
    dungeonName: "Scarlet Monastery",
    wingOrRoute: "GY + Library + Armory + Cathedral (Pickpocket, Chests & Herbs)",
    zone: "Tirisfal Glades",
    mapId: 189,
    recommendedRogueLevel: 40,
    dungeonLevelRange: "30–42",
    difficulty: "Easy",
    estimatedMinutesPerRun: 14,
    techniques: ["pickpocket", "lockpicking", "stealth_herbalism", "chest_run", "boss_solo"],
    minLockpicking: 175,
    optionalProfessions: ["Herbalism"],
    recommendedSpec: "Any Rogue spec (Lv 40+ stealth, Lv 55–60 trivializes boss solos)",
    stealthHazards: [
      "Scarlet Tracking Hounds in Library/Cathedral detect stealth — Sap or kill them first.",
      "Each SM wing counts as 1 of your 5 instance lockouts/hr; combining GY + Library + Armory maximizes value per lockout.",
    ],
    routeSummary:
      "Versatile mid-to-endgame Rogue favorite: pickpocket Scarlet humanoids for Worn Junkboxes & gems, unlock Large Iron Bound Chests (Lockpicking 175), stealth-gather Grave Moss (Graveyard) + Fadeleaf/Goldthorn/Kingsblood (Library/Armory), and optionally blitz Bloodmage Thalnos, Arcanist Doan, and Herod.",
    tacticalSteps: [
      "Zone into Graveyard: grab Grave Moss & Kingsblood spawns, check chest, and optionally one-shot Bloodmage Thalnos.",
      "Zone into Library: pickpocket Scarlet monks/gallants, gather Fadeleaf & Goldthorn in the courtyard, unlock Large Iron Bound Chest, and optionally solo Arcanist Doan.",
      "Zone into Armory/Cathedral: pickpocket Scarlet Myrmidons, Defenders, and Centurions, loot chest, and optionally solo Herod for high-vendor mail/weapons.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 4295,
        label: "Scarlet Myrmidon (Pickpocket)",
        category: "pickpocket",
        countPerRun: 16,
        notes: "Armory & Cathedral — Worn Junkbox (14.3%) + Jade/Citrine + Greater Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 4540,
        label: "Scarlet Monk (Pickpocket)",
        category: "pickpocket",
        countPerRun: 16,
        notes: "Library halls — fast closely packed targets",
      },
      {
        kind: "pickpocket",
        targetId: 4298,
        label: "Scarlet Defender (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Armory hallway patrols",
      },
      {
        kind: "pickpocket",
        targetId: 4301,
        label: "Scarlet Centurion (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Cathedral courtyard",
      },
      {
        kind: "world_object",
        targetId: 75296,
        label: "Large Iron Bound Chest (SM)",
        category: "lockpicking",
        countPerRun: 2,
        requiredLockpicking: 175,
        notes: "Requires Lockpicking 175 — potions, BoEs, recipes, cloth",
      },
      {
        kind: "world_object",
        targetId: 75299,
        label: "Large Solid Chest (SM)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked chest spawns across wings",
      },
      {
        kind: "world_object",
        targetId: 1628,
        label: "Grave Moss (SM Graveyard)",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 120,
        optional: true,
        notes: "Shadow Protection Potion staple — 12 spawn spots in SM GY",
      },
      {
        kind: "world_object",
        targetId: 2042,
        label: "Fadeleaf (Library/Armory)",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 160,
        optional: true,
        notes: "Blinding Powder / Invisibility Potion herb",
      },
      {
        kind: "world_object",
        targetId: 2046,
        label: "Goldthorn",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 170,
        optional: true,
        notes: "Courtyard spawns",
      },
      {
        kind: "world_object",
        targetId: 1624,
        label: "Kingsblood",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 125,
        optional: true,
        notes: "Graveyard & Library courtyard",
      },
      {
        kind: "kill",
        targetId: 4543,
        label: "Bloodmage Thalnos (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "SM Graveyard boss — quick solo for blue vendor/DE loot",
      },
      {
        kind: "kill",
        targetId: 6487,
        label: "Arcanist Doan (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "SM Library boss — kick Arcane Explosion",
      },
      {
        kind: "kill",
        targetId: 3975,
        label: "Herod (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "SM Armory boss — guaranteed high-vendor 2H axe/mail drops",
      },
    ],
  },
  {
    id: "lbrs-pickpocket-chests",
    dungeonName: "Lower Blackrock Spire",
    wingOrRoute: "Pickpocket Loop + Locked Mithril Chests",
    zone: "Blackrock Mountain",
    mapId: 229,
    recommendedRogueLevel: 58,
    dungeonLevelRange: "55–60",
    difficulty: "Moderate",
    estimatedMinutesPerRun: 12,
    techniques: ["pickpocket", "lockpicking", "chest_run"],
    minLockpicking: 225,
    optionalProfessions: [],
    recommendedSpec: "Subtlety 21+ (Master of Deception 5/5, Imp. Sap, Preparation, Distract)",
    stealthHazards: [
      "Smolderthorn wolves and Bloodaxe Worgs detect stealth — distract or route around packs.",
      "Avoid jumping into spider caves without Vanish ready.",
    ],
    routeSummary:
      "Pure Lv 58–60 stealth route requiring zero combat or gathering professions: pickpocket ~75 Scarshield, Smolderthorn, and Blackhand humanoids for Heavy Junkboxes (which can roll rare/epic BoEs + Major Healing Potions) while hunting 19 spawn spots for Large Mithril Bound & Large Solid Chests.",
    tacticalSteps: [
      "Enter BRS and drop down into the Lower Spire Scarshield Hall.",
      "Pickpocket Scarshield Legionnaires and Spellbinders while checking side alcoves for Large Mithril Bound Chests (Lockpicking 225).",
      "Drop down into the Smolderthorn Troll & Spirestone Ogre ledges, pickpocketing Shadow Priests and Blackhand Veterans.",
      "Sap lone guards next to chests (Large Mithril Bound Chest drops Recipe: Limited Invulnerability Potion, Superior potions, and BoEs).",
      "Hearth/logout reset and repeat up to 5 times/hour.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 9097,
        label: "Scarshield Legionnaire (Pickpocket)",
        category: "pickpocket",
        countPerRun: 30,
        notes: "Heavy Junkbox (7.9%) + Star Ruby + Superior Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 9098,
        label: "Scarshield Spellbinder (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "Upper LBRS balconies",
      },
      {
        kind: "pickpocket",
        targetId: 9240,
        label: "Smolderthorn Shadow Priest (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "Troll wing ledges",
      },
      {
        kind: "pickpocket",
        targetId: 9819,
        label: "Blackhand Veteran (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "High-level Heavy Junkbox table",
      },
      {
        kind: "world_object",
        targetId: 153469,
        label: "Large Mithril Bound Chest (LBRS)",
        category: "lockpicking",
        countPerRun: 2,
        requiredLockpicking: 225,
        notes: "19 spawn locations across LBRS — requires Lockpicking 225",
      },
      {
        kind: "world_object",
        targetId: 153464,
        label: "Large Solid Chest (LBRS)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked chest spawns along Scarshield / Ogre balconies",
      },
    ],
  },
  {
    id: "dmn-ogre-pickpocket-tomes",
    dungeonName: "Dire Maul North",
    wingOrRoute: "Gordok Ogre Pickpocket + Dusty Tomes + Locked Chests",
    zone: "Feralas",
    mapId: 429,
    recommendedRogueLevel: 58,
    dungeonLevelRange: "58–60",
    difficulty: "Moderate",
    estimatedMinutesPerRun: 11,
    techniques: ["pickpocket", "lockpicking", "chest_run"],
    minLockpicking: 225,
    optionalProfessions: [],
    recommendedSpec: "Subtlety (Master of Deception 5/5, Imp. Sap, Preparation)",
    stealthHazards: [
      "Eye of Kilrogg summoned by Gordok Warlocks sees stealth — wait for it to despawn or kill it immediately.",
      "Hyenas near Guard Mol'dar detect stealth; hug the courtyard wall.",
    ],
    routeSummary:
      "Consistent pure-stealth Lv 60 alternative to BRD: pickpocket Gordok Brutes, Mage-Lords, Reavers, and Warlocks (high raw coin tier + Heavy Junkboxes), open Large Mithril Bound Chests, and check Dusty Tome locations.",
    tacticalSteps: [
      "Zone into Dire Maul North (requires Crescent Key or Lockpicking 300 on the entrance door!).",
      "Pickpocket all Gordok Brutes and Mage-Lords around the outer courtyard ring.",
      "Check Dusty Tome spawn corners and Sap lone ogres guarding Large Mithril Bound Chests.",
      "Continue up to the Slip'kik ramp pickpocketing Gordok Reavers and Warlocks, then reset.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 11441,
        label: "Gordok Brute (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "High raw coin tier (6s89c–9s05c base) + Heavy Junkbox (7.4%)",
      },
      {
        kind: "pickpocket",
        targetId: 11444,
        label: "Gordok Mage-Lord (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "Courtyard & ramp casters",
      },
      {
        kind: "pickpocket",
        targetId: 11450,
        label: "Gordok Reaver (Pickpocket)",
        category: "pickpocket",
        countPerRun: 10,
        notes: "Upper fortress patrols",
      },
      {
        kind: "pickpocket",
        targetId: 11448,
        label: "Gordok Warlock (Pickpocket)",
        category: "pickpocket",
        countPerRun: 10,
        notes: "Watch out for Eye of Kilrogg stealth detection",
      },
      {
        kind: "world_object",
        targetId: 153469,
        label: "Large Mithril Bound Chest (DMN)",
        category: "lockpicking",
        countPerRun: 1,
        requiredLockpicking: 225,
        notes: "Requires Lockpicking 225 + Sap on patrolling ogre",
      },
      {
        kind: "world_object",
        targetId: 179548,
        label: "A Dusty Tome (DMN)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Check courtyard & Moldar corners for Foror's Compendium / class books",
      },
    ],
  },
  {
    id: "rfd-stealth-herbs-pickpocket",
    dungeonName: "Razorfen Downs",
    wingOrRoute: "Grave Moss / Arthas' Tears + Pickpocket + Chests + Solo Bosses",
    zone: "The Barrens",
    mapId: 129,
    recommendedRogueLevel: 44,
    dungeonLevelRange: "37–42",
    difficulty: "Easy",
    estimatedMinutesPerRun: 12,
    techniques: ["stealth_herbalism", "pickpocket", "lockpicking", "boss_solo"],
    minLockpicking: 175,
    optionalProfessions: ["Herbalism"],
    recommendedSpec: "Any Rogue spec (Lv 50–60 easily solos bosses; Lv 42+ can pure-stealth herbs & chests)",
    stealthHazards: [
      "Tuten'kash / Mordresh trash packs are dense; stick to outer edges if pure-stealthing without combat.",
    ],
    routeSummary:
      "Underrated Rogue gold farm combining Grave Moss (11 spawns), Arthas' Tears (12 spawns), Goldthorn (8 spawns), Worn Junkbox pickpocketing (17.3% drop rate!), Large Iron Bound Chests, and soloable bosses (Mordresh Fire Eye, Glutton, Amnennar) for Disenchanting / vendor blues.",
    tacticalSteps: [
      "Enter RFD in stealth and pickpocket Splinterbone Centurions, Warriors, and Withered Quilguards along the spiral ramp.",
      "Harvest Grave Moss, Goldthorn, and Arthas' Tears nodes around the bone piles and outer ledges.",
      "Unlock Large Iron Bound Chests (Lockpicking 175) and Large Solid Chests.",
      "Optional (Lv 55–60): solo Mordresh Fire Eye, Glutton, and Amnennar the Coldbringer for guaranteed blue drops.",
    ],
    activities: [
      {
        kind: "world_object",
        targetId: 1628,
        label: "Grave Moss (RFD)",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 120,
        optional: true,
        notes: "11 spawn spots — top Shadow Protection herb",
      },
      {
        kind: "world_object",
        targetId: 142141,
        label: "Arthas' Tears",
        category: "herbalism",
        countPerRun: 3,
        requiredHerbalism: 220,
        optional: true,
        notes: "12 spawn spots along the main spiral",
      },
      {
        kind: "world_object",
        targetId: 2046,
        label: "Goldthorn",
        category: "herbalism",
        countPerRun: 2,
        requiredHerbalism: 170,
        optional: true,
        notes: "8 spawn spots near entrance & ramp",
      },
      {
        kind: "pickpocket",
        targetId: 7346,
        label: "Splinterbone Centurion (Pickpocket)",
        category: "pickpocket",
        countPerRun: 20,
        notes: "High 17.3% Worn Junkbox rate + Greater Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 7344,
        label: "Splinterbone Warrior (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "Spiral hallway undead",
      },
      {
        kind: "pickpocket",
        targetId: 7329,
        label: "Withered Quilguard (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Entrance quillboars",
      },
      {
        kind: "world_object",
        targetId: 75297,
        label: "Large Iron Bound Chest (RFD)",
        category: "lockpicking",
        countPerRun: 1.5,
        requiredLockpicking: 175,
        notes: "Requires Lockpicking 175",
      },
      {
        kind: "world_object",
        targetId: 75300,
        label: "Large Solid Chest (RFD)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked side-alcove chest",
      },
      {
        kind: "kill",
        targetId: 7357,
        label: "Mordresh Fire Eye (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Soloable Lv 39 boss — drops blue gear for vendor/DE",
      },
      {
        kind: "kill",
        targetId: 8567,
        label: "Glutton (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Soloable Lv 40 boss",
      },
      {
        kind: "kill",
        targetId: 7358,
        label: "Amnennar the Coldbringer (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Final boss — guaranteed high-vendor blue loot",
      },
    ],
  },
  {
    id: "zf-pickpocket-graves",
    dungeonName: "Zul'Farrak",
    wingOrRoute: "Sandfury Pickpocket + Shallow Graves Stealth Looting",
    zone: "Tanaris",
    mapId: 209,
    recommendedRogueLevel: 48,
    dungeonLevelRange: "44–48",
    difficulty: "Easy",
    estimatedMinutesPerRun: 12,
    techniques: ["pickpocket", "grave_farm", "chest_run"],
    minLockpicking: 0,
    optionalProfessions: [],
    recommendedSpec: "Subtlety (Master of Deception + Preparation + Vanish for zombie reset)",
    stealthHazards: [
      "Opening Shallow Graves frequently spawns a Dead Hero zombie — Vanish or kill/kite it before opening the next cluster.",
      "Avoid pulling scarab rooms without Sprint/Vanish.",
    ],
    routeSummary:
      "Zero-profession, zero-lockpicking Rogue solo farm: Zul'Farrak holds nearly 400 pickpocketable Sandfury trolls (Sturdy Junkboxes, Star Rubies, Aquamarines, Superior Healing Potions) plus 40 Shallow Graves yielding Mageweave/Silk Cloth and greens, and Witch Doctor's Chest.",
    tacticalSteps: [
      "Enter ZF mounted/stealthed and pickpocket Sandfury Witch Doctors, Blood Drinkers, Shadowhunters, and Shadowcasters through the outer alleys.",
      "Proceed to the Graveyard area and open reachable Shallow Graves for Mageweave Cloth, Silk Cloth, scrolls, and potions (Vanish or kill spawned zombies).",
      "Check Witch Doctor's Chest near Zum'rah if safely accessible, then reset instance.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 5650,
        label: "Sandfury Witch Doctor (Pickpocket)",
        category: "pickpocket",
        countPerRun: 30,
        notes: "122 spawns — Sturdy Junkbox (8.7%) + Star Ruby + Aquamarine + Superior Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 5649,
        label: "Sandfury Blood Drinker (Pickpocket)",
        category: "pickpocket",
        countPerRun: 30,
        notes: "121 spawns across courtyard & pyramid",
      },
      {
        kind: "pickpocket",
        targetId: 7246,
        label: "Sandfury Shadowhunter (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "91 spawns — high pocket density",
      },
      {
        kind: "pickpocket",
        targetId: 5648,
        label: "Sandfury Shadowcaster (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "48 spawns near entrance & graveyard",
      },
      {
        kind: "world_object",
        targetId: 128308,
        label: "Shallow Grave (Graveyard)",
        category: "lockpicking",
        countPerRun: 18,
        notes: "No skill required — Mageweave Cloth (23.1%), Silk Cloth (9.1%), potions",
      },
      {
        kind: "world_object",
        targetId: 141596,
        label: "Witch Doctor's Chest",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked chest near Zum'rah graveyard",
      },
    ],
  },
  {
    id: "stratholme-pickpocket-chests",
    dungeonName: "Stratholme",
    wingOrRoute: "Stealth Pickpocket + Locked Mithril Chests + Supply Crates",
    zone: "Eastern Plaguelands",
    mapId: 329,
    recommendedRogueLevel: 60,
    dungeonLevelRange: "56–60",
    difficulty: "Advanced",
    estimatedMinutesPerRun: 13,
    techniques: ["pickpocket", "lockpicking", "chest_run"],
    minLockpicking: 225,
    optionalProfessions: [],
    recommendedSpec: "Subtlety 21+ (Master of Deception 5/5, Imp. Sap, Preparation, Elusiveness)",
    stealthHazards: [
      "Eye of Naxxramas scouts and patrolling Plague Ghouls can break stealth — keep Distract & Vanish ready.",
      "Supply Crates can spawn trap critters/roaches; be ready to Sprint/Vanish out.",
    ],
    routeSummary:
      "Endgame stealth route through Live & Service Gate Stratholme: pickpocket Scarlet Crimson humanoids & Skeletons for Heavy Junkboxes, open Supply Crates (83.6% Superior Healing Potion + cloth/greens!), and unlock Large Mithril Bound Chests (Lockpicking 225).",
    tacticalSteps: [
      "Enter Live or Service Gate in stealth (Service Gate requires Key to the City or Lockpicking 300).",
      "Pickpocket Crimson Conjurors and Skeletal Guardians/Berserkers along the main avenues.",
      "Loot unguarded Supply Crates along building walls (83.6% Superior Healing Potion + rare recipe/BoE rolls).",
      "Sap solitary guards next to Large Mithril Bound Chests (Lockpicking 225) and Large Solid Chests, then reset.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 10419,
        label: "Crimson Conjuror (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "Live side Scarlet humanoids — Heavy Junkbox (8.8%) + Superior Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 10390,
        label: "Skeletal Guardian (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "Service Gate / Undead side avenues",
      },
      {
        kind: "pickpocket",
        targetId: 10391,
        label: "Skeletal Berserker (Pickpocket)",
        category: "pickpocket",
        countPerRun: 14,
        notes: "Undead side patrols",
      },
      {
        kind: "world_object",
        targetId: 176224,
        label: "Supply Crate (Stratholme)",
        category: "lockpicking",
        countPerRun: 8,
        notes: "60 spawn spots — 83.6% Superior Healing Potion + BoE/recipe chance",
      },
      {
        kind: "world_object",
        targetId: 153469,
        label: "Large Mithril Bound Chest (Strat)",
        category: "lockpicking",
        countPerRun: 1.5,
        requiredLockpicking: 225,
        notes: "Requires Lockpicking 225 + Sap",
      },
      {
        kind: "world_object",
        targetId: 153464,
        label: "Large Solid Chest (Strat)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked alcove chest spawns",
      },
    ],
  },
  {
    id: "scholomance-pickpocket-dark-runes",
    dungeonName: "Scholomance",
    wingOrRoute: "Stealth Pickpocket + Dark Rune Solo Caster Kills",
    zone: "Western Plaguelands",
    mapId: 289,
    recommendedRogueLevel: 60,
    dungeonLevelRange: "58–60",
    difficulty: "Advanced",
    estimatedMinutesPerRun: 15,
    techniques: ["pickpocket", "boss_solo"],
    minLockpicking: 0,
    optionalProfessions: [],
    recommendedSpec: "Combat / Preparation hybrid with Kick, Gouge, Blind, and strong weapons",
    stealthHazards: [
      "Spectral / Dark Summoner rooms pull in tight links — Sap and pull single casters only.",
      "Requires Skeleton Key or Lockpicking 280 to open the main Scholomance door.",
    ],
    routeSummary:
      "Specialized Lv 60 Rogue farm targeting Dark Runes (always high raid demand for healers!) by pickpocketing Scholomance humanoids and solo-killing isolated Scholomance Adepts & Spectral Researchers.",
    tacticalSteps: [
      "Unlock Scholomance door (Lockpicking 280 or Skeleton Key) and stealth into the Reliquary & Summoning Hall.",
      "Pickpocket Scholomance Students, Adepts, and Risen Aberrations for Superior Healing Potions & Heavy Junkboxes.",
      "Optional (Combat-capable Lv 60): Sap-split and solo isolated Scholomance Adepts and Spectral Researchers for Dark Runes and Runecloth.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 10475,
        label: "Scholomance Student (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "Viewing Room & upper halls",
      },
      {
        kind: "pickpocket",
        targetId: 10469,
        label: "Scholomance Adept (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Main halls",
      },
      {
        kind: "pickpocket",
        targetId: 10485,
        label: "Risen Aberration (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "46 spawns across lower halls",
      },
      {
        kind: "kill",
        targetId: 10469,
        label: "Scholomance Adept (Dark Rune Solo)",
        category: "boss_kill",
        countPerRun: 6,
        optional: true,
        notes: "Soloable caster — drops Dark Rune & Runecloth",
      },
      {
        kind: "kill",
        targetId: 10499,
        label: "Spectral Researcher (Dark Rune Solo)",
        category: "boss_kill",
        countPerRun: 4,
        optional: true,
        notes: "Soloable caster — drops Dark Rune & BoEs",
      },
    ],
  },
  {
    id: "uldaman-pickpocket-chests-mining",
    dungeonName: "Uldaman",
    wingOrRoute: "Stealth Pickpocket + Mithril Chests + Mining + Bosses",
    zone: "Badlands",
    mapId: 70,
    recommendedRogueLevel: 45,
    dungeonLevelRange: "36–45",
    difficulty: "Easy",
    estimatedMinutesPerRun: 13,
    techniques: ["pickpocket", "lockpicking", "stealth_mining", "boss_solo"],
    minLockpicking: 225,
    optionalProfessions: ["Mining"],
    recommendedSpec: "Any Rogue spec (Lockpicking 225 for Large Mithril Bound Chest)",
    stealthHazards: [
      "Troggs near the back door are tightly packed; use Distract to slip past without pulling.",
    ],
    routeSummary:
      "Strong mid-game Rogue route combining Earthen & Stonevault pickpocketing (Sturdy Junkboxes + Star Rubies), Large Mithril Bound Chests (Lockpicking 225), Iron/Mithril mining nodes, and fast solo kills on Revelosh & Ironaya.",
    tacticalSteps: [
      "Enter Uldaman via the main or back entrance in stealth.",
      "Pickpocket Earthen Rocksmashers, Stonebreakers, and Stonevault Oracles/Brawlers for Sturdy Junkboxes & Star Rubies.",
      "Mine Iron and Mithril Deposits along the cavern walls (Mining 125–175) and unlock Large Mithril Bound Chests (Lockpicking 225).",
      "Optional (Lv 50–60): solo Revelosh and Ironaya for guaranteed blue drops (including valuable Lv 39 twink BoEs/blues).",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 7011,
        label: "Earthen Rocksmasher (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "Sturdy Junkbox + Star Ruby (0.85%)",
      },
      {
        kind: "pickpocket",
        targetId: 7396,
        label: "Earthen Stonebreaker (Pickpocket)",
        category: "pickpocket",
        countPerRun: 14,
        notes: "Deep Uldaman halls",
      },
      {
        kind: "pickpocket",
        targetId: 4852,
        label: "Stonevault Oracle (Pickpocket)",
        category: "pickpocket",
        countPerRun: 14,
        notes: "Entrance trogg tunnels",
      },
      {
        kind: "pickpocket",
        targetId: 4855,
        label: "Stonevault Brawler (Pickpocket)",
        category: "pickpocket",
        countPerRun: 12,
        notes: "Inner trogg chambers",
      },
      {
        kind: "world_object",
        targetId: 131978,
        label: "Large Mithril Bound Chest (Uldaman)",
        category: "lockpicking",
        countPerRun: 1.5,
        requiredLockpicking: 225,
        notes: "Requires Lockpicking 225 — potions, Mithril/Iron ore, Fadeleaf, Goldthorn, BoEs",
      },
      {
        kind: "world_object",
        targetId: 2040,
        label: "Mithril Deposit (Uldaman)",
        category: "mining",
        countPerRun: 2,
        requiredMining: 175,
        optional: true,
        notes: "Cavern walls near Ironaya",
      },
      {
        kind: "world_object",
        targetId: 1735,
        label: "Iron Deposit (Uldaman)",
        category: "mining",
        countPerRun: 2,
        requiredMining: 125,
        optional: true,
        notes: "Entrance trogg caves",
      },
      {
        kind: "kill",
        targetId: 6910,
        label: "Revelosh (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Fast solo near entrance — drops random-enchant Revelosh gear & blues",
      },
      {
        kind: "kill",
        targetId: 7228,
        label: "Ironaya (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Soloable Lv 40 boss — guaranteed blue loot + raw coin",
      },
    ],
  },
  {
    id: "sfk-chests-twink-solo",
    dungeonName: "Shadowfang Keep",
    wingOrRoute: "Locked Iron Chests + Lv 19 Twink BoE Solo Farm",
    zone: "Silverpine Forest",
    mapId: 33,
    recommendedRogueLevel: 40,
    dungeonLevelRange: "22–26",
    difficulty: "Easy",
    estimatedMinutesPerRun: 10,
    techniques: ["lockpicking", "chest_run", "boss_solo", "pickpocket"],
    minLockpicking: 125,
    optionalProfessions: [],
    recommendedSpec: "Any Lv 40–60 Rogue spec (Sprint + Blade Flurry speeds up full clears)",
    stealthHazards: [
      "Very low risk at Lv 40–60; high jackpot variance driven by ultra-rare Lv 19 Twink BoEs (Shadowfang, Assassin's Blade, Feet of the Lynx, Magefist Gloves).",
    ],
    routeSummary:
      "Famous Lv 19 Twink BoE & Chest farm: unlock up to 10 possible spawn spots for Large Iron Bound Chests (Lockpicking 125) and Large Solid Chests while clearing Baron Silverlaine, Commander Springvale, Fenrus, and Archmage Arugal for huge AH jackpot BoEs.",
    tacticalSteps: [
      "Enter SFK and unlock the courtyard door (talk to Ashcrombe/Deathstalker Adamant).",
      "Sweep the courtyard, dining hall, stables, and battlements for Large Iron Bound Chests (Lockpicking 125) and Large Solid Chests.",
      "Pickpocket Tormented Officers along the tower staircase.",
      "Optional (Lv 40–60): kill Baron Silverlaine, Commander Springvale, Fenrus, and Archmage Arugal + trash packs for Lv 19 Twink BoEs (Shadowfang, Assassin's Blade, Feet of the Lynx).",
    ],
    activities: [
      {
        kind: "world_object",
        targetId: 75295,
        label: "Large Iron Bound Chest (SFK)",
        category: "lockpicking",
        countPerRun: 2,
        requiredLockpicking: 125,
        notes: "10 spawn locations — requires Lockpicking 125 (BoEs, herbs, potions, recipes)",
      },
      {
        kind: "world_object",
        targetId: 75298,
        label: "Large Solid Chest (SFK)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "6 spawn locations across keep rooms",
      },
      {
        kind: "pickpocket",
        targetId: 3873,
        label: "Tormented Officer (Pickpocket)",
        category: "pickpocket",
        countPerRun: 6,
        notes: "Tower stairs humanoids",
      },
      {
        kind: "kill",
        targetId: 3887,
        label: "Baron Silverlaine (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Courtyard keep boss — quick blue drop + twink BoE chance",
      },
      {
        kind: "kill",
        targetId: 4278,
        label: "Commander Springvale (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Dining hall boss — drops Commander's Crest / twink BoEs",
      },
      {
        kind: "kill",
        targetId: 4274,
        label: "Fenrus the Devourer (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Upper tower boss",
      },
      {
        kind: "kill",
        targetId: 4275,
        label: "Archmage Arugal (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Final boss — drops Robes/Belt of Arugal + high-value zone BoEs",
      },
    ],
  },
  {
    id: "bfd-clams-chests-pickpocket",
    dungeonName: "Blackfathom Deeps",
    wingOrRoute: "Stealth Giant Clams + Locked Chests + Naga Pickpocket",
    zone: "Ashenvale",
    mapId: 48,
    recommendedRogueLevel: 35,
    dungeonLevelRange: "22–28",
    difficulty: "Easy",
    estimatedMinutesPerRun: 11,
    techniques: ["chest_run", "lockpicking", "pickpocket", "stealth_herbalism", "stealth_mining", "boss_solo"],
    minLockpicking: 125,
    optionalProfessions: ["Herbalism", "Mining"],
    recommendedSpec: "Any Rogue spec (underwater breathing elixir optional for Moonshrine pool)",
    stealthHazards: [
      "Watch breath bar while looting underwater Giant Clams and Stranglekelp in the Moonshrine pool.",
    ],
    routeSummary:
      "Hidden-gem Rogue farm: Blackfathom Deeps has 32 Giant Clam spawns (Iridescent Pearl, Small Lustrous Pearl, Tangy Clam Meat, and rare boots!), Large Iron Bound Chests (Lockpicking 125), Naga pickpocketing (Battered Junkboxes + Iridescent Pearls!), plus Stranglekelp and Silver Veins.",
    tacticalSteps: [
      "Enter BFD in stealth and pickpocket Blackfathom Sea Witches and Myrmidons (20.8% Battered Junkbox + Iridescent Pearl chance!).",
      "Dive into the Moonshrine pools to loot ~12 reachable Giant Clams (Iridescent Pearl / Small Lustrous Pearl / Tangy Clam Meat) and Stranglekelp.",
      "Unlock Large Iron Bound Chests (Lockpicking 125) and Large Solid Chests; mine Silver Veins if Mining 75+.",
      "Optional (Lv 40–60): solo Lady Sarevess and Twilight Lord Kelris for blue vendor/DE drops.",
    ],
    activities: [
      {
        kind: "world_object",
        targetId: 19018,
        label: "Giant Clam (BFD Pools)",
        category: "lockpicking",
        countPerRun: 12,
        notes: "32 spawns inside BFD — Iridescent Pearl (4%), Small Lustrous Pearl (5%), Tangy Clam Meat (100%)",
      },
      {
        kind: "pickpocket",
        targetId: 4805,
        label: "Blackfathom Sea Witch (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "20.8% Battered Junkbox + Iridescent Pearl (0.7%)",
      },
      {
        kind: "pickpocket",
        targetId: 4807,
        label: "Blackfathom Myrmidon (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "Naga warriors around Moonshrine",
      },
      {
        kind: "world_object",
        targetId: 75295,
        label: "Large Iron Bound Chest (BFD)",
        category: "lockpicking",
        countPerRun: 1.5,
        requiredLockpicking: 125,
        notes: "Requires Lockpicking 125",
      },
      {
        kind: "world_object",
        targetId: 75298,
        label: "Large Solid Chest (BFD)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked chest spawns",
      },
      {
        kind: "world_object",
        targetId: 2045,
        label: "Stranglekelp (BFD)",
        category: "herbalism",
        countPerRun: 4,
        requiredHerbalism: 85,
        optional: true,
        notes: "14 underwater spawns — Free Action Potion ingredient",
      },
      {
        kind: "world_object",
        targetId: 1733,
        label: "Silver Vein (BFD)",
        category: "mining",
        countPerRun: 1,
        requiredMining: 75,
        optional: true,
        notes: "3 rare vein spawns in BFD tunnels",
      },
      {
        kind: "kill",
        targetId: 4831,
        label: "Lady Sarevess (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Soloable Lv 25 boss",
      },
      {
        kind: "kill",
        targetId: 4832,
        label: "Twilight Lord Kelris (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Soloable Lv 27 boss — interrupt Mind Blast",
      },
    ],
  },
  {
    id: "stockade-pickpocket-chests-clear",
    dungeonName: "The Stockade",
    wingOrRoute: "Speed Pickpocket + Locked Iron Chests + Wool Solo Clear",
    zone: "Stormwind City",
    mapId: 34,
    recommendedRogueLevel: 32,
    dungeonLevelRange: "23–29",
    difficulty: "Easy",
    estimatedMinutesPerRun: 8,
    techniques: ["pickpocket", "lockpicking", "chest_run", "boss_solo"],
    minLockpicking: 125,
    optionalProfessions: [],
    recommendedSpec: "Any Rogue spec (fastest 8-min Alliance reset loop right inside Stormwind)",
    stealthHazards: [
      "Zero stealth detectors — safest dungeon in Classic for practicing Pickpocket + Lockpicking macros.",
      "Alliance-friendly location inside Stormwind City; hits 5 runs/hour lockout in ~40 minutes.",
    ],
    routeSummary:
      "Fastest low-level Rogue solo loop in the game: 226 tightly-packed Defias humanoids right inside Stormwind (21% Battered Junkbox drop rate!), Large Iron Bound Chests (Lockpicking 125), plus instant solo boss kills & Wool Cloth clear.",
    tacticalSteps: [
      "Enter The Stockade in Stormwind and sweep all three wings in stealth, pickpocketing ~85 Defias inmates/prisoners/captives.",
      "Unlock Large Iron Bound Chests (Lockpicking 125) and Large Solid Chests inside side cells.",
      "Optional (Lv 40–60): cleave through bosses (Dextren Ward, Kam Deepfury, Bazil Thredd, Hamhock) for extra Wool Cloth, BoEs, and vendor loot.",
      "Step outside to vendor right in Stormwind and reset!",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 1708,
        label: "Defias Inmate (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "21.1% Battered Junkbox + Healing Potion + Moss Agate",
      },
      {
        kind: "pickpocket",
        targetId: 1706,
        label: "Defias Prisoner (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "High density cells",
      },
      {
        kind: "pickpocket",
        targetId: 1707,
        label: "Defias Captive (Pickpocket)",
        category: "pickpocket",
        countPerRun: 20,
        notes: "Central wing humanoids",
      },
      {
        kind: "pickpocket",
        targetId: 1715,
        label: "Defias Insurgent (Pickpocket)",
        category: "pickpocket",
        countPerRun: 15,
        notes: "Back wing cells",
      },
      {
        kind: "world_object",
        targetId: 75295,
        label: "Large Iron Bound Chest (Stockade)",
        category: "lockpicking",
        countPerRun: 1.5,
        requiredLockpicking: 125,
        notes: "Requires Lockpicking 125",
      },
      {
        kind: "world_object",
        targetId: 75298,
        label: "Large Solid Chest (Stockade)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked cell chests",
      },
      {
        kind: "kill",
        targetId: 1663,
        label: "Dextren Ward (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Fast solo boss",
      },
      {
        kind: "kill",
        targetId: 1666,
        label: "Kam Deepfury (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Fast solo boss",
      },
      {
        kind: "kill",
        targetId: 1716,
        label: "Bazil Thredd (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Fast solo boss",
      },
      {
        kind: "kill",
        targetId: 1717,
        label: "Hamhock (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Fast solo boss",
      },
    ],
  },
  {
    id: "gnomeregan-pickpocket-chests",
    dungeonName: "Gnomeregan",
    wingOrRoute: "Stealth Pickpocket + Locked Iron Chests + Solo Bosses",
    zone: "Dun Morogh",
    mapId: 90,
    recommendedRogueLevel: 38,
    dungeonLevelRange: "25–34",
    difficulty: "Easy",
    estimatedMinutesPerRun: 12,
    techniques: ["pickpocket", "lockpicking", "chest_run", "boss_solo"],
    minLockpicking: 125,
    optionalProfessions: [],
    recommendedSpec: "Any Rogue spec (Workshop Key speeds up back-door skips)",
    stealthHazards: [
      "Alarm-a-bots call extra packs if pulled — bypass them in stealth.",
    ],
    routeSummary:
      "Dense 428-spawn pickpocket dungeon (Dark Iron Agents, Leprous Assistants, Caverndeep troggs) yielding Worn & Battered Junkboxes, Large Iron Bound Chests (Lockpicking 125), plus optional Crowd Pummeler 9-60 & Mekgineer Thermaplugg solos.",
    tacticalSteps: [
      "Enter via main or back door in stealth.",
      "Pickpocket Leprous Assistants, Irradiated Pillagers, Caverndeep Burrowers, and Dark Iron Agents (Worn Junkbox 12%).",
      "Unlock Large Iron Bound Chests (Lockpicking 125) and Large Solid Chests along the Tinkers' Court and Dormitory.",
      "Optional (Lv 45–60): solo Crowd Pummeler 9-60 and Mekgineer Thermaplugg for blue vendor/DE drops.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 6212,
        label: "Dark Iron Agent (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "Worn Junkbox (12%) + Greater Healing Potion",
      },
      {
        kind: "pickpocket",
        targetId: 7603,
        label: "Leprous Assistant (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "92 spawns across Dormitory & Engineering Labs",
      },
      {
        kind: "pickpocket",
        targetId: 6329,
        label: "Irradiated Pillager (Pickpocket)",
        category: "pickpocket",
        countPerRun: 20,
        notes: "73 spawns in Launch Bay",
      },
      {
        kind: "pickpocket",
        targetId: 6206,
        label: "Caverndeep Burrower (Pickpocket)",
        category: "pickpocket",
        countPerRun: 18,
        notes: "72 spawns in Hall of Gears",
      },
      {
        kind: "world_object",
        targetId: 74447,
        label: "Large Iron Bound Chest (Gnomer)",
        category: "lockpicking",
        countPerRun: 1.5,
        requiredLockpicking: 125,
        notes: "Requires Lockpicking 125",
      },
      {
        kind: "world_object",
        targetId: 74448,
        label: "Large Solid Chest (Gnomer)",
        category: "lockpicking",
        countPerRun: 1,
        notes: "Unlocked chest spawns",
      },
      {
        kind: "kill",
        targetId: 6229,
        label: "Crowd Pummeler 9-60 (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Fast back-door solo boss — guaranteed blue drop",
      },
      {
        kind: "kill",
        targetId: 7800,
        label: "Mekgineer Thermaplugg (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
        notes: "Final boss — blue drop + raw coin",
      },
    ],
  },
  {
    id: "deadmines-pickpocket-chests-clear",
    dungeonName: "The Deadmines",
    wingOrRoute: "Defias Pickpocket + Battered Chests + VanCleef Solo",
    zone: "Westfall",
    mapId: 36,
    recommendedRogueLevel: 28,
    dungeonLevelRange: "17–21",
    difficulty: "Easy",
    estimatedMinutesPerRun: 11,
    techniques: ["pickpocket", "chest_run", "boss_solo"],
    minLockpicking: 0,
    optionalProfessions: [],
    recommendedSpec: "Any Rogue spec (ideal entry-level Rogue solo run Lv 28+)",
    stealthHazards: [
      "Zero stealth detectors; ideal for lower-level Rogues farming Battered Junkboxes, Linen/Wool, and Lv 19 Twink BoEs (Cruel Barb / Defias gear).",
    ],
    routeSummary:
      "Entry-level Rogue solo dungeon: pickpocket ~70 Defias Miners, Pirates, and Squallshapers for Battered Junkboxes, open Large Battered Chests & Boxes of Assorted Parts, and blitz Rhahk'Zor, Gilnid, Mr. Smite, Captain Greenskin, and Edwin VanCleef.",
    tacticalSteps: [
      "Stealth through the mining tunnels pickpocketing Defias Miners and Strip Miners.",
      "Loot Large Battered Chests and Boxes of Assorted Parts along the Goblin Foundry and Ironclad Cove.",
      "Pickpocket Defias Pirates and Squallshapers on the ship.",
      "Optional (Lv 30–60): solo Rhahk'Zor, Gilnid, Mr. Smite, Captain Greenskin, and Edwin VanCleef for Cruel Barb / Smite's Mighty Hammer / vendor blues.",
    ],
    activities: [
      {
        kind: "pickpocket",
        targetId: 598,
        label: "Defias Miner (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "48 spawns — entry tunnels",
      },
      {
        kind: "pickpocket",
        targetId: 657,
        label: "Defias Pirate (Pickpocket)",
        category: "pickpocket",
        countPerRun: 25,
        notes: "40 spawns on the ship & docks",
      },
      {
        kind: "pickpocket",
        targetId: 1732,
        label: "Defias Squallshaper (Pickpocket)",
        category: "pickpocket",
        countPerRun: 20,
        notes: "40 spawns on ship decks",
      },
      {
        kind: "world_object",
        targetId: 75293,
        label: "Large Battered Chest (Deadmines)",
        category: "lockpicking",
        countPerRun: 2,
        notes: "7 spawn spots — no Lockpicking required",
      },
      {
        kind: "kill",
        targetId: 644,
        label: "Rhahk'Zor (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
      },
      {
        kind: "kill",
        targetId: 1763,
        label: "Gilnid (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
      },
      {
        kind: "kill",
        targetId: 646,
        label: "Mr. Smite (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
      },
      {
        kind: "kill",
        targetId: 647,
        label: "Captain Greenskin (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
      },
      {
        kind: "kill",
        targetId: 639,
        label: "Edwin VanCleef (Solo Boss)",
        category: "boss_kill",
        countPerRun: 1,
        optional: true,
      },
    ],
  },
];

/**
 * Pure Rogue Solo Dungeon Run profitability calculator.
 *
 * Combines live evaluated per-action EV (pickpocket tables + unpacked Junkboxes,
 * locked/unlocked dungeon chests & coffers, stealth herbs/veins, and optional solo boss kills)
 * with the Rogue's Lockpicking/Herbalism/Mining skill levels and the Classic 5 instances/hour cap.
 */
export function calculateRogueDungeonRunProfitability(
  route: RogueDungeonRouteSpec,
  sourcesByKey: ReadonlyMap<string, EvaluatedActivitySource>,
  profile: RogueProfileParams
): Omit<EvaluatedRogueDungeonRun, "rank"> {
  const activities: EvaluatedDungeonActivity[] = [];
  const breakdown = {
    pickpocketAdjCopper: 0,
    lockpickingAdjCopper: 0,
    herbalismAdjCopper: 0,
    miningAdjCopper: 0,
    bossKillAdjCopper: 0,
    pickpocketGrossCopper: 0,
    lockpickingGrossCopper: 0,
    herbalismGrossCopper: 0,
    miningGrossCopper: 0,
    bossKillGrossCopper: 0,
  };

  let rawCoinPerRunCopper = 0;
  let activeActivityCount = 0;

  // Aggregate expected drops across all active activities in this dungeon run
  const dropAgg = new Map<
    number,
    {
      itemId: number;
      itemName: string;
      quality: number;
      expectedQtyPerRun: number;
      unitGrossCopper: number;
      channel: string;
      expectedAdjCopperPerRun: number;
      expectedGrossCopperPerRun: number;
      sources: Set<string>;
    }
  >();

  for (const act of route.activities) {
    let skippedReason: string | null = null;
    if (
      act.requiredLockpicking !== undefined &&
      profile.lockpickingSkill < act.requiredLockpicking
    ) {
      skippedReason = `Requires Lockpicking ${act.requiredLockpicking}`;
    } else if (
      act.requiredHerbalism !== undefined &&
      profile.herbalismSkill < act.requiredHerbalism
    ) {
      skippedReason = `Requires Herbalism ${act.requiredHerbalism}`;
    } else if (
      act.requiredMining !== undefined &&
      profile.miningSkill < act.requiredMining
    ) {
      skippedReason = `Requires Mining ${act.requiredMining}`;
    } else if (act.kind === "kill" && !profile.includeBossKills) {
      skippedReason = "Solo combat kills disabled";
    }

    const key = `${act.kind}:${act.targetId}`;
    const src = sourcesByKey.get(key);
    const active = skippedReason === null;
    const perActionAdj = src ? src.expectedAdjCopperPerAction : 0;
    const perActionGross = src ? src.expectedGrossCopperPerAction : 0;
    const totalRunAdj = active ? Math.round(perActionAdj * act.countPerRun) : 0;
    const totalRunGross = active
      ? Math.round(perActionGross * act.countPerRun)
      : 0;
    const rawCoinRun = active
      ? Math.round(
          ((src?.rawCoinPerActionCopper ?? 0) +
            (src?.containerCoinPerActionCopper ?? 0)) *
            act.countPerRun
        )
      : 0;

    if (active) {
      activeActivityCount += 1;
      rawCoinPerRunCopper += rawCoinRun;

      switch (act.category) {
        case "pickpocket":
          breakdown.pickpocketAdjCopper += totalRunAdj;
          breakdown.pickpocketGrossCopper += totalRunGross;
          break;
        case "lockpicking":
          breakdown.lockpickingAdjCopper += totalRunAdj;
          breakdown.lockpickingGrossCopper += totalRunGross;
          break;
        case "herbalism":
          breakdown.herbalismAdjCopper += totalRunAdj;
          breakdown.herbalismGrossCopper += totalRunGross;
          break;
        case "mining":
          breakdown.miningAdjCopper += totalRunAdj;
          breakdown.miningGrossCopper += totalRunGross;
          break;
        case "boss_kill":
          breakdown.bossKillAdjCopper += totalRunAdj;
          breakdown.bossKillGrossCopper += totalRunGross;
          break;
      }

      if (src) {
        for (const d of src.drops) {
          if (d.expectedGrossCopperPerAction <= 0) continue;
          const addQty = d.dropRate * d.avgQty * act.countPerRun;
          const addAdj = d.expectedAdjCopperPerAction * act.countPerRun;
          const addGross = d.expectedGrossCopperPerAction * act.countPerRun;
          const existing = dropAgg.get(d.itemId);
          if (!existing) {
            dropAgg.set(d.itemId, {
              itemId: d.itemId,
              itemName: d.itemName,
              quality: d.quality,
              expectedQtyPerRun: addQty,
              unitGrossCopper: d.unitGrossCopper,
              channel: d.channel,
              expectedAdjCopperPerRun: addAdj,
              expectedGrossCopperPerRun: addGross,
              sources: new Set([act.label]),
            });
          } else {
            existing.expectedQtyPerRun += addQty;
            existing.expectedAdjCopperPerRun += addAdj;
            existing.expectedGrossCopperPerRun += addGross;
            if (d.unitGrossCopper > existing.unitGrossCopper) {
              existing.unitGrossCopper = d.unitGrossCopper;
            }
            existing.sources.add(act.label);
          }
        }
      }
    }

    activities.push({
      kind: act.kind,
      targetId: act.targetId,
      label: act.label,
      category: act.category,
      countPerRun: act.countPerRun,
      active,
      skippedReason,
      perActionAdjCopper: Math.round(perActionAdj),
      perActionGrossCopper: Math.round(perActionGross),
      totalRunAdjCopper: totalRunAdj,
      totalRunGrossCopper: totalRunGross,
      rawCoinRunCopper: rawCoinRun,
      hasData: Boolean(src?.hasData),
      requiredLockpicking: act.requiredLockpicking,
      requiredHerbalism: act.requiredHerbalism,
      requiredMining: act.requiredMining,
      notes: act.notes,
    });
  }

  const goldPerRunAdjustedCopper =
    breakdown.pickpocketAdjCopper +
    breakdown.lockpickingAdjCopper +
    breakdown.herbalismAdjCopper +
    breakdown.miningAdjCopper +
    breakdown.bossKillAdjCopper;

  const goldPerRunGrossCopper =
    breakdown.pickpocketGrossCopper +
    breakdown.lockpickingGrossCopper +
    breakdown.herbalismGrossCopper +
    breakdown.miningGrossCopper +
    breakdown.bossKillGrossCopper;

  const runsPerHourRaw = Number(
    (60 / Math.max(1, route.estimatedMinutesPerRun)).toFixed(2)
  );
  const isLockoutCapped =
    profile.enforceLockout &&
    runsPerHourRaw > CLASSIC_INSTANCE_LOCKOUT_PER_HOUR;
  const effectiveRunsPerHour = isLockoutCapped
    ? CLASSIC_INSTANCE_LOCKOUT_PER_HOUR
    : runsPerHourRaw;

  const goldPerHourAdjustedCopper = Math.round(
    goldPerRunAdjustedCopper * effectiveRunsPerHour -
      Math.max(0, profile.hourlyExpensesCopper)
  );
  const goldPerHourGrossCopper = Math.round(
    goldPerRunGrossCopper * effectiveRunsPerHour -
      Math.max(0, profile.hourlyExpensesCopper)
  );

  const topDropsPerRun: DungeonTopDrop[] = Array.from(dropAgg.values())
    .map((d) => ({
      itemId: d.itemId,
      itemName: d.itemName,
      quality: d.quality,
      expectedQtyPerRun: Number(d.expectedQtyPerRun.toFixed(3)),
      unitGrossCopper: Math.round(d.unitGrossCopper),
      channel: d.channel,
      expectedAdjCopperPerRun: Math.round(d.expectedAdjCopperPerRun),
      expectedGrossCopperPerRun: Math.round(d.expectedGrossCopperPerRun),
      sources: Array.from(d.sources),
    }))
    .sort(
      (a, b) =>
        b.expectedAdjCopperPerRun - a.expectedAdjCopperPerRun ||
        b.expectedGrossCopperPerRun - a.expectedGrossCopperPerRun
    )
    .slice(0, 12);

  return {
    route,
    runsPerHourRaw,
    effectiveRunsPerHour,
    isLockoutCapped,
    goldPerRunAdjustedCopper,
    goldPerRunGrossCopper,
    goldPerHourAdjustedCopper,
    goldPerHourGrossCopper,
    breakdownByCategory: breakdown,
    rawCoinPerRunCopper,
    activeActivityCount,
    totalActivityCount: route.activities.length,
    confidenceTier: "ESTIMATED",
    activities,
    topDropsPerRun,
  };
}
