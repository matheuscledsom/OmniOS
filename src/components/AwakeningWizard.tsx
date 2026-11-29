import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { getInitialAttributes } from '../lib/progression';
import type {
  HunterClass,
  HunterProfile,
  Subject,
  WeeklyGoalHours,
} from '../types/omni';

interface AwakeningWizardProps {
  userId: string;
  onComplete: (profile: HunterProfile, subjects: Subject[]) => void;
}

type SubjectOptionKey = 'enem-2027' | 'ads' | 'ingles' | 'filosofia';

interface GoalOption {
  hours: WeeklyGoalHours;
  label: string;
}

interface SubjectOption {
  key: SubjectOptionKey;
  name: string;
  targetGoal: string;
}

interface ClassOption {
  id: HunterClass;
  title: string;
  bonus: string;
}

const GOAL_OPTIONS: GoalOption[] = [
  { hours: 10, label: '10h / semana' },
  { hours: 14, label: '14h / semana — Rotina Padrão' },
  { hours: 20, label: '20h / semana — Intensivo' },
];

const SUBJECT_OPTIONS: SubjectOption[] = [
  {
    key: 'enem-2027',
    name: 'ENEM 2027 (Ciência da Computação)',
    targetGoal: 'ENEM 2027 — Ciência da Computação (UFAL/IFAL)',
  },
  {
    key: 'ads',
    name: 'ADS (Algoritmos & Dev)',
    targetGoal: 'ADS — Algoritmos, Estruturas de Dados e Desenvolvimento',
  },
  {
    key: 'ingles',
    name: 'Inglês (Leitura & Fala)',
    targetGoal: 'Inglês — Leitura técnica e conversação',
  },
  {
    key: 'filosofia',
    name: 'Filosofia',
    targetGoal: 'Filosofia — Repertório crítico e argumentação',
  },
];

const CLASS_OPTIONS: ClassOption[] = [
  { id: 'Estudioso', title: 'Estudioso', bonus: '+INT' },
  { id: 'Praticante', title: 'Praticante', bonus: '+AGI' },
  { id: 'Resiliente', title: 'Resiliente', bonus: '+VIT' },
];

function BlueCheckmark() {
  return (
    <svg
      className="h-5 w-5 shrink-0 text-[#0A84FF]"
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
  );
}

