import {
  createEmptyCard,
  fsrs,
  Rating,
  type Card,
  type Grade,
  type State,
} from 'ts-fsrs';
import type { Flashcard, FlashcardState } from '../types/omni';

export const DAILY_NEW_LIMIT = 20;
export const DAILY_REVIEW_LIMIT = 100;
export const XP_PER_FLASHCARD = 2;
export const MAX_SESSION_XP = 40;

const scheduler = fsrs();

export interface NewFlashcardInput {
  userId: string;
  subjectId: string;
  front: string;
  back: string;
  now?: Date;
}

export function buildNewFlashcardPayload({
  userId,
  subjectId,
  front,
  back,
  now = new Date(),
}: NewFlashcardInput) {
  const empty = createEmptyCard(now);

  return {
    user_id: userId,
    subject_id: subjectId,
    front: front.trim(),
    back: back.trim(),
    source_origin: 'manual',
    due_date: empty.due.toISOString(),
    stability: empty.stability,
    difficulty: empty.difficulty,
    reps: Math.round(empty.reps),
    state: empty.state as FlashcardState,
    lapses: Math.round(empty.lapses),
    last_review: null as string | null,
    elapsed_days: Math.round(empty.elapsed_days),
    scheduled_days: Math.round(empty.scheduled_days),
    learning_steps: Math.round(empty.learning_steps),
  };
}

export function flashcardToFsrsCard(flashcard: Flashcard): Card {
  const due = flashcard.due_date ? new Date(flashcard.due_date) : new Date();
  const lastReview = flashcard.last_review
    ? new Date(flashcard.last_review)
    : undefined;

  return {
    due: Number.isNaN(due.getTime()) ? new Date() : due,
    stability: Number(flashcard.stability) || 0,
    difficulty: Number(flashcard.difficulty) || 0,
    elapsed_days: Number(flashcard.elapsed_days) || 0,
    scheduled_days: Number(flashcard.scheduled_days) || 0,
    learning_steps: Number(flashcard.learning_steps) || 0,
    reps: Number(flashcard.reps) || 0,
    lapses: Number(flashcard.lapses) || 0,
    state: (Number(flashcard.state) || 0) as State,
    last_review:
      lastReview && !Number.isNaN(lastReview.getTime()) ? lastReview : undefined,
  };
}

export function fsrsCardToDbUpdate(card: Card) {
  return {
    due_date: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    reps: Math.round(card.reps),
    state: card.state as FlashcardState,
    lapses: Math.round(card.lapses),
    last_review: card.last_review ? card.last_review.toISOString() : null,
    elapsed_days: Math.round(card.elapsed_days),
    scheduled_days: Math.round(card.scheduled_days),
    learning_steps: Math.round(card.learning_steps),
  };
}

