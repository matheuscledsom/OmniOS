import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { buildDueQueue } from '../lib/fsrs';
import {
  computeLevelProgress,
  computeTotalSubjectXp,
  EVIDENCE_XP_REWARD,
  getClassAttributeKey,
  getEvidenceAttributeBoost,
  normalizeAttributes,
} from '../lib/progression';
import { DisciplinesTab } from './DisciplinesTab';
import { NewFlashcardSheet } from './NewFlashcardSheet';
import { ReviewSession } from './ReviewSession';
import { ReviewTab } from './ReviewTab';
import type {
  AvaAssessment,
  AvaLesson,
  Flashcard,
  HunterClass,
  HunterProfile,
  Subject,
} from '../types/omni';

type TabId = 'hoje' | 'disciplinas' | 'revisao' | 'perfil';

interface MainDashboardProps {
  userId: string;
  profile: HunterProfile;
  subjects: Subject[];
  onProfileChange: (profile: HunterProfile) => void;
  onSubjectsChange: (subjects: Subject[]) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function formatClassName(hunterClass: HunterClass): string {
  if (hunterClass === 'Estudioso') return 'Estudioso (+INT)';
  if (hunterClass === 'Praticante') return 'Praticante (+AGI)';
  return 'Resiliente (+VIT)';
}

function TodayIcon({ active }: { active: boolean }) {
  return (
    <svg
      className={`h-6 w-6 ${active ? 'text-[#0A84FF]' : 'text-[#8E8E93]'}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 7.5v4.8l3.2 1.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DisciplinesIcon({ active }: { active: boolean }) {
  return (
    <svg
      className={`h-6 w-6 ${active ? 'text-[#0A84FF]' : 'text-[#8E8E93]'}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 6.5A2.5 2.5 0 0 1 7.5 4H19v15.5H7.5A2.5 2.5 0 0 0 5 22V6.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M5 19.5A2.5 2.5 0 0 1 7.5 17H19"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ReviewIcon({ active }: { active: boolean }) {
  return (
    <svg
      className={`h-6 w-6 ${active ? 'text-[#0A84FF]' : 'text-[#8E8E93]'}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 4.5V9H15"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  return (
    <svg
      className={`h-6 w-6 ${active ? 'text-[#0A84FF]' : 'text-[#8E8E93]'}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.5 19.2c1.2-3 3.7-4.7 6.5-4.7s5.3 1.7 6.5 4.7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MainDashboard({
  userId,
  profile,
  subjects,
  onProfileChange,
  onSubjectsChange,
}: MainDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>('hoje');
  const [evidenceCount, setEvidenceCount] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [flashcardsLoading, setFlashcardsLoading] = useState(true);
  const [flashcardsError, setFlashcardsError] = useState(false);
  const [flashcardsReloadKey, setFlashcardsReloadKey] = useState(0);
  const [dueReferenceNow, setDueReferenceNow] = useState(() => new Date());
  const [newCardSheetOpen, setNewCardSheetOpen] = useState(false);
  const [newCardInitialSubjectId, setNewCardInitialSubjectId] = useState<
    string | undefined
  >(undefined);
  const [sessionQueue, setSessionQueue] = useState<Flashcard[] | null>(null);

  const [avaLessons, setAvaLessons] = useState<AvaLesson[]>([]);
  const [avaAssessments, setAvaAssessments] = useState<AvaAssessment[]>([]);
  const [avaLoading, setAvaLoading] = useState(true);
  const [avaError, setAvaError] = useState(false);
  const [avaReloadKey, setAvaReloadKey] = useState(0);

  const focusSubject =
    subjects.length > 0 ? subjects[evidenceCount % subjects.length] : null;

  const dueSummary = useMemo(
    () => buildDueQueue(flashcards, userId, dueReferenceNow),
    [flashcards, userId, dueReferenceNow]
  );

  const totalGlobalXp = computeTotalSubjectXp(subjects);
  const globalProgress = computeLevelProgress(totalGlobalXp);
  const normalizedAttributes = normalizeAttributes(profile.attributes);

  const attributes = [
    { label: 'INT', value: normalizedAttributes.INT },
    { label: 'AGI', value: normalizedAttributes.AGI },
    { label: 'VIT', value: normalizedAttributes.VIT },
    { label: 'PER', value: normalizedAttributes.PER },
    { label: 'DIS', value: normalizedAttributes.DIS },
    { label: 'RET', value: normalizedAttributes.RET },
  ];

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    supabase
      .from('study_evidences')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .then(({ count }) => {
        if (!cancelled && typeof count === 'number') {
          setEvidenceCount(count);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    async function loadFlashcards() {
      if (!supabase) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!cancelled) {
          setFlashcardsLoading(false);
          setFlashcardsError(true);
        }
        return;
      }

      setFlashcardsLoading(true);
      setFlashcardsError(false);

      try {
        const { data, error } = await supabase
          .from('flashcards_fsrs')
          .select('*')
          .eq('user_id', userId);

        if (cancelled) return;

        if (error) {
          setFlashcardsError(true);
        } else {
          setFlashcards((data as Flashcard[] | null) ?? []);
          setDueReferenceNow(new Date());
        }
      } catch {
        if (!cancelled) setFlashcardsError(true);
      } finally {
        if (!cancelled) setFlashcardsLoading(false);
      }
    }

    void loadFlashcards();

    return () => {
      cancelled = true;
    };
  }, [userId, flashcardsReloadKey]);

  const handleCardCreated = useCallback((card: Flashcard) => {
    setFlashcards((prev) => [...prev, card]);
    setDueReferenceNow(new Date());
  }, []);

  const handleCardUpdated = useCallback((updated: Flashcard) => {
    setFlashcards((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, []);

  const handleCloseNewCardSheet = useCallback(() => {
    setNewCardSheetOpen(false);
  }, []);

  const handleCloseSession = useCallback(() => {
    setSessionQueue(null);
    setDueReferenceNow(new Date());
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    async function loadAvaData() {
      if (!supabase) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!cancelled) {
          setAvaLoading(false);
          setAvaError(true);
        }
        return;
      }

      setAvaLoading(true);
      setAvaError(false);

      try {
        const [lessonsRes, assessmentsRes] = await Promise.all([
          supabase
            .from('ava_lessons')
            .select('*')
            .eq('user_id', userId)
            .order('order_index', { ascending: true }),
          supabase
            .from('ava_assessments')
            .select('*')
            .eq('user_id', userId),
        ]);

        if (cancelled) return;

        if (lessonsRes.error || assessmentsRes.error) {
          setAvaError(true);
        } else {
          setAvaLessons((lessonsRes.data as AvaLesson[] | null) ?? []);
          setAvaAssessments(
            (assessmentsRes.data as AvaAssessment[] | null) ?? []
          );
        }
      } catch {
        if (!cancelled) setAvaError(true);
      } finally {
        if (!cancelled) setAvaLoading(false);
      }
    }

    void loadAvaData();

    return () => {
      cancelled = true;
    };
  }, [userId, avaReloadKey]);

  const handleSubjectAdded = useCallback(
    (newSubject: Subject) => {
      const merged = subjects.some((s) => s.id === newSubject.id)
        ? subjects
        : [...subjects, newSubject].sort((a, b) =>
            a.name.localeCompare(b.name, 'pt-BR')
          );
      onSubjectsChange(merged);
    },
    [subjects, onSubjectsChange]
  );

  const handleAvaLessonsAdded = useCallback((added: AvaLesson[]) => {
    setAvaLessons((prev) => {
      const existingIds = new Set(prev.map((item) => item.id));
      const uniqueNew = added.filter((item) => !existingIds.has(item.id));
      return [...prev, ...uniqueNew];
    });
  }, []);

  const handleAvaLessonUpdated = useCallback((updated: AvaLesson) => {
    setAvaLessons((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    const timer = window.setTimeout(() => {
      noteInputRef.current?.focus();
    }, 60);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        setSheetOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sheetOpen, submitting]);

  function openSheet() {
    setNote('');
    setSheetError(null);
    setSheetOpen(true);
  }

  function closeSheet() {
    if (submitting) return;
    setSheetOpen(false);
    setSheetError(null);
  }

  async function handleCompleteEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!focusSubject || submitting || !supabase) return;

    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setSheetError('Escreva brevemente o que você fez.');
      return;
    }

    setSubmitting(true);
    setSheetError(null);

    try {
      const classAttrKey = getClassAttributeKey(profile.hunter_class);
      const attributeBoost = getEvidenceAttributeBoost(profile.hunter_class);

      const nextSubjectXp =
        (Number(focusSubject.subject_xp) || 0) + EVIDENCE_XP_REWARD;
      const nextSubjectProgress = computeLevelProgress(nextSubjectXp);

      const { error: insertError } = await supabase
        .from('study_evidences')
        .insert({
          user_id: userId,
          subject_id: focusSubject.id,
          evidence_type: 'exercicio',
          xp_granted: EVIDENCE_XP_REWARD,
          attribute_boost: attributeBoost,
          notes: trimmedNote,
        });

      if (insertError) {
        setSheetError('Não foi possível salvar. Tente de novo.');
        return;
      }

      const subjectUpdateRes = await supabase
        .from('subjects')
        .update({
          subject_xp: nextSubjectXp,
          subject_level: nextSubjectProgress.level,
          current_rank: nextSubjectProgress.rank,
        })
        .eq('id', focusSubject.id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      if (subjectUpdateRes.error) {
        setSheetError('Não foi possível atualizar a matéria. Tente de novo.');
        return;
      }

      const updatedSubject: Subject = (subjectUpdateRes.data as Subject) ?? {
        ...focusSubject,
        subject_xp: nextSubjectXp,
        subject_level: nextSubjectProgress.level,
        current_rank: nextSubjectProgress.rank,
      };

      const nextSubjects = subjects.map((item) =>
        item.id === updatedSubject.id ? updatedSubject : item
      );

      const nextGlobalXp = computeTotalSubjectXp(nextSubjects);
      const nextGlobalProgress = computeLevelProgress(nextGlobalXp);
      const nextAttributes = {
        ...normalizedAttributes,
        [classAttrKey]: normalizedAttributes[classAttrKey] + 1,
      };

      const profileUpdateRes = await supabase
        .from('hunter_profiles')
        .update({
          global_level: nextGlobalProgress.level,
          attributes: nextAttributes,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      const updatedProfile: HunterProfile =
        (profileUpdateRes.data as HunterProfile | null) ?? {
          ...profile,
          global_level: nextGlobalProgress.level,
          attributes: nextAttributes,
        };

      onSubjectsChange(nextSubjects);
      onProfileChange(updatedProfile);
      setEvidenceCount((prev) => prev + 1);
      setNote('');
      setSheetOpen(false);
    } catch {
      setSheetError('Não foi possível salvar. Tente de novo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    if (signingOut || !supabase) return;
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
    } finally {
      setSigningOut(false);
    }
  }

  const tabs: { id: TabId; label: string }[] = [
    { id: 'hoje', label: 'Hoje' },
    { id: 'disciplinas', label: 'Disciplinas' },
    { id: 'revisao', label: 'Revisão' },
    { id: 'perfil', label: 'Perfil' },
  ];

  return (
    <div className="min-h-dvh w-full bg-black text-white flex flex-col">
      {/* Cabecalho fixo .ios-blur */}
      <header
        className="fixed top-0 inset-x-0 z-30 ios-blur safe-pt"
        style={{ borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0 }}
      >
        <div className="w-full max-w-[600px] mx-auto px-4 pt-3.5 pb-3">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-white truncate">
              {getGreeting()}, {profile.display_name}
            </h1>
          </div>
          <div className="mt-0.5 flex items-center justify-between text-[13px] text-[#8E8E93]">
            <span>
              Nível {globalProgress.level} · Rank {globalProgress.rank}
            </span>
            <span className="tabular-nums">
              {globalProgress.currentLevelXp} / {globalProgress.requiredXp} XP
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-700 ease-out"
              style={{ width: `${globalProgress.percent}%` }}
            />
          </div>
        </div>
      </header>

      {/* Area principal com espaco seguro para cabecalho e tab bar */}
      <main
        className="flex-1 w-full max-w-[600px] mx-auto px-4"
        style={{
          paddingTop: 'calc(112px + env(safe-area-inset-top))',
          paddingBottom: 'calc(96px + env(safe-area-inset-bottom))',
        }}
      >
        {activeTab === 'hoje' && (
          <div className="space-y-7 animate-omni-fade">
            {/* Foco de Agora */}
            <section aria-labelledby="focus-heading">
              <h2
                id="focus-heading"
                className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
              >
                Foco de Agora
              </h2>
              <div className="ios-group p-4">
                {focusSubject ? (
                  <>
                    <p className="text-[13px] text-[#8E8E93]">Próxima missão</p>
                    <p className="mt-1 text-[20px] font-medium leading-snug text-white">
                      25 min de {focusSubject.name}
                    </p>
                    <button
                      type="button"
                      onClick={openSheet}
                      className="mt-4 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150"
                    >
                      Registrar evidência
                    </button>
                  </>
                ) : (
                  <p className="text-[15px] text-[#8E8E93]">
                    Nenhuma matéria cadastrada no momento.
                  </p>
                )}
              </div>
            </section>

            {/* Aviso unico de cartoes para revisar na aba Hoje (some se for 0) */}
            {dueSummary.queue.length > 0 && (
              <section aria-label="Cartões para revisar">
                <div className="ios-group">
                  <button
                    type="button"
                    onClick={() => {
                      setDueReferenceNow(new Date());
                      setActiveTab('revisao');
                    }}
                    className="ios-row w-full text-left active:bg-white/[0.04]"
                  >
                    <span className="text-white">
                      {dueSummary.queue.length === 1
                        ? '1 cartão para revisar'
                        : `${dueSummary.queue.length} cartões para revisar`}
                    </span>
                    <svg
                      className="h-4 w-4 shrink-0 text-[#8E8E93]"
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
                  </button>
                </div>
              </section>
            )}

            {/* Lista de Materias */}
            <section aria-labelledby="subjects-heading">
              <h2
                id="subjects-heading"
                className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
              >
                Matérias
              </h2>
              <div className="ios-group">
                {subjects.map((subject) => {
                  const subProgress = computeLevelProgress(subject.subject_xp);
                  return (
                    <div
                      key={subject.id}
                      className="ios-row flex-col items-stretch justify-center py-3 gap-2"
                    >
                      <div className="flex items-baseline justify-between gap-3 min-w-0">
                        <span className="min-w-0 text-[17px] text-white truncate">
                          {subject.name}
                        </span>
                        <span className="shrink-0 text-[13px] text-[#8E8E93] tabular-nums">
                          Rank {subProgress.rank} · Nv {subProgress.level}
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-700 ease-out"
                          style={{ width: `${subProgress.percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Barra compacta com os 6 atributos */}
            <section aria-labelledby="attributes-heading">
              <h2
                id="attributes-heading"
                className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
              >
                Atributos
              </h2>
              <div className="ios-group py-3 px-2">
                <div className="grid grid-cols-6 text-center">
                  {attributes.map((attr) => (
                    <div
                      key={attr.label}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <span className="text-[11px] font-medium tracking-wide text-[#8E8E93]">
                        {attr.label}
                      </span>
                      <span className="text-[17px] font-medium text-white tabular-nums">
                        {attr.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'disciplinas' && (
          <DisciplinesTab
            userId={userId}
            profile={profile}
            subjects={subjects}
            lessons={avaLessons}
            assessments={avaAssessments}
            loading={avaLoading}
            loadError={avaError}
            onRetryLoad={() => setAvaReloadKey((prev) => prev + 1)}
            onSubjectAdded={handleSubjectAdded}
            onLessonsAdded={handleAvaLessonsAdded}
            onLessonUpdated={handleAvaLessonUpdated}
            onSubjectsChange={onSubjectsChange}
            onProfileChange={onProfileChange}
          />
        )}

        {activeTab === 'revisao' && (
          <ReviewTab
            loading={flashcardsLoading}
            loadError={flashcardsError}
            totalCardsCount={flashcards.length}
            dueQueue={dueSummary.queue}
            dueBySubject={dueSummary.dueBySubject}
            subjects={subjects}
            onRetryLoad={() => setFlashcardsReloadKey((prev) => prev + 1)}
            onStartSession={(cards) => {
              if (cards.length > 0) setSessionQueue(cards);
            }}
            onOpenNewCard={(subjectId) => {
              setNewCardInitialSubjectId(subjectId);
              setNewCardSheetOpen(true);
            }}
          />
        )}

        {activeTab === 'perfil' && (
          <div className="space-y-7 animate-omni-fade">
            <section aria-labelledby="profile-info-heading">
              <h2
                id="profile-info-heading"
                className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
              >
                Caçador
              </h2>
              <div className="ios-group">
                <div className="ios-row">
                  <span className="text-white">Nome</span>
                  <span className="text-[#8E8E93] truncate max-w-[60%] text-right">
                    {profile.display_name}
                  </span>
                </div>
                <div className="ios-row">
                  <span className="text-white">Classe</span>
                  <span className="text-[#8E8E93]">
                    {formatClassName(profile.hunter_class)}
                  </span>
                </div>
                <div className="ios-row">
                  <span className="text-white">Meta semanal</span>
                  <span className="text-[#8E8E93] tabular-nums">
                    {profile.weekly_hours_target}h / semana
                  </span>
                </div>
              </div>
            </section>

            <section aria-label="Sessão">
              <div className="ios-group">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="ios-row w-full justify-center text-[#FF453A] font-medium active:bg-white/[0.04] disabled:opacity-50"
                >
                  {signingOut ? 'Saindo...' : 'Sair'}
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Tab Bar fixa .ios-blur */}
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 inset-x-0 z-30 ios-blur safe-pb"
        style={{ borderBottomWidth: 0, borderLeftWidth: 0, borderRightWidth: 0 }}
      >
        <div className="w-full max-w-[600px] mx-auto grid grid-cols-4 px-2 py-1">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'hoje' || tab.id === 'revisao') {
                    setDueReferenceNow(new Date());
                  }
                  setActiveTab(tab.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className="min-h-[48px] min-w-[48px] flex flex-col items-center justify-center gap-0.5 rounded-lg active:opacity-70"
              >
                {tab.id === 'hoje' && <TodayIcon active={isActive} />}
                {tab.id === 'disciplinas' && <DisciplinesIcon active={isActive} />}
                {tab.id === 'revisao' && <ReviewIcon active={isActive} />}
                {tab.id === 'perfil' && <ProfileIcon active={isActive} />}
                <span
                  className={`text-[11px] font-medium ${
                    isActive ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Sheet inferior de Registrar evidencia */}
      {sheetOpen && focusSubject && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
          onClick={closeSheet}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="evidence-sheet-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[600px] rounded-t-2xl bg-[#111113] border-t border-white/[0.08] px-5 pt-4 animate-omni-sheet"
            style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}
          >
            <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-white/20" />

            <div className="flex items-center justify-between mb-4">
              <h3
                id="evidence-sheet-title"
                className="text-[18px] font-semibold text-white"
              >
                Registrar evidência
              </h3>
              <button
                type="button"
                onClick={closeSheet}
                disabled={submitting}
                className="min-h-[44px] px-2 text-[17px] text-[#0A84FF] active:opacity-70 disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>

            <p className="mb-4 text-[14px] text-[#8E8E93]">
              {focusSubject.name} · +{EVIDENCE_XP_REWARD} XP
            </p>

            <form onSubmit={handleCompleteEvidence}>
              <div className="rounded-xl bg-[#1C1C1E] px-4 py-1">
                <label htmlFor="evidence-note" className="sr-only">
                  O que você fez?
                </label>
                <input
                  ref={noteInputRef}
                  id="evidence-note"
                  type="text"
                  placeholder="O que você fez?"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={submitting}
                  className="w-full min-h-[48px] text-[17px] text-white placeholder:text-[#8E8E93]"
                />
              </div>

              {sheetError && (
                <p
                  role="alert"
                  className="mt-3 text-[14px] text-[#FF453A] px-1"
                >
                  {sheetError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || !note.trim()}
                className="mt-4 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93]"
              >
                {submitting ? 'Salvando...' : 'Concluir'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Sheet inferior de Novo cartao */}
      <NewFlashcardSheet
        open={newCardSheetOpen}
        userId={userId}
        subjects={subjects}
        initialSubjectId={newCardInitialSubjectId}
        onClose={handleCloseNewCardSheet}
        onCreated={handleCardCreated}
      />

      {/* Sessao de revisao FSRS em tela cheia */}
      {sessionQueue && sessionQueue.length > 0 && (
        <ReviewSession
          userId={userId}
          queue={sessionQueue}
          profile={profile}
          subjects={subjects}
          onCardUpdated={handleCardUpdated}
          onProfileChange={onProfileChange}
          onSubjectsChange={onSubjectsChange}
          onClose={handleCloseSession}
        />
      )}
    </div>
  );
}
