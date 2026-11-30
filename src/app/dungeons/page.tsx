import type { Metadata } from "next";
import { RogueDungeonsClient } from "@/components/RogueDungeonsClient";

export const metadata: Metadata = {
  title: "Rogue Solo Dungeon Runs | WoW Forever Farm Optimizer",
  description:
    "Complete Rogue solo dungeon gold-per-run and gold-per-hour analyzer using live WoW Forever AH prices, Pick Pocket tables, Lockpicking chests, stealth herbs/veins, and solo bosses.",
};

export default function RogueDungeonsPage() {
  return <RogueDungeonsClient />;
}
