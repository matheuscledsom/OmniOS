import type { Rank, StartingClass } from '../types/omni';

export const EVIDENCE_XP_REWARD = 20;

export function xpRequiredForLevel(level: number): number {
  return 100 + (Math.max(1, level) - 1) * 50;
}

export function computeRank(level: number): Rank {
  if (level >= 50) return 'S';
  if (level >= 40) return 'A';
  if (level >= 30) return 'B';
  if (level >= 20) return 'C';
  if (level >= 10) return 'D';
  return 'E';
}

export interface LevelProgress {
  level: number;
  rank: Rank;
  currentLevelXp: number;
  requiredXp: number;
  percent: number;
}

export function computeLevelProgress(totalXp: number): LevelProgress {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  let required = xpRequiredForLevel(level);

  while (remaining >= required) {
    remaining -= required;
    level += 1;
    required = xpRequiredForLevel(level);
  }

  return {
    level,
    rank: computeRank(level),
    currentLevelXp: remaining,
    requiredXp: required,
    percent: Math.min(100, Math.max(0, (remaining / required) * 100)),
  };
}

export function getInitialAttributes(startingClass: StartingClass) {
  return {
    int: startingClass === 'estudioso' ? 12 : 10,
    agi: startingClass === 'praticante' ? 12 : 10,
    vit: startingClass === 'resiliente' ? 12 : 10,
    per: 10,
    dis: 10,
    ret: 10,
  };
}
