import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import {
  computeDisciplineProgress,
  findContinueTarget,
  MATH_TEST_SUBJECT,
  MATH_TEST_TOPICS,
} from '../lib/ava';
import type { AvaAssessment, AvaLesson, Subject } from '../types/omni';

interface DisciplinesTabProps {
  userId: string;
  subjects: Subject[];
  lessons: AvaLesson[];
  assessments: AvaAssessment[];
  loading: boolean;
  loadError: boolean;
  onRetryLoad: () => void;
  onSubjectAdded: (subject: Subject) => void;
  onLessonsAdded: (lessons: AvaLesson[]) => void;
  onLessonUpdated: (lesson: AvaLesson) => void;
}

export function DisciplinesTab({
  userId,
  subjects,
  lessons,
  assessments,
  loading,
  loadError,
  onRetryLoad,
  onSubjectAdded,
  onLessonsAdded,
  onLessonUpdated,
}: DisciplinesTabProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [creatingMath, setCreatingMath] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedLessonNotice, setSelectedLessonNotice] = useState<string | null>(
    null
  );

  // Sheet "Adicionar tema"
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);
  const [topicError, setTopicError] = useState<string | null>(null);
  const topicInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    if (!addSheetOpen) return;
    const timer = window.setTimeout(() => {
      topicInputRef.current?.focus();
    }, 60);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !savingTopic) {
        setAddSheetOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [addSheetOpen, savingTopic]);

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

      setSelectedSubjectId(mathSubject.id);
      setSelectedLessonNotice(null);
    } catch {
      setActionError('Sem conexão. Tente de novo.');
    } finally {
      setCreatingMath(false);
    }
  }

  async function handleTouchLesson(lesson: AvaLesson) {
    setSelectedLessonNotice(
      `Tema "${lesson.title}" selecionado — a sala de aula entra na próxima etapa.`
    );

    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('ava_lessons')
      .update({ last_accessed_at: nowIso, updated_at: nowIso })
      .eq('id', lesson.id)
      .eq('user_id', userId)
      .select()
      .maybeSingle();

    if (!error) {
      onLessonUpdated(
        (data as AvaLesson | null) ?? { ...lesson, last_accessed_at: nowIso }
      );
    }
  }

  async function handleSaveTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubject || savingTopic || !supabase) return;

    const trimmed = newTopicTitle.trim();
    if (!trimmed) {
      setTopicError('Digite o nome do tema.');
      return;
    }

    setTopicError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setTopicError('Sem conexão. Tente de novo.');
      return;
    }

    setSavingTopic(true);

    try {
      const currentLessons = lessonsBySubject[selectedSubject.id] ?? [];
      const nextOrder =
        currentLessons.reduce((max, item) => Math.max(max, item.order_index), 0) +
        1;

      const { data, error } = await supabase
        .from('ava_lessons')
        .insert({
          user_id: userId,
          subject_id: selectedSubject.id,
          order_index: nextOrder,
          title: trimmed,
          status: 'pendente',
          duration_minutes: 15,
          time_spent_seconds: 0,
        })
        .select()
        .maybeSingle();

      if (error || !data) {
        setTopicError('Sem conexão. Tente de novo.');
        return;
      }

      onLessonsAdded([data as AvaLesson]);
      setNewTopicTitle('');
      setAddSheetOpen(false);
    } catch {
      setTopicError('Sem conexão. Tente de novo.');
    } finally {
      setSavingTopic(false);
    }
  }

  // Tela interna da disciplina selecionada: resumo + lista de temas
  if (selectedSubject) {
    const subjectLessons = lessonsBySubject[selectedSubject.id] ?? [];
    const subjectAssessments = assessmentsBySubject[selectedSubject.id] ?? [];
    const progress = computeDisciplineProgress(subjectLessons, subjectAssessments);

    return (
      <div className="space-y-6 animate-omni-fade">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setSelectedSubjectId(null);
              setSelectedLessonNotice(null);
            }}
            className="min-h-[44px] -ml-2 px-2 flex items-center gap-1 text-[17px] text-[#0A84FF] active:opacity-70"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M15 6l-6 6 6 6"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Disciplinas</span>
          </button>
        </div>

        {/* Cartao de progresso ponderado + 3 contadores */}
        <section aria-label="Progresso da disciplina">
          <div className="ios-group p-4">
            <div className="flex items-baseline justify-between gap-3 min-w-0">
              <h2 className="min-w-0 text-[20px] font-medium text-white truncate">
                {selectedSubject.name}
              </h2>
              <span className="shrink-0 text-[17px] font-medium text-[#0A84FF] tabular-nums">
                {progress.percent}%
              </span>
            </div>

            <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-700 ease-out"
                style={{ width: `${progress.percent}%` }}
              />
            </div>

            <div className="mt-4 pt-3 border-t border-white/[0.08] grid grid-cols-3 text-center gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[#8E8E93]">
                  Conteúdos
                </p>
                <p className="mt-0.5 text-[15px] font-medium text-white tabular-nums">
                  {progress.contentsDone}/{progress.contentsTotal}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[#8E8E93]">
                  Exercícios
                </p>
                <p className="mt-0.5 text-[15px] font-medium text-white tabular-nums">
                  {progress.exercisesDone}/{progress.exercisesTotal}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-[#8E8E93]">
                  Simulados
                </p>
                <p className="mt-0.5 text-[15px] font-medium text-white tabular-nums">
                  {progress.simuladosDone}/{progress.simuladosTotal}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Lista de temas */}
        <section aria-labelledby="topics-heading">
          <h3
            id="topics-heading"
            className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
          >
            Temas
          </h3>

          {subjectLessons.length === 0 ? (
            <div className="ios-group p-5 text-center">
              <p className="text-[17px] text-white">Nenhum tema ainda</p>
              <p className="mt-1 text-[14px] text-[#8E8E93]">
                Adicione temas para começar a acompanhar seu progresso.
              </p>
              <button
                type="button"
                onClick={() => {
                  setTopicError(null);
                  setAddSheetOpen(true);
                }}
                className="mt-4 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80"
              >
                Adicionar tema
              </button>
            </div>
          ) : (
            <div className="ios-group">
              {subjectLessons.map((lesson) => {
                const isDone = lesson.status === 'concluido';
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => void handleTouchLesson(lesson)}
                    className="ios-row w-full text-left py-3 gap-3 active:bg-white/[0.04]"
                  >
                    <div className="min-w-0 flex-1 flex items-baseline gap-2.5">
                      <span className="shrink-0 text-[14px] text-[#8E8E93] tabular-nums">
                        {lesson.order_index}.
                      </span>
                      <span className="min-w-0 text-[17px] text-white truncate">
                        {lesson.title}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 text-[13px] font-medium ${
                        isDone ? 'text-[#30D158]' : 'text-[#8E8E93]'
                      }`}
                    >
                      {isDone ? 'Concluído' : 'Pendente'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedLessonNotice && (
            <p className="mt-3 px-4 text-[13px] text-[#8E8E93]">
              {selectedLessonNotice}
            </p>
          )}
        </section>

        {subjectLessons.length > 0 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => {
                setTopicError(null);
                setAddSheetOpen(true);
              }}
              className="min-h-[44px] px-4 text-[17px] text-[#0A84FF] active:opacity-70"
            >
              Adicionar tema
            </button>
          </div>
        )}

        {/* Sheet inferior: Adicionar tema */}
        {addSheetOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
            onClick={() => {
              if (!savingTopic) setAddSheetOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-topic-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[600px] rounded-t-2xl bg-[#111113] border-t border-white/[0.08] px-5 pt-4 animate-omni-sheet"
              style={{
                paddingBottom: 'calc(24px + env(safe-area-inset-bottom))',
              }}
            >
              <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-white/20" />

              <div className="flex items-center justify-between mb-4">
                <h3
                  id="add-topic-title"
                  className="text-[18px] font-semibold text-white"
                >
                  Adicionar tema
                </h3>
                <button
                  type="button"
                  onClick={() => setAddSheetOpen(false)}
                  disabled={savingTopic}
                  className="min-h-[44px] px-2 text-[17px] text-[#0A84FF] active:opacity-70 disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>

              <p className="mb-4 text-[14px] text-[#8E8E93]">
                {selectedSubject.name}
              </p>

              <form onSubmit={handleSaveTopic}>
                <div className="rounded-xl bg-[#1C1C1E] px-4 py-1">
                  <label htmlFor="new-topic-input" className="sr-only">
                    Nome do tema
                  </label>
                  <input
                    ref={topicInputRef}
                    id="new-topic-input"
                    type="text"
                    placeholder="Nome do tema"
                    value={newTopicTitle}
                    onChange={(e) => setNewTopicTitle(e.target.value)}
                    disabled={savingTopic}
                    className="w-full min-h-[48px] text-[17px] text-white placeholder:text-[#8E8E93]"
                  />
                </div>

                {topicError && (
                  <p role="alert" className="mt-3 text-[14px] text-[#FF453A] px-1">
                    {topicError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingTopic || !newTopicTitle.trim()}
                  className="mt-4 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93]"
                >
                  {savingTopic ? 'Salvando...' : 'Salvar'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Tela principal da aba Disciplinas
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
                setSelectedSubjectId(continueTarget.subject.id);
                setSelectedLessonNotice(null);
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
                  setSelectedSubjectId(subject.id);
                  setSelectedLessonNotice(null);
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
    </div>
  );
}
