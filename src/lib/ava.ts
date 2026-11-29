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

export interface DisciplineProgress {
  percent: number;
  contentsDone: number;
  contentsTotal: number;
  exercisesDone: number;
  exercisesTotal: number;
  simuladosDone: number;
  simuladosTotal: number;
}

const WEIGHT_CONTENTS = 0.4;
const WEIGHT_EXERCISES = 0.3;
const WEIGHT_SIMULADOS = 0.3;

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
    exercisesDone,
    exercisesTotal,
    simuladosDone,
    simuladosTotal,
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
    // Se o ultimo tema acessado ja foi concluido, sugere o proximo pendente da mesma disciplina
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
