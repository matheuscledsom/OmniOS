import type { AvaAssessment, AvaLesson, Subject } from '../types/omni';

export const MATH_TEST_SUBJECT = {
  name: 'Matemática (ENEM)',
  target_goal: 'ENEM 2027 — Matemática',
} as const;

export const MATH_TEST_TOPICS: readonly string[] = [
  'Porcentagem e Razão',
  'Funções Afim e Quadrática',
  'Geometria Plana',
  'Estatística e Probabilidade',
];

export const LESSON_TIMER_TARGET_SECONDS = 900; // 15 min
export const LESSON_XP_REWARD = 15;

export interface DisciplineProgress {
  percent: number;
  contentsDone: number;
  contentsTotal: number;
  contentsPercent: number;
  exercisesDone: number;
  exercisesTotal: number;
  exercisesPercent: number;
  simuladosDone: number;
  simuladosTotal: number;
  simuladosPercent: number;
}

const WEIGHT_CONTENTS = 0.4;
const WEIGHT_EXERCISES = 0.3;
const WEIGHT_SIMULADOS = 0.3;

function toPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((done / total) * 100)));
}

/**
 * Calcula o percentual ponderado da disciplina (40% Conteudos, 30% Exercicios,
 * 30% Simulados), redistribuindo automaticamente os pesos apenas entre os
 * componentes que ja existem para que o progresso possa chegar a 100%.
 */
export function computeDisciplineProgress(
  lessons: AvaLesson[],
  assessments: AvaAssessment[]
): DisciplineProgress {
  const contentsTotal = lessons.length;
  const contentsDone = lessons.filter((l) => l.status === 'concluido').length;

  const exerciseAssessments = assessments.filter(
    (a) => a.kind === 'exercicio_aula'
  );
  const exercisesTotal = exerciseAssessments.length;
  const exercisesDone = exerciseAssessments.filter(
    (a) => a.status === 'concluido'
  ).length;

  const simuladoAssessments = assessments.filter((a) => a.kind === 'simulado');
  const simuladosTotal = simuladoAssessments.length;
  const simuladosDone = simuladoAssessments.filter(
    (a) => a.status === 'concluido'
  ).length;

  let weightedSum = 0;
  let activeWeight = 0;

  if (contentsTotal > 0) {
    weightedSum += (contentsDone / contentsTotal) * WEIGHT_CONTENTS;
    activeWeight += WEIGHT_CONTENTS;
  }

  if (exercisesTotal > 0) {
    weightedSum += (exercisesDone / exercisesTotal) * WEIGHT_EXERCISES;
    activeWeight += WEIGHT_EXERCISES;
  }

  if (simuladosTotal > 0) {
    weightedSum += (simuladosDone / simuladosTotal) * WEIGHT_SIMULADOS;
    activeWeight += WEIGHT_SIMULADOS;
  }

  const percent =
    activeWeight > 0
      ? Math.min(100, Math.max(0, Math.round((weightedSum / activeWeight) * 100)))
      : 0;

  return {
    percent,
    contentsDone,
    contentsTotal,
    contentsPercent: toPercent(contentsDone, contentsTotal),
    exercisesDone,
    exercisesTotal,
    exercisesPercent: toPercent(exercisesDone, exercisesTotal),
    simuladosDone,
    simuladosTotal,
    simuladosPercent: toPercent(simuladosDone, simuladosTotal),
  };
}

export interface ContinueTarget {
  subject: Subject;
  lesson: AvaLesson;
}

export function findContinueTarget(
  lessons: AvaLesson[],
  subjects: Subject[]
): ContinueTarget | null {
  if (lessons.length === 0 || subjects.length === 0) return null;

  const subjectById: Record<string, Subject> = {};
  for (const subject of subjects) {
    subjectById[subject.id] = subject;
  }

  const validLessons = lessons.filter((l) => Boolean(subjectById[l.subject_id]));
  if (validLessons.length === 0) return null;

  // 1. Ultimo tema acessado recentemente
  const accessed = validLessons
    .filter((l) => Boolean(l.last_accessed_at))
    .sort((a, b) => {
      const aMs = new Date(a.last_accessed_at as string).getTime() || 0;
      const bMs = new Date(b.last_accessed_at as string).getTime() || 0;
      return bMs - aMs;
    });

  if (accessed.length > 0) {
    const latest = accessed[0];
    if (latest.status === 'pendente') {
      return { subject: subjectById[latest.subject_id], lesson: latest };
    }
    const nextPendingSameSubject = validLessons
      .filter(
        (l) => l.subject_id === latest.subject_id && l.status === 'pendente'
      )
      .sort((a, b) => a.order_index - b.order_index)[0];

    if (nextPendingSameSubject) {
      return {
        subject: subjectById[nextPendingSameSubject.subject_id],
        lesson: nextPendingSameSubject,
      };
    }

    return { subject: subjectById[latest.subject_id], lesson: latest };
  }

  // 2. Caso nenhum tema tenha sido aberto ainda, sugere o primeiro pendente
  const firstPending = validLessons
    .filter((l) => l.status === 'pendente')
    .sort((a, b) => a.order_index - b.order_index)[0];

  const chosen = firstPending ?? validLessons[0];
  return { subject: subjectById[chosen.subject_id], lesson: chosen };
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extrai o ID de 11 caracteres de qualquer URL valida do YouTube
 * (watch?v=, youtu.be/, shorts/, embed/, live/). Retorna null se invalido.
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(
      /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    );
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);
  let candidate: string | null = null;

  if (host === 'youtu.be') {
    candidate = segments[0] ?? null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else if (
      segments.length >= 2 &&
      (segments[0] === 'embed' ||
        segments[0] === 'shorts' ||
        segments[0] === 'live' ||
        segments[0] === 'v')
    ) {
      candidate = segments[1];
    }
  }

  if (candidate && YOUTUBE_ID_REGEX.test(candidate)) {
    return candidate;
  }

  return null;
}

export function buildYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function buildYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

export function formatCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
