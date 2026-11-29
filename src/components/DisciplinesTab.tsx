import { useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  computeDisciplineProgress,
  findContinueTarget,
  MATH_TEST_SUBJECT,
  MATH_TEST_TOPICS,
} from '../lib/ava';
import { DisciplineDetailView } from './DisciplineDetailView';
import type {
  AvaAssessment,
  AvaLesson,
  HunterProfile,
  Subject,
} from '../types/omni';

interface DisciplinesTabProps {
  userId: string;
  profile: HunterProfile;
  subjects: Subject[];
  lessons: AvaLesson[];
  assessments: AvaAssessment[];
  loading: boolean;
  loadError: boolean;
  onRetryLoad: () => void;
  onSubjectAdded: (subject: Subject) => void;
  onLessonsAdded: (lessons: AvaLesson[]) => void;
  onLessonUpdated: (lesson: AvaLesson) => void;
  onSubjectsChange: (subjects: Subject[]) => void;
  onProfileChange: (profile: HunterProfile) => void;
}

export function DisciplinesTab({
  userId,
  profile,
  subjects,
  lessons,
  assessments,
  loading,
  loadError,
  onRetryLoad,
  onSubjectAdded,
  onLessonsAdded,
  onLessonUpdated,
  onSubjectsChange,
  onProfileChange,
}: DisciplinesTabProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [initialLessonId, setInitialLessonId] = useState<string | null>(null);
  const [creatingMath, setCreatingMath] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  );

  const hasMathSubject = useMemo(
    () =>
      subjects.some(
        (s) =>
          s.name.trim().toLowerCase() ===
          MATH_TEST_SUBJECT.name.trim().toLowerCase()
      ),
    [subjects]
  );

  const lessonsBySubject = useMemo(() => {
    const map: Record<string, AvaLesson[]> = {};
    for (const lesson of lessons) {
      if (!map[lesson.subject_id]) map[lesson.subject_id] = [];
      map[lesson.subject_id].push(lesson);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.order_index - b.order_index);
    }
    return map;
  }, [lessons]);

  const assessmentsBySubject = useMemo(() => {
    const map: Record<string, AvaAssessment[]> = {};
    for (const item of assessments) {
      if (!map[item.subject_id]) map[item.subject_id] = [];
      map[item.subject_id].push(item);
    }
    return map;
  }, [assessments]);

  const continueTarget = useMemo(
    () => findContinueTarget(lessons, subjects),
    [lessons, subjects]
  );

  async function handleCreateMathDiscipline() {
    if (creatingMath || !supabase) return;
    setActionError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActionError('Sem conexão. Tente de novo.');
      return;
    }

    setCreatingMath(true);

    try {
      // 1. Verifica se "Matemática (ENEM)" ja existe para evitar duplicacao
      const existingSubjectRes = await supabase
        .from('subjects')
        .select('*')
        .eq('user_id', userId)
        .eq('name', MATH_TEST_SUBJECT.name)
        .maybeSingle();

      if (existingSubjectRes.error) {
        setActionError('Não foi possível criar a disciplina. Tente de novo.');
        return;
      }

      let mathSubject = existingSubjectRes.data as Subject | null;

      if (!mathSubject) {
        const insertedSubjectRes = await supabase
          .from('subjects')
          .insert({
            user_id: userId,
            name: MATH_TEST_SUBJECT.name,
            target_goal: MATH_TEST_SUBJECT.target_goal,
            current_rank: 'E',
            subject_xp: 0,
            subject_level: 1,
          })
          .select()
          .maybeSingle();

        if (insertedSubjectRes.error || !insertedSubjectRes.data) {
          setActionError('Não foi possível criar a disciplina. Tente de novo.');
          return;
        }

        mathSubject = insertedSubjectRes.data as Subject;
        onSubjectAdded(mathSubject);
      } else if (!subjects.some((s) => s.id === mathSubject!.id)) {
        onSubjectAdded(mathSubject);
      }

      // 2. Cria os 4 temas iniciais de teste apenas se a disciplina ainda nao tiver temas
      const existingLessonsRes = await supabase
        .from('ava_lessons')
        .select('*')
        .eq('user_id', userId)
        .eq('subject_id', mathSubject.id)
        .order('order_index', { ascending: true });

      if (existingLessonsRes.error) {
        setActionError(
          'Disciplina criada, mas não foi possível salvar os temas agora. Tente de novo.'
        );
        return;
      }

      const existingLessons = (existingLessonsRes.data as AvaLesson[] | null) ?? [];

      if (existingLessons.length === 0) {
        const seedPayloads = MATH_TEST_TOPICS.map((title, idx) => ({
          user_id: userId,
          subject_id: mathSubject!.id,
          order_index: idx + 1,
          title,
          status: 'pendente' as const,
          duration_minutes: 15,
          time_spent_seconds: 0,
        }));

        const insertedLessonsRes = await supabase
          .from('ava_lessons')
          .insert(seedPayloads)
          .select();

        if (insertedLessonsRes.error) {
          setActionError('Não foi possível criar os temas iniciais. Tente de novo.');
          return;
        }

        const created = (insertedLessonsRes.data as AvaLesson[] | null) ?? [];
        if (created.length > 0) {
          onLessonsAdded(created);
        }
      } else {
        const missingLocally = existingLessons.filter(
          (item) => !lessons.some((l) => l.id === item.id)
        );
        if (missingLocally.length > 0) {
          onLessonsAdded(missingLocally);
        }
      }

      setInitialLessonId(null);
      setSelectedSubjectId(mathSubject.id);
    } catch {
      setActionError('Sem conexão. Tente de novo.');
    } finally {
      setCreatingMath(false);
    }
  }

  if (loading && lessons.length === 0 && subjects.length === 0) {
    return (
      <div className="pt-20 text-center animate-omni-fade">
        <p className="text-[15px] text-[#8E8E93]">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-7 animate-omni-fade">
      {loadError && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#111113]">
          <span className="text-[14px] text-[#FF453A]">
            {typeof navigator !== 'undefined' && !navigator.onLine
              ? 'Sem conexão. Tente de novo.'
              : 'Não foi possível carregar os temas.'}
          </span>
          <button
            type="button"
            onClick={onRetryLoad}
            className="shrink-0 text-[14px] text-[#0A84FF] active:opacity-70"
          >
            Atualizar
          </button>
        </div>
      )}

      {/* Bloco Continue de onde parou */}
      {continueTarget && (
        <section aria-labelledby="continue-heading">
          <h2
            id="continue-heading"
            className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
          >
            Continue de onde parou
          </h2>
          <div className="ios-group p-4">
            <p className="text-[13px] text-[#8E8E93] truncate">
              {continueTarget.subject.name}
            </p>
            <p className="mt-1 text-[20px] font-medium leading-snug text-white">
              {continueTarget.lesson.title}
            </p>
            <p className="mt-1 text-[13px] text-[#8E8E93]">
              {continueTarget.lesson.status === 'concluido'
                ? 'Concluído'
                : 'Pendente'}
            </p>
            <button
              type="button"
              onClick={() => {
                setInitialLessonId(continueTarget.lesson.id);
                setSelectedSubjectId(continueTarget.subject.id);
              }}
              className="mt-4 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150"
            >
              Continuar
            </button>
          </div>
        </section>
      )}

      {/* Lista de Disciplinas com progresso ponderado */}
      <section aria-labelledby="disciplines-heading">
        <h2
          id="disciplines-heading"
          className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
        >
          Disciplinas
        </h2>

        <div className="ios-group">
          {subjects.map((subject) => {
            const subLessons = lessonsBySubject[subject.id] ?? [];
            const subAssessments = assessmentsBySubject[subject.id] ?? [];
            const progress = computeDisciplineProgress(subLessons, subAssessments);

            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => {
                  setInitialLessonId(null);
                  setSelectedSubjectId(subject.id);
                }}
                className="ios-row w-full text-left flex-col items-stretch justify-center py-3 gap-2 active:bg-white/[0.04]"
              >
                <div className="flex items-center justify-between gap-3 min-w-0">
                  <span className="min-w-0 text-[17px] text-white truncate">
                    {subject.name}
                  </span>
                  <span className="shrink-0 flex items-center gap-1.5 text-[14px] text-[#8E8E93] tabular-nums">
                    <span>{progress.percent}%</span>
                    <svg
                      className="h-4 w-4 text-[#8E8E93]"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M9 6l6 6-6 6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </div>

                <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-700 ease-out"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>

                <p className="text-[12px] text-[#8E8E93] tabular-nums">
                  {progress.contentsTotal === 0
                    ? 'Sem temas cadastrados'
                    : `${progress.contentsDone}/${progress.contentsTotal} temas`}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {actionError && (
        <p role="alert" className="px-4 text-[14px] text-[#FF453A] text-center">
          {actionError}
        </p>
      )}

      {/* Acao para criar a disciplina de teste Matematica (ENEM) com 4 temas */}
      {!hasMathSubject && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={creatingMath}
            onClick={() => void handleCreateMathDiscipline()}
            className="min-h-[44px] px-4 text-[17px] text-[#0A84FF] active:opacity-70 disabled:text-[#8E8E93]"
          >
            {creatingMath
              ? 'Criando Matemática (ENEM)...'
              : 'Adicionar Matemática (ENEM)'}
          </button>
        </div>
      )}

      {/* Tela da Disciplina (Etapa 2) */}
      {selectedSubject && (
        <DisciplineDetailView
          userId={userId}
          subject={selectedSubject}
          subjects={subjects}
          profile={profile}
          lessons={lessonsBySubject[selectedSubject.id] ?? []}
          assessments={assessmentsBySubject[selectedSubject.id] ?? []}
          initialLessonId={initialLessonId}
          onBack={() => {
            setSelectedSubjectId(null);
            setInitialLessonId(null);
          }}
          onLessonsAdded={onLessonsAdded}
          onLessonUpdated={onLessonUpdated}
          onSubjectsChange={onSubjectsChange}
          onProfileChange={onProfileChange}
        />
      )}
    </div>
  );
}