export function formatIntervalLabel(due: Date, now: Date): string {
  const diffMs = Math.max(0, due.getTime() - now.getTime());
  const diffMinutes = Math.max(1, Math.round(diffMs / 60_000));

  if (diffMinutes < 60) {
    return `${diffMinutes} min`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} h`;
  }

  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays < 30) {
    return `${Math.max(1, diffDays)} d`;
  }

  if (diffDays < 365) {
    const months = Math.max(1, Math.round(diffDays / 30));
    return `${months} mes`;
  }

  const years = Math.max(1, Math.round(diffDays / 365));
  return `${years} a`;
}

export interface RatingPreviewOption {
  grade: Grade;
  keyHint: '1' | '2' | '3' | '4';
  label: string;
  tone: 'red' | 'neutral' | 'blue' | 'green';
  nextCard: Card;
  intervalLabel: string;
}

export function previewFlashcardRatings(
  flashcard: Flashcard,
  now: Date = new Date()
): RatingPreviewOption[] {
  const fsrsCard = flashcardToFsrsCard(flashcard);
  const preview = scheduler.repeat(fsrsCard, now);

  const items: Array<{
    grade: Grade;
    keyHint: '1' | '2' | '3' | '4';
    label: string;
    tone: 'red' | 'neutral' | 'blue' | 'green';
  }> = [
    { grade: Rating.Again, keyHint: '1', label: 'Errei', tone: 'red' },
    { grade: Rating.Hard, keyHint: '2', label: 'Difícil', tone: 'neutral' },
    { grade: Rating.Good, keyHint: '3', label: 'Bom', tone: 'blue' },
    { grade: Rating.Easy, keyHint: '4', label: 'Fácil', tone: 'green' },
  ];

  return items.map((item) => {
    const nextCard = preview[item.grade].card;
    return {
      ...item,
      nextCard,
      intervalLabel: formatIntervalLabel(nextCard.due, now),
    };
  });
}

function getLocalDateKey(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDailyStorageKey(userId: string, now: Date): string {
  return `omni_fsrs_daily_${userId}_${getLocalDateKey(now)}`;
}

interface DailyCounts {
  newCount: number;
  reviewCount: number;
}

export function readDailyCounts(
  userId: string,
  now: Date = new Date()
): DailyCounts {
  try {
    const raw = window.localStorage.getItem(getDailyStorageKey(userId, now));
    if (!raw) return { newCount: 0, reviewCount: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyCounts>;
    return {
      newCount: Math.max(0, Number(parsed.newCount) || 0),
      reviewCount: Math.max(0, Number(parsed.reviewCount) || 0),
    };
  } catch {
    return { newCount: 0, reviewCount: 0 };
  }
}

export function recordDailyReview(
  userId: string,
  wasNew: boolean,
  now: Date = new Date()
): void {
  try {
    const current = readDailyCounts(userId, now);
    const next: DailyCounts = {
      newCount: current.newCount + (wasNew ? 1 : 0),
      reviewCount: current.reviewCount + (wasNew ? 0 : 1),
    };
    window.localStorage.setItem(
      getDailyStorageKey(userId, now),
      JSON.stringify(next)
    );
  } catch {
    // Ignora caso localStorage esteja indisponivel
  }
}

export interface DueQueueSummary {
  queue: Flashcard[];
  dueBySubject: Record<string, number>;
  remainingNew: number;
  remainingReview: number;
}

export function buildDueQueue(
  cards: Flashcard[],
  userId: string,
  now: Date = new Date()
): DueQueueSummary {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTodayMs = startOfToday.getTime();
  const nowMs = now.getTime();

  let dbNewToday = 0;
  let dbReviewToday = 0;

  for (const card of cards) {
    if (!card.last_review) continue;
    const reviewMs = new Date(card.last_review).getTime();
    if (!Number.isNaN(reviewMs) && reviewMs >= startOfTodayMs) {
      if (card.reps <= 1) dbNewToday += 1;
      else dbReviewToday += 1;
    }
  }

  const stored = readDailyCounts(userId, now);
  const newDoneToday = Math.max(dbNewToday, stored.newCount);
  const reviewDoneToday = Math.max(dbReviewToday, stored.reviewCount);

  const remainingNew = Math.max(0, DAILY_NEW_LIMIT - newDoneToday);
  const remainingReview = Math.max(0, DAILY_REVIEW_LIMIT - reviewDoneToday);

  const dueCards = cards
    .filter((card) => {
      const dueMs = new Date(card.due_date).getTime();
      return Number.isNaN(dueMs) || dueMs <= nowMs;
    })
    .sort((a, b) => {
      const aMs = new Date(a.due_date).getTime() || 0;
      const bMs = new Date(b.due_date).getTime() || 0;
      return aMs - bMs;
    });

  const dueReviews = dueCards
    .filter((card) => card.state !== 0)
    .slice(0, remainingReview);
  const dueNew = dueCards
    .filter((card) => card.state === 0)
    .slice(0, remainingNew);

  const queue = [...dueReviews, ...dueNew];
  const dueBySubject: Record<string, number> = {};

  for (const card of queue) {
    dueBySubject[card.subject_id] = (dueBySubject[card.subject_id] ?? 0) + 1;
  }

  return {
    queue,
    dueBySubject,
    remainingNew,
    remainingReview,
  };
}
