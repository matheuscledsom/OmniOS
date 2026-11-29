import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { computeDisciplineProgress } from '../lib/ava';
import { LessonView } from './LessonView';
import type {
  AvaAssessment,
  AvaLesson,
  HunterProfile,
  Subject,
} from '../types/omni';

type SubTabId = 'conteudos' | 'exercicios' | 'simulados' | 'provas';

interface DisciplineDetailViewProps {
  userId: string;
  subject: Subject;
  subjects: Subject[];
  profile: HunterProfile;
  lessons: AvaLesson[];
  assessments: AvaAssessment[];
  initialLessonId?: string | null;
  onBack: () => void;
  onLessonsAdded: (lessons: AvaLesson[]) => void;
  onLessonUpdated: (lesson: AvaLesson) => void;
  onSubjectsChange: (subjects: Subject[]) => void;
  onProfileChange: (profile: HunterProfile) => void;
}

function GreenCheckIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0 text-[#30D158]"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 13l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DisciplineDetailView({
  userId,
  subject,
  subjects,
  profile,
  lessons,
  assessments,
  initialLessonId = null,
  onBack,
  onLessonsAdded,
  onLessonUpdated,
  onSubjectsChange,
  onProfileChange,
}: DisciplineDetailViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SubTabId>('conteudos');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(
    initialLessonId
  );

  // Sheet inferior: + Adicionar tema
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);
  const [topicError, setTopicError] = useState<string | null>(null);
  const topicInputRef = useRef<HTMLInputElement | null>(null);

  const sortedLessons = useMemo(
    () => [...lessons].sort((a, b) => a.order_index - b.order_index),
    [lessons]
  );

  const activeLesson = useMemo(
    () => sortedLessons.find((item) => item.id === activeLessonId) ?? null,
    [sortedLessons, activeLessonId]
  );

  const progress = useMemo(
    () => computeDisciplineProgress(sortedLessons, assessments),
    [sortedLessons, assessments]
  );

  const exerciseHistory = useMemo(
    () => assessments.filter((a) => a.kind === 'exercicio_aula'),
    [assessments]
  );
  const simuladoHistory = useMemo(
    () => assessments.filter((a) => a.kind === 'simulado'),
    [assessments]
  );
  const provaHistory = useMemo(
    () => assessments.filter((a) => a.kind === 'prova_avs'),
    [assessments]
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

  async function handleSaveTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingTopic || !supabase) return;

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
      const nextOrder =
        sortedLessons.reduce((max, item) => Math.max(max, item.order_index), 0) +
        1;

      const { data, error } = await supabase
        .from('ava_lessons')
        .insert({
          user_id: userId,
          subject_id: subject.id,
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

  function renderAssessmentList(items: AvaAssessment[]) {
    if (items.length === 0) {
      return (
        <div className="ios-group p-6 text-center">
          <p className="text-[15px] text-[#8E8E93]">
            Disponível na próxima etapa
          </p>
        </div>
      );
    }

    return (
      <div className="ios-group">
        {items.map((item) => {
          const isDone = item.status === 'concluido';
          const scoreText =
            item.score_achieved !== null && item.max_score !== null
              ? `${item.score_achieved}/${item.max_score}`
              : isDone
              ? 'Concluído'
              : 'Em andamento';

          return (
            <div key={item.id} className="ios-row py-3 gap-3">
              <span className="min-w-0 flex-1 text-[17px] text-white truncate">
                {item.title}
              </span>
              <span
                className={`shrink-0 text-[14px] tabular-nums ${
                  isDone ? 'text-[#30D158]' : 'text-[#8E8E93]'
                }`}
              >
                {scoreText}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  const subTabs: { id: SubTabId; label: string }[] = [
    { id: 'conteudos', label: 'Conteúdos' },
    { id: 'exercicios', label: 'Exercícios' },
    { id: 'simulados', label: 'Simulados' },
    { id: 'provas', label: 'Provas' },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-black text-white overflow-y-auto animate-omni-fade">
      {/* Cabecalho fixo .ios-blur com voltar azul, nome e % geral */}
      <header
        className="fixed top-0 inset-x-0 z-20 ios-blur safe-pt"
        style={{ borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0 }}
      >
        <div className="w-full max-w-[600px] mx-auto px-4 pt-2 pb-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] -ml-2 px-2 shrink-0 flex items-center gap-1 text-[17px] text-[#0A84FF] active:opacity-70"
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

            <span className="shrink-0 text-[17px] font-medium text-[#0A84FF] tabular-nums">
              {progress.percent}%
            </span>
          </div>

          <h1 className="mt-0.5 text-[20px] font-semibold tracking-[-0.01em] text-white truncate">
            {subject.name}
          </h1>

          <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-700 ease-out"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </header>

      {/* Conteudo principal da disciplina */}
      <main
        className="w-full max-w-[600px] mx-auto px-4 space-y-6"
        style={{
          paddingTop: 'calc(124px + env(safe-area-inset-top))',
          paddingBottom: 'calc(40px + env(safe-area-inset-bottom))',
        }}
      >
        {/* Bloco .ios-group com os 3 contadores estilo portal e % de cada um */}
        <section aria-label="Resumo do progresso">
          <div className="ios-group">
            <div className="ios-row py-3 gap-3">
              <span className="text-[16px] text-white">
                Conteúdos concluídos
              </span>
              <span className="shrink-0 text-[15px] text-[#8E8E93] tabular-nums">
                {progress.contentsDone}/{progress.contentsTotal} ·{' '}
                {progress.contentsPercent}%
              </span>
            </div>

            <div className="ios-row py-3 gap-3">
              <span className="text-[16px] text-white">Exercícios feitos</span>
              <span className="shrink-0 text-[15px] text-[#8E8E93] tabular-nums">
                {progress.exercisesDone}/{progress.exercisesTotal} ·{' '}
                {progress.exercisesPercent}%
              </span>
            </div>

            <div className="ios-row py-3 gap-3">
              <span className="text-[16px] text-white">Simulados feitos</span>
              <span className="shrink-0 text-[15px] text-[#8E8E93] tabular-nums">
                {progress.simuladosDone}/{progress.simuladosTotal} ·{' '}
                {progress.simuladosPercent}%
              </span>
            </div>
          </div>
        </section>

        {/* 4 sub-abas limpas no topo da lista */}
        <div
          role="tablist"
          aria-label="Seções da disciplina"
          className="rounded-xl bg-[#111113] p-1 grid grid-cols-4 gap-1"
        >
          {subTabs.map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSubTab(tab.id)}
                className={`min-h-[36px] px-1 rounded-lg text-[13px] transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#2C2C2E] text-white font-medium'
                    : 'text-[#8E8E93] active:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Conteudo da sub-aba ativa */}
        {activeSubTab === 'conteudos' && (
          <section aria-label="Conteúdos da disciplina" className="space-y-4">
            {sortedLessons.length === 0 ? (
              <div className="ios-group p-6 text-center">
                <p className="text-[17px] text-white">Nenhum tema ainda</p>
                <p className="mt-1 text-[14px] text-[#8E8E93]">
                  Adicione o primeiro tema para começar seus estudos.
                </p>
              </div>
            ) : (
              <div className="ios-group">
                {sortedLessons.map((lesson) => {
                  const isDone = lesson.status === 'concluido';
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => setActiveLessonId(lesson.id)}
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

                      {isDone ? (
                        <span className="shrink-0 flex items-center gap-1.5 text-[13px] font-medium text-[#30D158]">
                          <GreenCheckIcon />
                          <span>Concluído</span>
                        </span>
                      ) : (
                        <span className="shrink-0 flex items-center gap-1 text-[13px] text-[#8E8E93]">
                          <span>Pendente</span>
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
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setTopicError(null);
                  setAddSheetOpen(true);
                }}
                className="min-h-[44px] px-4 text-[17px] text-[#0A84FF] active:opacity-70"
              >
                + Adicionar tema
              </button>
            </div>
          </section>
        )}

        {activeSubTab === 'exercicios' && (
          <section aria-label="Exercícios da disciplina">
            {renderAssessmentList(exerciseHistory)}
          </section>
        )}

        {activeSubTab === 'simulados' && (
          <section aria-label="Simulados da disciplina">
            {renderAssessmentList(simuladoHistory)}
          </section>
        )}

        {activeSubTab === 'provas' && (
          <section aria-label="Provas da disciplina">
            {renderAssessmentList(provaHistory)}
          </section>
        )}
      </main>

      {/* Sheet inferior: + Adicionar tema */}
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
            aria-labelledby="detail-add-topic-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[600px] rounded-t-2xl bg-[#111113] border-t border-white/[0.08] px-5 pt-4 animate-omni-sheet"
            style={{
              paddingBottom: 'calc(24px + env(safe-area-inset-bottom))',
            }}
          >
            <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-white/20" />

            <div className="flex items-center justify-between mb-4">
              <h3
                id="detail-add-topic-title"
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

            <p className="mb-4 text-[14px] text-[#8E8E93]">{subject.name}</p>

            <form onSubmit={handleSaveTopic}>
              <div className="rounded-xl bg-[#1C1C1E] px-4 py-1">
                <label htmlFor="detail-new-topic-input" className="sr-only">
                  Nome do tema
                </label>
                <input
                  ref={topicInputRef}
                  id="detail-new-topic-input"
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

      {/* Tela da Aula (LessonView) */}
      {activeLesson && (
        <LessonView
          userId={userId}
          subject={subject}
          subjects={subjects}
          profile={profile}
          lesson={activeLesson}
          onLessonUpdated={onLessonUpdated}
          onSubjectsChange={onSubjectsChange}
          onProfileChange={onProfileChange}
          onBack={() => setActiveLessonId(null)}
        />
      )}
    </div>
  );
}