export function AwakeningWizard({ userId, onComplete }: AwakeningWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');

  const [displayName, setDisplayName] = useState('');
  const [weeklyHoursTarget, setWeeklyHoursTarget] = useState<WeeklyGoalHours>(14);
  const [selectedSubjects, setSelectedSubjects] = useState<
    Record<SubjectOptionKey, boolean>
  >({
    'enem-2027': false,
    ads: false,
    ingles: false,
    filosofia: false,
  });
  const [hunterClass, setHunterClass] = useState<HunterClass | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const trimmedName = displayName.trim();
  const isStep1Valid = trimmedName.length >= 2 && trimmedName.length <= 20;
  const selectedSubjectOptions = SUBJECT_OPTIONS.filter(
    (item) => selectedSubjects[item.key]
  );
  const isStep2Valid = selectedSubjectOptions.length >= 1;
  const isStep3Valid = hunterClass !== null;

  const isCurrentStepValid =
    step === 1 ? isStep1Valid : step === 2 ? isStep2Valid : isStep3Valid;

  const progressPercent = (step / 3) * 100;

  function goNext() {
    if (!isCurrentStepValid || saving) return;
    setErrorMessage(null);
    setDirection('forward');
    if (step === 1) setStep(2);
    else if (step === 2) setStep(3);
  }

  function goBack() {
    if (saving || step === 1) return;
    setErrorMessage(null);
    setDirection('backward');
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
  }

  function toggleSubject(key: SubjectOptionKey) {
    setSelectedSubjects((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  async function handleFinish() {
    if (!isStep1Valid || !isStep2Valid || !hunterClass || saving || !supabase) {
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    try {
      // 1. Verifica se o usuario ja possui materias cadastradas (nao duplica em retry)
      const existingSubjectsRes = await supabase
        .from('subjects')
        .select('*')
        .eq('user_id', userId)
        .order('name', { ascending: true });

      if (existingSubjectsRes.error) {
        setErrorMessage('Não foi possível salvar. Tente de novo.');
        return;
      }

      let savedSubjects = (existingSubjectsRes.data as Subject[] | null) ?? [];

      if (savedSubjects.length === 0) {
        const subjectPayloads = selectedSubjectOptions.map((item) => ({
          user_id: userId,
          name: item.name,
          target_goal: item.targetGoal,
          current_rank: 'E' as const,
          subject_xp: 0,
          subject_level: 1,
        }));

        const insertedSubjectsRes = await supabase
          .from('subjects')
          .insert(subjectPayloads)
          .select();

        if (insertedSubjectsRes.error) {
          setErrorMessage('Não foi possível salvar. Tente de novo.');
          return;
        }

        savedSubjects = (insertedSubjectsRes.data as Subject[] | null) ?? [];
      }

      // 2. Grava hunter_profiles POR ULTIMO para que nova tentativa nao duplique nada
      const profilePayload = {
        user_id: userId,
        display_name: trimmedName,
        hunter_class: hunterClass,
        global_level: 1,
        weekly_hours_target: weeklyHoursTarget,
        attributes: getInitialAttributes(hunterClass),
        updated_at: new Date().toISOString(),
      };

      const existingProfileRes = await supabase
        .from('hunter_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (existingProfileRes.error) {
        setErrorMessage('Não foi possível salvar. Tente de novo.');
        return;
      }

      const profileRes = existingProfileRes.data
        ? await supabase
            .from('hunter_profiles')
            .update(profilePayload)
            .eq('user_id', userId)
            .select()
            .maybeSingle()
        : await supabase
            .from('hunter_profiles')
            .insert(profilePayload)
            .select()
            .maybeSingle();

      if (profileRes.error || !profileRes.data) {
        setErrorMessage('Não foi possível salvar. Tente de novo.');
        return;
      }

      onComplete(profileRes.data as HunterProfile, savedSubjects);
    } catch {
      setErrorMessage('Não foi possível salvar. Tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh w-full bg-black text-white flex flex-col safe-pt safe-pb">
      {/* Barra de progresso 2px no topo */}
      <div className="w-full h-[2px] bg-white/10">
        <div
          className="h-full bg-[#0A84FF] transition-[width] duration-250 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="w-full max-w-[480px] mx-auto flex-1 flex flex-col px-5 pt-4 pb-6">
        {/* Barra superior com Voltar nas etapas 2 e 3 */}
        <div className="min-h-[44px] flex items-center justify-between mb-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={goBack}
              disabled={saving}
              className="min-h-[44px] -ml-2 px-2 flex items-center gap-1 text-[17px] text-[#0A84FF] active:opacity-70 disabled:opacity-50"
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
          ) : (
            <span className="text-[13px] text-[#8E8E93]">O Despertar</span>
          )}

          <span className="text-[13px] text-[#8E8E93] tabular-nums">
            {step} de 3
          </span>
        </div>

        {/* Conteudo da etapa ativa com transicao lateral ~250ms */}
        <div
          key={step}
          className={`flex-1 ${
            direction === 'forward'
              ? 'animate-omni-forward'
              : 'animate-omni-backward'
          }`}
        >
          {step === 1 && (
            <div>
              <h1 className="text-[28px] leading-[1.2] font-light tracking-[-0.02em] text-white">
                Identidade e Tempo
              </h1>
              <p className="mt-2 text-[15px] text-[#8E8E93]">
                Escolha como quer ser chamado e sua meta semanal de estudo.
              </p>

              <div className="mt-8">
                <p className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]">
                  Nome de Caçador
                </p>
                <div className="ios-group">
                  <div className="ios-row">
                    <label htmlFor="hunter-name" className="sr-only">
                      Nome de Caçador
                    </label>
                    <input
                      id="hunter-name"
                      type="text"
                      maxLength={20}
                      placeholder="Nome de Caçador"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && isStep1Valid) {
                          e.preventDefault();
                          goNext();
                        }
                      }}
                      className="w-full py-2.5 text-[17px] text-white placeholder:text-[#8E8E93]"
                    />
                  </div>
                </div>
                <p className="px-4 mt-2 text-[13px] text-[#8E8E93]">
                  Entre 2 e 20 caracteres.
                </p>
              </div>

              <div className="mt-8">
                <p className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]">
                  Meta Semanal
                </p>
                <div className="ios-group" role="radiogroup" aria-label="Meta Semanal">
                  {GOAL_OPTIONS.map((option) => {
                    const selected = weeklyHoursTarget === option.hours;
                    return (
                      <button
                        key={option.hours}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setWeeklyHoursTarget(option.hours)}
                        className="ios-row w-full text-left py-3 gap-3 active:bg-white/[0.04]"
                      >
                        <span className="text-white">{option.label}</span>
                        {selected && <BlueCheckmark />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h1 className="text-[28px] leading-[1.2] font-light tracking-[-0.02em] text-white">
                Frentes de Conquista
              </h1>
              <p className="mt-2 text-[15px] text-[#8E8E93]">
                Ative pelo menos uma frente para montar sua rotina.
              </p>

              <div className="mt-8">
                <p className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]">
                  Matérias
                </p>
                <div className="ios-group">
                  {SUBJECT_OPTIONS.map((item) => {
                    const checked = selectedSubjects[item.key];
                    return (
                      <div key={item.key} className="ios-row py-3 gap-3">
                        <span className="min-w-0 flex-1 text-white pr-2">
                          {item.name}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          aria-label={item.name}
                          onClick={() => toggleSubject(item.key)}
                          className={`relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full transition-colors duration-200 ${
                            checked ? 'bg-[#30D158]' : 'bg-[#39393D]'
                          }`}
                        >
                          <span
                            className={`inline-block h-[27px] w-[27px] rounded-full bg-white transition-transform duration-200 ${
                              checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h1 className="text-[28px] leading-[1.2] font-light tracking-[-0.02em] text-white">
                Classe Inicial
              </h1>
              <p className="mt-2 text-[15px] text-[#8E8E93]">
                Define seu bônus inicial de atributo ao começar.
              </p>

              <div className="mt-8">
                <p className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]">
                  Escolha uma classe
                </p>
                <div className="ios-group" role="radiogroup" aria-label="Classe Inicial">
                  {CLASS_OPTIONS.map((option) => {
                    const selected = hunterClass === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={saving}
                        onClick={() => setHunterClass(option.id)}
                        className="ios-row w-full text-left py-3 gap-3 active:bg-white/[0.04]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-white">{option.title}</span>
                          <span className="text-[15px] text-[#8E8E93]">
                            ({option.bonus})
                          </span>
                        </div>
                        {selected && <BlueCheckmark />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodape com erro e botao principal */}
        <div className="pt-6">
          {errorMessage && (
            <p
              role="alert"
              className="mb-3 text-[14px] text-[#FF453A] text-center"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            disabled={!isCurrentStepValid || saving}
            onClick={step < 3 ? goNext : handleFinish}
            className="w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] flex items-center justify-center gap-2 transition-opacity duration-150 active:opacity-80 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93] disabled:opacity-100"
          >
            {saving && (
              <svg
                className="h-4 w-4 animate-spin text-white"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  stroke="currentColor"
                  strokeOpacity="0.25"
                  strokeWidth="2.5"
                />
                <path
                  d="M21 12a9 9 0 0 0-9-9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <span>{step < 3 ? 'Continuar' : 'Iniciar Jornada'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
