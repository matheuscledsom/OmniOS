import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { buildNewFlashcardPayload } from '../lib/fsrs';
import type { Flashcard, Subject } from '../types/omni';

interface NewFlashcardSheetProps {
  open: boolean;
  userId: string;
  subjects: Subject[];
  initialSubjectId?: string;
  onClose: () => void;
  onCreated: (card: Flashcard) => void;
}

export function NewFlashcardSheet({
  open,
  userId,
  subjects,
  initialSubjectId,
  onClose,
  onCreated,
}: NewFlashcardSheetProps) {
  const [subjectId, setSubjectId] = useState(
    initialSubjectId || subjects[0]?.id || ''
  );
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [savingMode, setSavingMode] = useState<'close' | 'another' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const frontRef = useRef<HTMLTextAreaElement | null>(null);
  const saving = savingMode !== null;

  useEffect(() => {
    if (!open) return;

    setSubjectId((prev) => {
      if (initialSubjectId && subjects.some((s) => s.id === initialSubjectId)) {
        return initialSubjectId;
      }
      if (prev && subjects.some((s) => s.id === prev)) {
        return prev;
      }
      return subjects[0]?.id || '';
    });
    setErrorMessage(null);
    setSavedNotice(false);

    const timer = window.setTimeout(() => {
      frontRef.current?.focus();
    }, 60);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, initialSubjectId, subjects, saving, onClose]);

  if (!open) return null;

  const isValid =
    Boolean(subjectId) && front.trim().length > 0 && back.trim().length > 0;

  async function saveCard(keepOpen: boolean) {
    if (!isValid || saving || !supabase) return;

    setErrorMessage(null);
    setSavedNotice(false);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMessage('Sem conexão. Tente de novo.');
      return;
    }

    setSavingMode(keepOpen ? 'another' : 'close');

    try {
      const payload = buildNewFlashcardPayload({
        userId,
        subjectId,
        front,
        back,
      });

      const { data, error } = await supabase
        .from('flashcards_fsrs')
        .insert(payload)
        .select()
        .maybeSingle();

      if (error || !data) {
        setErrorMessage('Sem conexão. Tente de novo.');
        return;
      }

      onCreated(data as Flashcard);

      if (keepOpen) {
        setFront('');
        setBack('');
        setSavedNotice(true);
        window.setTimeout(() => {
          frontRef.current?.focus();
        }, 40);
      } else {
        setFront('');
        setBack('');
        onClose();
      }
    } catch {
      setErrorMessage('Sem conexão. Tente de novo.');
    } finally {
      setSavingMode(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-card-sheet-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[600px] max-h-[90dvh] overflow-y-auto rounded-t-2xl bg-[#111113] border-t border-white/[0.08] px-5 pt-4 animate-omni-sheet"
        style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-white/20" />

        <div className="flex items-center justify-between mb-4">
          <h3
            id="new-card-sheet-title"
            className="text-[18px] font-semibold text-white"
          >
            Novo cartão
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] px-2 text-[17px] text-[#0A84FF] active:opacity-70 disabled:opacity-50"
          >
            Cancelar
          </button>
        </div>

        <div className="space-y-4">
          {/* Selecao de materia */}
          <div>
            <label
              htmlFor="flashcard-subject"
              className="block px-1 mb-1.5 text-[13px] uppercase tracking-wide text-[#8E8E93]"
            >
              Matéria
            </label>
            <div className="relative rounded-xl bg-[#1C1C1E]">
              <select
                id="flashcard-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                disabled={saving || subjects.length === 0}
                className="w-full min-h-[48px] appearance-none bg-transparent pl-4 pr-10 text-[17px] text-white outline-none focus-visible:outline-[1.5px] focus-visible:outline-[#0A84FF] rounded-xl"
              >
                {subjects.map((subject) => (
                  <option
                    key={subject.id}
                    value={subject.id}
                    className="bg-[#1C1C1E] text-white"
                  >
                    {subject.name}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E8E93]"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6 9l6 6 6-6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Frente */}
          <div>
            <label
              htmlFor="flashcard-front"
              className="block px-1 mb-1.5 text-[13px] uppercase tracking-wide text-[#8E8E93]"
            >
              Frente
            </label>
            <div className="rounded-xl bg-[#1C1C1E] px-4 py-2.5">
              <textarea
                ref={frontRef}
                id="flashcard-front"
                rows={3}
                placeholder="Pergunta ou conceito"
                value={front}
                onChange={(e) => {
                  setFront(e.target.value);
                  if (savedNotice) setSavedNotice(false);
                }}
                disabled={saving}
                className="w-full resize-none text-[17px] leading-snug text-white placeholder:text-[#8E8E93]"
              />
            </div>
          </div>

          {/* Verso */}
          <div>
            <label
              htmlFor="flashcard-back"
              className="block px-1 mb-1.5 text-[13px] uppercase tracking-wide text-[#8E8E93]"
            >
              Verso
            </label>
            <div className="rounded-xl bg-[#1C1C1E] px-4 py-2.5">
              <textarea
                id="flashcard-back"
                rows={3}
                placeholder="Resposta"
                value={back}
                onChange={(e) => {
                  setBack(e.target.value);
                  if (savedNotice) setSavedNotice(false);
                }}
                disabled={saving}
                className="w-full resize-none text-[17px] leading-snug text-white placeholder:text-[#8E8E93]"
              />
            </div>
          </div>
        </div>

        {errorMessage && (
          <p role="alert" className="mt-3 text-[14px] text-[#FF453A] px-1">
            {errorMessage}
          </p>
        )}

        {savedNotice && (
          <p role="status" className="mt-3 text-[14px] text-[#30D158] px-1">
            Cartão salvo.
          </p>
        )}

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={!isValid || saving}
            onClick={() => saveCard(false)}
            className="w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93]"
          >
            {savingMode === 'close' ? 'Salvando...' : 'Salvar'}
          </button>

          <button
            type="button"
            disabled={!isValid || saving}
            onClick={() => saveCard(true)}
            className="w-full min-h-[48px] rounded-xl bg-[#1C1C1E] text-[#0A84FF] font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:text-[#8E8E93]"
          >
            {savingMode === 'another' ? 'Salvando...' : 'Salvar e criar outro'}
          </button>
        </div>
      </div>
    </div>
  );
}
