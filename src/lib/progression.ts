import type {
  AttributeKey,
  HunterAttributes,
  HunterClass,
  Rank,
  Subject,
} from '../types/omni';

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

export function computeTotalSubjectXp(subjects: Pick<Subject, 'subject_xp'>[]): number {
  return subjects.reduce(
    (sum, item) => sum + Math.max(0, Number(item.subject_xp) || 0),
    0
  );
}

export function getClassAttributeKey(hunterClass: HunterClass): AttributeKey {
  if (hunterClass === 'Estudioso') return 'INT';
  if (hunterClass === 'Praticante') return 'AGI';
  return 'VIT';
}

export function getInitialAttributes(hunterClass: HunterClass): HunterAttributes {
  return {
    INT: hunterClass === 'Estudioso' ? 12 : 10,
    AGI: hunterClass === 'Praticante' ? 12 : 10,
    VIT: hunterClass === 'Resiliente' ? 12 : 10,
    PER: 10,
    DIS: 10,
    RET: 10,
  };
}

export function normalizeAttributes(
  raw: Partial<HunterAttributes> | null | undefined
): HunterAttributes {
  return {
    INT: typeof raw?.INT === 'number' ? raw.INT : 10,
    AGI: typeof raw?.AGI === 'number' ? raw.AGI : 10,
    VIT: typeof raw?.VIT === 'number' ? raw.VIT : 10,
    PER: typeof raw?.PER === 'number' ? raw.PER : 10,
    DIS: typeof raw?.DIS === 'number' ? raw.DIS : 10,
    RET: typeof raw?.RET === 'number' ? raw.RET : 10,
  };
}

export function getEvidenceAttributeBoost(
  hunterClass: HunterClass
): Partial<HunterAttributes> {
  const key = getClassAttributeKey(hunterClass);
  return { [key]: 1 };
}
