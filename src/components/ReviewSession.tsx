import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  fsrsCardToDbUpdate,
  MAX_SESSION_XP,
  previewFlashcardRatings,
  recordDailyReview,
  XP_PER_FLASHCARD,
  type RatingPreviewOption,
} from '../lib/fsrs';
import {
  computeLevelProgress,
  computeTotalSubjectXp,
  normalizeAttributes,
} from '../lib/progression';
import type { Flashcard, HunterProfile, Subject } from '../types/omni';

interface ReviewSessionProps {
  userId: string;
  queue: Flashcard[];
  profile: HunterProfile;
  subjects: Subject[];
  onCardUpdated: (card: Flashcard) => void;
  onProfileChange: (profile: HunterProfile) => void;
  onSubjectsChange: (subjects: Subject[]) => void;
  onClose: () => void;
}

interface SessionTally {
  totalEvaluated: number;
  totalXp: number;
  countBySubject: Record<string, number>;
  xpBySubject: Record<string, number>;
}

const EMPTY_TALLY: SessionTally = {
  totalEvaluated: 0,
  totalXp: 0,
  countBySubject: {},
  xpBySubject: {},
};

export function ReviewSession({
  userId,
  queue,
  profile,
  subjects,
  onCardUpdated,
  onProfileChange,
  onSubjectsChange,
  onClose,
}: ReviewSessionProps) {
  const [phase, setPhase] = useState<'studying' | 'finishing' | 'summary'>(
    'studying'
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [cardNow, setCardNow] = useState(() => new Date());
  const [ratingBusy, setRatingBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingFinishMode, setPendingFinishMode] = useState<
    'complete' | 'exit' | null
  >(null);

  const [tally, setTally] = useState<SessionTally>(EMPTY_TALLY);
  const tallyRef = useRef<SessionTally>(EMPTY_TALLY);
  const evidencesSavedRef = useRef(false);
  const updatedSubjectsRef = useRef<Record<string, Subject>>({});

  // Guarda o XP global anterior a sessao para animar a barra na tela final
  const initialGlobalXpRef = useRef<number>(computeTotalSubjectXp(subjects));
  const [animatedBarPercent, setAnimatedBarPercent] = useState<number>(
    () => computeLevelProgress(computeTotalSubjectXp(subjects)).percent
  );

  const currentCard = queue[currentIndex] ?? null;

  const subjectById = useMemo(() => {
    const map: Record<string, Subject> = {};
    for (const s of subjects) map[s.id] = s;
    return map;
  }, [subjects]);

  const ratingOptions = useMemo(() => {
    if (!currentCard) return [];
    return previewFlashcardRatings(currentCard, cardNow);
  }, [currentCard, cardNow]);

  const currentSubjectName = currentCard
    ? subjectById[currentCard.subject_id]?.name ?? ''
    : '';

  const finalizeSession = useCallback(
    async (finalTally: SessionTally, mode: 'complete' | 'exit') => {
      if (finalTally.totalEvaluated === 0) {
        onClose();
        return;
      }

      if (!supabase) {
        onClose();
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setErrorMessage('Sem conexão. Tente de novo.');
        setPendingFinishMode(mode);
        setPhase('finishing');
        return;
      }

      setPhase('finishing');
      setPendingFinishMode(mode);
      setErrorMessage(null);

      try {
        const reviewedSubjectIds = Object.keys(finalTally.countBySubject);

        // 1. Grava UMA linha em study_evidences por materia revisada (sem duplicar em retry)
        if (!evidencesSavedRef.current) {
          const evidencePayloads = reviewedSubjectIds.map((subjectId) => {
            const count = finalTally.countBySubject[subjectId] ?? 0;
            const xp = finalTally.xpBySubject[subjectId] ?? 0;
            return {
              user_id: userId,
              subject_id: subjectId,
              evidence_type: 'revisao_fsrs' as const,
              xp_granted: xp,
              attribute_boost: { RET: 1 },
              notes:
                count === 1
                  ? 'Revisão: 1 cartão'
                  : `Revisão: ${count} cartões`,
            };
          });

          const { error: evidenceError } = await supabase
            .from('study_evidences')
            .insert(evidencePayloads);

          if (evidenceError) {
            setErrorMessage('Sem conexão. Tente de novo.');
            return;
          }
          evidencesSavedRef.current = true;
        }

        // 2. Atualiza subject_xp, subject_level e current_rank de cada materia revisada
        for (const subjectId of reviewedSubjectIds) {
          if (updatedSubjectsRef.current[subjectId]) continue;
          const existing = subjectById[subjectId];
          const xpAdded = finalTally.xpBySubject[subjectId] ?? 0;
          if (!existing || xpAdded <= 0) continue;

          const nextSubjectXp = (Number(existing.subject_xp) || 0) + xpAdded;
          const nextSubProgress = computeLevelProgress(nextSubjectXp);

          const { data: updatedRow, error: subjectError } = await supabase
            .from('subjects')
            .update({
              subject_xp: nextSubjectXp,
              subject_level: nextSubProgress.level,
              current_rank: nextSubProgress.rank,
            })
            .eq('id', existing.id)
            .eq('user_id', userId)
            .select()
            .maybeSingle();

          if (subjectError) {
            setErrorMessage('Sem conexão. Tente de novo.');
            return;
          }

          updatedSubjectsRef.current[existing.id] =
            (updatedRow as Subject | null) ?? {
              ...existing,
              subject_xp: nextSubjectXp,
              subject_level: nextSubProgress.level,
              current_rank: nextSubProgress.rank,
            };
        }

        const nextSubjects = subjects.map(
          (item) => updatedSubjectsRef.current[item.id] ?? item
        );

        // 3. Soma +1 em RET dentro de attributes e recalcula global_level
        const nextGlobalXp = computeTotalSubjectXp(nextSubjects);
        const nextGlobalProgress = computeLevelProgress(nextGlobalXp);
        const currentAttrs = normalizeAttributes(profile.attributes);
        const nextAttributes = {
          ...currentAttrs,
          RET: currentAttrs.RET + 1,
        };

        const { data: updatedProfileRow } = await supabase
          .from('hunter_profiles')
          .update({
            global_level: nextGlobalProgress.level,
            attributes: nextAttributes,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId)
          .select()
          .maybeSingle();

        const nextProfile: HunterProfile =
          (updatedProfileRow as HunterProfile | null) ?? {
            ...profile,
            global_level: nextGlobalProgress.level,
            attributes: nextAttributes,
          };

        onSubjectsChange(nextSubjects);
        onProfileChange(nextProfile);
        setPendingFinishMode(null);

        if (mode === 'exit') {
          onClose();
        } else {
          const startProgress = computeLevelProgress(initialGlobalXpRef.current);
          setAnimatedBarPercent(startProgress.percent);
          setPhase('summary');
          window.setTimeout(() => {
            setAnimatedBarPercent(nextGlobalProgress.percent);
          }, 90);
        }
      } catch {
        setErrorMessage('Sem conexão. Tente de novo.');
      }
    },
    [
      userId,
      subjectById,
      subjects,
      profile,
      onSubjectsChange,
      onProfileChange,
      onClose,
    ]
  );

  const handleRate = useCallback(
    async (option: RatingPreviewOption) => {
      if (!currentCard || ratingBusy || phase !== 'studying' || !supabase) {
        return;
      }

      setErrorMessage(null);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setErrorMessage('Sem conexão. Tente de novo.');
        return;
      }

      setRatingBusy(true);

      try {
        const dbUpdate = fsrsCardToDbUpdate(option.nextCard);
        const { error } = await supabase
          .from('flashcards_fsrs')
          .update(dbUpdate)
          .eq('id', currentCard.id)
          .eq('user_id', userId);

        if (error) {
          setErrorMessage('Sem conexão. Tente de novo.');
          return;
        }

        recordDailyReview(userId, currentCard.state === 0);
        onCardUpdated({
          ...currentCard,
          ...dbUpdate,
        });

        const prev = tallyRef.current;
        const xpRemaining = Math.max(0, MAX_SESSION_XP - prev.totalXp);
        const xpAwarded = Math.min(XP_PER_FLASHCARD, xpRemaining);
        const subId = currentCard.subject_id;

        const nextTally: SessionTally = {
          totalEvaluated: prev.totalEvaluated + 1,
          totalXp: prev.totalXp + xpAwarded,
          countBySubject: {
            ...prev.countBySubject,
            [subId]: (prev.countBySubject[subId] ?? 0) + 1,
          },
          xpBySubject: {
            ...prev.xpBySubject,
            [subId]: (prev.xpBySubject[subId] ?? 0) + xpAwarded,
          },
        };

        tallyRef.current = nextTally;
        setTally(nextTally);

        const nextIndex = currentIndex + 1;
        if (nextIndex >= queue.length) {
          await finalizeSession(nextTally, 'complete');
        } else {
          setCurrentIndex(nextIndex);
          setRevealed(false);
          setCardNow(new Date());
        }
      } catch {
        setErrorMessage('Sem conexão. Tente de novo.');
      } finally {
        setRatingBusy(false);
      }
    },
    [
      currentCard,
      ratingBusy,
      phase,
      userId,
      onCardUpdated,
      currentIndex,
      queue.length,
      finalizeSession,
    ]
  );

  // Atalhos de teclado: Espaco revela; teclas 1 a 4 avaliam
  useEffect(() => {
    if (phase !== 'studying') return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (!revealed && (event.code === 'Space' || event.key === ' ')) {
        event.preventDefault();
        setRevealed(true);
        return;
      }

      if (revealed && !ratingBusy) {
        const indexMap: Record<string, number> = {
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
        };
        const idx = indexMap[event.key];
        if (idx !== undefined && ratingOptions[idx]) {
          event.preventDefault();
          void handleRate(ratingOptions[idx]);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, revealed, ratingBusy, ratingOptions, handleRate]);

  const progressPercent =
    phase === 'summary'
      ? 100
      : queue.length > 0
      ? (currentIndex / queue.length) * 100
      : 0;

  const finalGlobalProgress = computeLevelProgress(
    computeTotalSubjectXp(subjects)
  );

  function getRatingToneClass(tone: RatingPreviewOption['tone']): string {
    if (tone === 'red') return 'text-[#FF453A]';
    if (tone === 'blue') return 'text-[#0A84FF]';
    if (tone === 'green') return 'text-[#30D158]';
    return 'text-white';
  }

  return (
    <div className="fixed inset-0 z-40 bg-black text-white flex flex-col safe-pt safe-pb animate-omni-fade">
      {/* Barra fina de 2px no topo */}
      <div className="w-full h-[2px] bg-white/10">
        <div
          className="h-full bg-[#0A84FF] transition-[width] duration-250 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Estado de estudo */}
      {phase === 'studying' && currentCard && (
        <div className="flex-1 w-full max-w-[600px] mx-auto flex flex-col px-4 pt-2 pb-5">
          {/* Barra superior */}
          <div className="min-h-[44px] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void finalizeSession(tallyRef.current, 'exit')}
              disabled={ratingBusy}
              className="min-h-[44px] -ml-2 px-2 text-[17px] text-[#0A84FF] active:opacity-70 disabled:opacity-50"
            >
              Sair
            </button>

            <span className="min-w-0 truncate text-[13px] text-[#8E8E93] text-center">
              {currentSubjectName}
            </span>

            <span className="shrink-0 text-[13px] text-[#8E8E93] tabular-nums">
              {currentIndex + 1} / {queue.length}
            </span>
          </div>

          {/* Cartao unico no centro */}
          <div className="flex-1 flex flex-col justify-center py-6">
            <div
              role={!revealed ? 'button' : undefined}
              tabIndex={!revealed ? 0 : undefined}
              onClick={() => {
                if (!revealed) setRevealed(true);
              }}
              onKeyDown={(e) => {
                if (!revealed && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setRevealed(true);
                }
              }}
              className={`ios-group p-6 text-left transition-opacity duration-150 ${
                !revealed ? 'cursor-pointer active:opacity-90' : ''
              }`}
            >
              <p className="text-[12px] uppercase tracking-wide text-[#8E8E93]">
                Frente
              </p>
              <p className="mt-2.5 text-[20px] leading-relaxed text-white whitespace-pre-wrap break-words">
                {currentCard.front}
              </p>

              {revealed && (
                <div className="mt-6 pt-5 border-t border-white/[0.08] animate-omni-fade">
                  <p className="text-[12px] uppercase tracking-wide text-[#8E8E93]">
                    Verso
                  </p>
                  <p className="mt-2.5 text-[18px] leading-relaxed text-white whitespace-pre-wrap break-words">
                    {currentCard.back}
                  </p>
                </div>
              )}
            </div>

            {!revealed && (
              <p className="mt-4 text-center text-[13px] text-[#8E8E93]">
                Toque no cartão ou pressione Espaço para revelar
              </p>
            )}

            {errorMessage && (
              <p
                role="alert"
                className="mt-4 text-center text-[14px] text-[#FF453A]"
              >
                {errorMessage}
              </p>
            )}
          </div>

          {/* Rodape: botao revelar ou 4 opcoes de avaliacao */}
          <div className="pt-2">
            {!revealed ? (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80"
              >
                Mostrar resposta
              </button>
            ) : (
              <div>
                <div className="grid grid-cols-4 gap-2">
                  {ratingOptions.map((option) => (
                    <button
                      key={option.grade}
                      type="button"
                      disabled={ratingBusy}
                      onClick={() => void handleRate(option)}
                      className="min-h-[60px] rounded-xl bg-[#111113] px-1.5 py-2.5 flex flex-col items-center justify-center gap-0.5 active:bg-white/[0.06] disabled:opacity-50"
                    >
                      <span
                        className={`text-[15px] font-medium leading-tight ${getRatingToneClass(
                          option.tone
                        )}`}
                      >
                        {option.label}
                      </span>
                      <span className="text-[12px] text-[#8E8E93] tabular-nums">
                        {option.intervalLabel}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 hidden sm:block text-center text-[12px] text-[#8E8E93]">
                  Teclas 1 a 4 para avaliar
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Salvando ou erro de conexao ao finalizar */}
      {phase === 'finishing' && (
        <div className="flex-1 w-full max-w-[420px] mx-auto px-6 flex flex-col items-center justify-center text-center">
          {errorMessage ? (
            <div className="w-full">
              <p role="alert" className="text-[17px] text-[#FF453A]">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() =>
                  void finalizeSession(
                    tallyRef.current,
                    pendingFinishMode ?? 'complete'
                  )
                }
                className="mt-5 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={onClose}
                className="mt-3 min-h-[44px] px-4 text-[15px] text-[#8E8E93] active:opacity-70"
              >
                Fechar agora
              </button>
            </div>
          ) : (
            <p className="text-[17px] text-[#8E8E93]">Salvando sessão...</p>
          )}
        </div>
      )}

      {/* Tela final limpa (sem confete) */}
      {phase === 'summary' && (
        <div className="flex-1 w-full max-w-[480px] mx-auto px-5 py-8 flex flex-col justify-between animate-omni-fade">
          <div className="pt-8">
            <h1 className="text-[28px] leading-[1.2] font-light tracking-[-0.02em] text-white">
              Sessão concluída
            </h1>

            <div className="mt-7 ios-group">
              <div className="ios-row">
                <span className="text-white">Cartões revisados</span>
                <span className="text-[#8E8E93] tabular-nums">
                  {tally.totalEvaluated}
                </span>
              </div>
              <div className="ios-row">
                <span className="text-white">XP ganho</span>
                <span className="text-[#0A84FF] font-medium tabular-nums">
                  +{tally.totalXp} XP
                </span>
              </div>
            </div>

            <div className="mt-5 ios-group p-4">
              <div className="flex items-center justify-between text-[13px] text-[#8E8E93]">
                <span>
                  Nível {finalGlobalProgress.level} · Rank{' '}
                  {finalGlobalProgress.rank}
                </span>
                <span className="tabular-nums">
                  {finalGlobalProgress.currentLevelXp} /{' '}
                  {finalGlobalProgress.requiredXp} XP
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-700 ease-out"
                  style={{ width: `${animatedBarPercent}%` }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80"
          >
            Concluir
          </button>
        </div>
      )}
    </div>
  );
}
