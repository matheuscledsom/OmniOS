import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  formatCountdown,
  LESSON_TIMER_TARGET_SECONDS,
  LESSON_XP_REWARD,
} from '../lib/ava';
import {
  computeLevelProgress,
  computeTotalSubjectXp,
  normalizeAttributes,
} from '../lib/progression';
import type { AvaLesson, HunterProfile, Subject } from '../types/omni';

interface LessonViewProps {
  userId: string;
  subject: Subject;
  subjects: Subject[];
  profile: HunterProfile;
  lesson: AvaLesson;
  onLessonUpdated: (lesson: AvaLesson) => void;
  onSubjectsChange: (subjects: Subject[]) => void;
  onProfileChange: (profile: HunterProfile) => void;
  onBack: () => void;
}

function renderSummaryLines(summaryMd: string) {
  const lines = summaryMd.split('\n');
  return lines.map((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      return <div key={index} className="h-2.5" />;
    }
    if (line.startsWith('### ')) {
      return (
        <h4
          key={index}
          className="mt-3 mb-1 text-[16px] font-semibold text-white"
        >
          {line.slice(4)}
        </h4>
      );
    }
    if (line.startsWith('## ') || line.startsWith('# ')) {
      return (
        <h3
          key={index}
          className="mt-3 mb-1 text-[18px] font-semibold text-white"
        >
          {line.replace(/^#+\s+/, '')}
        </h3>
      );
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      return (
        <p
          key={index}
          className="pl-3 text-[15px] leading-relaxed text-white/90"
        >
          • {line.slice(2)}
        </p>
      );
    }
    return (
      <p key={index} className="text-[15px] leading-relaxed text-white/90">
        {line}
      </p>
    );
  });
}

function DynamicActivityBlock({
  activity,
}: {
  activity: Record<string, unknown>;
}) {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  const title =
    typeof activity.title === 'string' && activity.title.trim()
      ? activity.title.trim()
      : 'Atividade rápida';
  const prompt =
    typeof activity.prompt === 'string'
      ? activity.prompt
      : typeof activity.question === 'string'
      ? activity.question
      : typeof activity.description === 'string'
      ? activity.description
      : '';
  const options = Array.isArray(activity.options)
    ? activity.options.filter((item): item is string => typeof item === 'string')
    : [];
  const answer =
    typeof activity.answer === 'string'
      ? activity.answer
      : typeof activity.expected_answer === 'string'
      ? activity.expected_answer
      : null;

  return (
    <section aria-labelledby="dynamic-activity-heading">
      <h2
        id="dynamic-activity-heading"
        className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
      >
        {title}
      </h2>
      <div className="ios-group p-4 space-y-3">
        {prompt && (
          <p className="text-[16px] leading-relaxed text-white whitespace-pre-wrap">
            {prompt}
          </p>
        )}

        {options.length > 0 && (
          <div className="rounded-xl bg-[#1C1C1E] overflow-hidden">
            {options.map((option) => {
              const isSelected = selectedOption === option;
              const isCorrect =
                revealed && answer !== null && option.trim() === answer.trim();
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setSelectedOption(option);
                    setRevealed(true);
                  }}
                  className="ios-row w-full text-left py-2.5 gap-3 active:bg-white/[0.04]"
                >
                  <span
                    className={`min-w-0 flex-1 text-[15px] ${
                      isCorrect
                        ? 'text-[#30D158] font-medium'
                        : isSelected
                        ? 'text-[#0A84FF] font-medium'
                        : 'text-white'
                    }`}
                  >
                    {option}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {answer && options.length === 0 && (
          <button
            type="button"
            onClick={() => setRevealed((prev) => !prev)}
            className="min-h-[44px] text-[15px] text-[#0A84FF] active:opacity-70"
          >
            {revealed ? 'Ocultar resposta' : 'Ver resposta'}
          </button>
        )}

        {revealed && answer && (
          <p className="text-[14px] leading-relaxed text-[#30D158]">
            {answer}
          </p>
        )}
      </div>
    </section>
  );
}

export function LessonView({
  userId,
  subject,
  subjects,
  profile,
  lesson,
  onLessonUpdated,
  onSubjectsChange,
  onProfileChange,
  onBack,
}: LessonViewProps) {
  const targetSeconds =
    lesson.duration_minutes > 0
      ? lesson.duration_minutes * 60
      : LESSON_TIMER_TARGET_SECONDS;

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    Math.max(0, Number(lesson.time_spent_seconds) || 0)
  );
  const [timerRunning, setTimerRunning] = useState(false);

  const [videoInput, setVideoInput] = useState(lesson.video_url ?? '');
  const [savingVideo, setSavingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoSaved, setVideoSaved] = useState(false);

  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const elapsedRef = useRef(elapsedSeconds);
  const lastSavedSecondsRef = useRef(
    Math.max(0, Number(lesson.time_spent_seconds) || 0)
  );
  const lessonRef = useRef(lesson);
  const lessonCompletedSavedRef = useRef(lesson.status === 'concluido');
  const evidenceSavedRef = useRef(false);
  const subjectUpdatedRef = useRef(false);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    lessonRef.current = lesson;
  }, [lesson]);

  // Atualiza last_accessed_at ao abrir a aula (alimenta "Continue de onde parou")
  useEffect(() => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }

    let cancelled = false;
    const nowIso = new Date().toISOString();

    supabase
      .from('ava_lessons')
      .update({ last_accessed_at: nowIso, updated_at: nowIso })
      .eq('id', lesson.id)
      .eq('user_id', userId)
      .select()
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error) return;
        onLessonUpdated(
          (data as AvaLesson | null) ?? {
            ...lessonRef.current,
            last_accessed_at: nowIso,
          }
        );
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, userId]);

  const persistTimeSpent = useCallback(
    async (secondsToSave: number) => {
      const rounded = Math.max(0, Math.floor(secondsToSave));
      if (rounded <= lastSavedSecondsRef.current) return;
      if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return;
      }

      lastSavedSecondsRef.current = rounded;
      const nowIso = new Date().toISOString();

      const { data, error } = await supabase
        .from('ava_lessons')
        .update({
          time_spent_seconds: rounded,
          last_accessed_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', lessonRef.current.id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      if (!error) {
        onLessonUpdated(
          (data as AvaLesson | null) ?? {
            ...lessonRef.current,
            time_spent_seconds: rounded,
            last_accessed_at: nowIso,
          }
        );
      }
    },
    [userId, onLessonUpdated]
  );

  // Contador de 1 em 1 segundo enquanto o timer esta ativo
  useEffect(() => {
    if (!timerRunning) return;

    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        elapsedRef.current = next;
        if (next >= targetSeconds) {
          setTimerRunning(false);
          void persistTimeSpent(next);
          return next;
        }
        return next;
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [timerRunning, targetSeconds, persistTimeSpent]);

  // Salva time_spent_seconds ao desmontar a tela
  useEffect(() => {
    return () => {
      void persistTimeSpent(elapsedRef.current);
    };
  }, [persistTimeSpent]);

  function handleToggleTimer() {
    if (timerRunning) {
      setTimerRunning(false);
      void persistTimeSpent(elapsedRef.current);
    } else if (elapsedSeconds < targetSeconds) {
      setTimerRunning(true);
    }
  }

  async function handleExit() {
    setTimerRunning(false);
    await persistTimeSpent(elapsedRef.current);
    onBack();
  }

  async function handleSaveVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingVideo || !supabase) return;

    setVideoError(null);
    setVideoSaved(false);

    const videoId = extractYouTubeVideoId(videoInput);
    if (!videoId) {
      setVideoError('Link do YouTube inválido.');
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setVideoError('Sem conexão. Tente de novo.');
      return;
    }

    setSavingVideo(true);

    try {
      const watchUrl = buildYouTubeWatchUrl(videoId);
      const nowIso = new Date().toISOString();

      const { data, error } = await supabase
        .from('ava_lessons')
        .update({
          video_source: 'manual',
          video_id: videoId,
          video_url: watchUrl,
          updated_at: nowIso,
        })
        .eq('id', lesson.id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      if (error) {
        setVideoError('Sem conexão. Tente de novo.');
        return;
      }

      const updated: AvaLesson = (data as AvaLesson | null) ?? {
        ...lesson,
        video_source: 'manual',
        video_id: videoId,
        video_url: watchUrl,
        updated_at: nowIso,
      };

      onLessonUpdated(updated);
      setVideoInput(watchUrl);
      setVideoSaved(true);
    } catch {
      setVideoError('Sem conexão. Tente de novo.');
    } finally {
      setSavingVideo(false);
    }
  }

  async function handleCompleteLesson() {
    if (completing || lesson.status === 'concluido' || !supabase) return;

    setCompleteError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCompleteError('Sem conexão. Tente de novo.');
      return;
    }

    setTimerRunning(false);
    setCompleting(true);

    try {
      const nowIso = new Date().toISOString();
      const finalSeconds = Math.max(
        elapsedRef.current,
        Number(lesson.time_spent_seconds) || 0
      );

      // 1. Marca a aula como concluida em ava_lessons
      let updatedLesson: AvaLesson = {
        ...lesson,
        status: 'concluido',
        completed_at: nowIso,
        time_spent_seconds: finalSeconds,
        last_accessed_at: nowIso,
        updated_at: nowIso,
      };

      if (!lessonCompletedSavedRef.current) {
        const lessonRes = await supabase
          .from('ava_lessons')
          .update({
            status: 'concluido',
            completed_at: nowIso,
            time_spent_seconds: finalSeconds,
            last_accessed_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', lesson.id)
          .eq('user_id', userId)
          .select()
          .maybeSingle();

        if (lessonRes.error) {
          setCompleteError('Sem conexão. Tente de novo.');
          return;
        }

        if (lessonRes.data) {
          updatedLesson = lessonRes.data as AvaLesson;
        }
        lessonCompletedSavedRef.current = true;
        lastSavedSecondsRef.current = finalSeconds;
      }

      // 2. Grava evidencia em study_evidences (+15 XP, DIS +1)
      if (!evidenceSavedRef.current) {
        const evidenceRes = await supabase.from('study_evidences').insert({
          user_id: userId,
          subject_id: subject.id,
          evidence_type: 'exercicio',
          xp_granted: LESSON_XP_REWARD,
          attribute_boost: { DIS: 1 },
          notes: `Aula concluída: ${lesson.title}`,
        });

        if (evidenceRes.error) {
          setCompleteError('Sem conexão. Tente de novo.');
          return;
        }
        evidenceSavedRef.current = true;
      }

      // 3. Soma +15 XP na materia e recalcula subject_level / current_rank
      const nextSubjectXp =
        (Number(subject.subject_xp) || 0) + LESSON_XP_REWARD;
      const nextSubProgress = computeLevelProgress(nextSubjectXp);
      let updatedSubject: Subject = {
        ...subject,
        subject_xp: nextSubjectXp,
        subject_level: nextSubProgress.level,
        current_rank: nextSubProgress.rank,
      };

      if (!subjectUpdatedRef.current) {
        const subjectRes = await supabase
          .from('subjects')
          .update({
            subject_xp: nextSubjectXp,
            subject_level: nextSubProgress.level,
            current_rank: nextSubProgress.rank,
          })
          .eq('id', subject.id)
          .eq('user_id', userId)
          .select()
          .maybeSingle();

        if (subjectRes.error) {
          setCompleteError('Sem conexão. Tente de novo.');
          return;
        }

        if (subjectRes.data) {
          updatedSubject = subjectRes.data as Subject;
        }
        subjectUpdatedRef.current = true;
      }

      const nextSubjects = subjects.map((item) =>
        item.id === updatedSubject.id ? updatedSubject : item
      );

      // 4. Soma +1 em DIS no perfil e atualiza global_level
      const nextGlobalXp = computeTotalSubjectXp(nextSubjects);
      const nextGlobalProgress = computeLevelProgress(nextGlobalXp);
      const currentAttrs = normalizeAttributes(profile.attributes);
      const nextAttributes = {
        ...currentAttrs,
        DIS: currentAttrs.DIS + 1,
      };

      const profileRes = await supabase
        .from('hunter_profiles')
        .update({
          global_level: nextGlobalProgress.level,
          attributes: nextAttributes,
          updated_at: nowIso,
        })
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      const updatedProfile: HunterProfile =
        (profileRes.data as HunterProfile | null) ?? {
          ...profile,
          global_level: nextGlobalProgress.level,
          attributes: nextAttributes,
        };

      onLessonUpdated(updatedLesson);
      onSubjectsChange(nextSubjects);
      onProfileChange(updatedProfile);
    } catch {
      setCompleteError('Sem conexão. Tente de novo.');
    } finally {
      setCompleting(false);
    }
  }

  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const timerPercent = Math.min(
    100,
    Math.max(0, (elapsedSeconds / targetSeconds) * 100)
  );
  const timerCompleted = elapsedSeconds >= targetSeconds;
  const isLessonDone = lesson.status === 'concluido';
  const hasDynamicActivity =
    Boolean(lesson.dynamic_activity) &&
    typeof lesson.dynamic_activity === 'object' &&
    Object.keys(lesson.dynamic_activity as Record<string, unknown>).length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-black text-white overflow-y-auto animate-omni-fade">
      {/* Cabecalho fixo .ios-blur + barra fina de 2px do timer */}
      <header
        className="fixed top-0 inset-x-0 z-20 ios-blur safe-pt"
        style={{ borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0 }}
      >
        <div className="w-full h-[2px] bg-white/10">
          <div
            className={`h-full transition-[width] duration-300 ease-out ${
              isLessonDone || timerCompleted ? 'bg-[#30D158]' : 'bg-[#0A84FF]'
            }`}
            style={{ width: `${isLessonDone ? 100 : timerPercent}%` }}
          />
        </div>

        <div className="w-full max-w-[600px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleExit()}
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
            <span>Voltar</span>
          </button>

          <div className="min-w-0 flex-1 text-right">
            <p className="text-[12px] text-[#8E8E93] truncate">
              {subject.name}
            </p>
            <p className="text-[15px] font-medium text-white truncate">
              {lesson.title}
            </p>
          </div>
        </div>
      </header>

      {/* Conteudo principal da aula */}
      <main
        className="w-full max-w-[600px] mx-auto px-4 space-y-6"
        style={{
          paddingTop: 'calc(84px + env(safe-area-inset-top))',
          paddingBottom: 'calc(40px + env(safe-area-inset-bottom))',
        }}
      >
        {/* Titulo completo do tema */}
        <div className="px-1">
          <h1 className="text-[24px] leading-snug font-medium text-white">
            {lesson.title}
          </h1>
        </div>

        {/* Timer de Foco de 15 min */}
        <section aria-labelledby="lesson-timer-heading">
          <h2
            id="lesson-timer-heading"
            className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
          >
            Foco da aula
          </h2>
          <div className="ios-group p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[34px] leading-none font-light tabular-nums text-white">
                {formatCountdown(remainingSeconds)}
              </p>
              <p
                className={`mt-1.5 text-[13px] ${
                  timerCompleted ? 'text-[#30D158]' : 'text-[#8E8E93]'
                }`}
              >
                {timerCompleted
                  ? '15 min completos'
                  : timerRunning
                  ? 'Em andamento'
                  : elapsedSeconds > 0
                  ? 'Pausado'
                  : '15 min de estudo'}
              </p>
            </div>

            {!timerCompleted && (
              <button
                type="button"
                onClick={handleToggleTimer}
                className={`min-h-[44px] px-5 rounded-xl font-medium text-[15px] active:opacity-80 transition-opacity duration-150 ${
                  timerRunning
                    ? 'bg-[#1C1C1E] text-white'
                    : 'bg-[#0A84FF] text-white'
                }`}
              >
                {timerRunning ? 'Pausar' : 'Iniciar'}
              </button>
            )}
          </div>
        </section>

        {/* Video */}
        <section aria-labelledby="lesson-video-heading">
          <h2
            id="lesson-video-heading"
            className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
          >
            Vídeo
          </h2>
          <div className="ios-group">
            {lesson.video_id && (
              <div className="w-full aspect-video bg-black">
                <iframe
                  src={buildYouTubeEmbedUrl(lesson.video_id)}
                  title={lesson.video_title || lesson.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}

            <form onSubmit={handleSaveVideo} noValidate className="p-4 space-y-3">
              <div className="rounded-xl bg-[#1C1C1E] px-4 py-1">
                <label htmlFor="youtube-link-input" className="sr-only">
                  Colar link do YouTube
                </label>
                <input
                  id="youtube-link-input"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Colar link do YouTube"
                  value={videoInput}
                  onChange={(e) => {
                    setVideoInput(e.target.value);
                    if (videoError) setVideoError(null);
                    if (videoSaved) setVideoSaved(false);
                  }}
                  disabled={savingVideo}
                  className="w-full min-h-[48px] text-[17px] text-white placeholder:text-[#8E8E93]"
                />
              </div>

              {videoError && (
                <p role="alert" className="text-[14px] text-[#FF453A] px-1">
                  {videoError}
                </p>
              )}

              {videoSaved && (
                <p role="status" className="text-[14px] text-[#30D158] px-1">
                  Vídeo salvo.
                </p>
              )}

              <button
                type="submit"
                disabled={savingVideo || !videoInput.trim()}
                className="w-full min-h-[44px] rounded-xl bg-[#1C1C1E] text-[#0A84FF] font-medium text-[15px] active:opacity-80 disabled:text-[#8E8E93]"
              >
                {savingVideo
                  ? 'Salvando...'
                  : lesson.video_id
                  ? 'Trocar vídeo'
                  : 'Salvar vídeo'}
              </button>
            </form>
          </div>
        </section>

        {/* Resumo */}
        <section aria-labelledby="lesson-summary-heading">
          <h2
            id="lesson-summary-heading"
            className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
          >
            Resumo
          </h2>
          <div className="ios-group p-4">
            {lesson.summary_md && lesson.summary_md.trim().length > 0 ? (
              <div>{renderSummaryLines(lesson.summary_md)}</div>
            ) : (
              <p className="text-[15px] text-[#8E8E93]">
                Resumo ainda não gerado
              </p>
            )}
          </div>
        </section>

        {/* Atividade dinamica (quando existir) */}
        {hasDynamicActivity && (
          <DynamicActivityBlock
            activity={lesson.dynamic_activity as Record<string, unknown>}
          />
        )}

        {/* Conclusao da aula */}
        <section aria-label="Conclusão da aula" className="pt-2 space-y-3">
          {isLessonDone ? (
            <div className="ios-group">
              <div className="ios-row justify-center gap-2 text-[#30D158] font-medium">
                <svg
                  className="h-5 w-5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 13l4.5 4.5L19 7.5"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Aula concluída</span>
              </div>
            </div>
          ) : (
            <>
              {completeError && (
                <p
                  role="alert"
                  className="text-[14px] text-[#FF453A] text-center"
                >
                  {completeError}
                </p>
              )}

              <button
                type="button"
                disabled={!timerCompleted || completing}
                onClick={() => void handleCompleteLesson()}
                className="w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93]"
              >
                {completing ? 'Concluindo...' : 'Concluir aula'}
              </button>

              {!timerCompleted && (
                <p className="text-center text-[13px] text-[#8E8E93]">
                  Disponível ao completar os 15 min de foco.
                </p>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={completing}
                  onClick={() => void handleCompleteLesson()}
                  className="min-h-[44px] px-4 text-[15px] text-[#0A84FF] active:opacity-70 disabled:text-[#8E8E93]"
                >
                  Marcar como já estudada
                </button>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
