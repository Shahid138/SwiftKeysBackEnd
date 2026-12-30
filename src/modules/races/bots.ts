import { randomUUID } from "node:crypto";
import type { AuthUser } from "../../types/global.js";

/** Average speed in wpm. Same names as BOT_LEVELS in the frontend. */
export const BOT_SPEEDS = { easy: 30, medium: 50, hard: 80 } as const;

export type BotLevel = keyof typeof BOT_SPEEDS;

export const BOT_LEVELS = Object.keys(BOT_SPEEDS) as BotLevel[];

export const isBotLevel = (value: unknown): value is BotLevel =>
  BOT_LEVELS.includes(value as BotLevel);

/** How often bots move. */
export const BOT_STEP_MS = 250;

/** At least one more than fits in a room. */
const NAMES = [
  "Pixel",
  "Turbo",
  "Comet",
  "Biscuit",
  "Widget",
  "Noodle",
  "Gizmo",
  "Pickle",
  "Rocket",
  "Waffle",
];

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** A player run by the server. The name says so, wherever it is shown. */
export function makeBotUser(taken: string[]): AuthUser {
  const free = NAMES.map((name) => `${name} (bot)`).filter((name) => !taken.includes(name));
  return {
    id: `bot:${randomUUID()}`,
    name: free[Math.floor(between(0, free.length))],
    isGuest: true,
  };
}

/** The bot's speed for one race: near its level, but never quite the same. */
export const botRaceSpeed = (level: BotLevel): number => BOT_SPEEDS[level] * between(0.88, 1.12);

/** Characters typed in one step. People speed up and slow down, so bots do too. */
export const botStepChars = (wpm: number): number =>
  ((wpm * 5) / 60_000) * BOT_STEP_MS * between(0.5, 1.5);
