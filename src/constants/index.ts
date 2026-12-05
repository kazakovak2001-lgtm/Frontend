import type { GameGenre, Difficulty } from "@/types";

export const APP_NAME = "Roblox AI Studio";

export const GAME_TYPES = [
  "Mining Simulator",
  "Tycoon",
  "Obby / Parkour",
  "Pet Simulator",
  "Tower Defense",
  "Battle Royale",
  "Roleplay",
  "Racing",
  "Survival",
  "Custom",
] as const;

export const GENRES: GameGenre[] = [
  "Simulator",
  "Tycoon",
  "Obby",
  "RPG",
  "FPS",
  "Adventure",
  "Roleplay",
  "Racing",
  "Horror",
  "Other",
];

export const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard", "Expert"];

export const PLAYER_COUNTS = [
  "1 (Single)",
  "2-6",
  "7-15",
  "16-30",
  "30+",
] as const;

export const TARGET_AUDIENCES = [
  "Kids (under 13)",
  "Teens (13-17)",
  "Adults (18+)",
  "Everyone",
] as const;

