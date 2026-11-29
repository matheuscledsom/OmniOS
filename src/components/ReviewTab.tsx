import type { Flashcard, Subject } from '../types/omni';

interface ReviewTabProps {
  loading: boolean;
  loadError: boolean;
  totalCardsCount: number;
  dueQueue: Flashcard[];
  dueBySubject: Record<string, number>;
  subjects: Subject[];
  onRetryLoad: () => void;
  onStartSession: (cards: Flashcard[]) => void;
  onOpenNewCard: (subjectId?: string) => void;
}

export function ReviewTab({
  loading,
  loadError,
  totalCardsCount,
  dueQueue,
  dueBySubject,
  subjects,
  onRetryLoad,
  onStartSession,
  onOpenNewCard,
}: ReviewTabProps) {
  const dueCount = dueQueue.length;

  if (loading && totalCardsCount === 0) {
    return (
      <div className="pt-20 text-center animate-omni-fade">
        <p className="text-[15px] text-[#8E8E93]">Carregando...</p>
      </div>
    );
  }

  if (loadError && totalCardsCount === 0) {
    return (
      <div className="pt-16 text-center animate-omni-fade">
        <p className="text-[17px] text-[#FF453A]">Sem conexão. Tente de novo.</p>
        <button
          type="button"
          onClick={onRetryLoad}
          className="mt-5 min-h-[48px] px-6 rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (totalCardsCount === 0) {
    return (
      <div className="pt-8 animate-omni-fade">
        <div className="ios-group p-6 text-center">
          <p className="text-[20px] font-medium text-white">
            Nenhum cartão ainda
          </p>
          <p className="mt-1.5 text-[15px] text-[#8E8E93]">
            Crie cartões curtos para revisar no momento certo.
          </p>
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => onOpenNewCard()}
            className="mt-5 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93]"
          >
            Criar o primeiro
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7 animate-omni-fade">
      {loadError && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#111113]">
          <span className="text-[14px] text-[#FF453A]">
            Sem conexão. Tente de novo.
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

      {/* Bloco principal: N cartoes para hoje + Comecar */}
      <section aria-labelledby="review-today-heading">
        <h2
          id="review-today-heading"
          className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
        >
          Revisão
        </h2>
        <div className="ios-group p-4">
          <p className="text-[22px] font-medium leading-snug text-white tabular-nums">
            {dueCount === 1
              ? '1 cartão para hoje'
              : `${dueCount} cartões para hoje`}
          </p>
          <button
            type="button"
            disabled={dueCount === 0}
            onClick={() => onStartSession(dueQueue)}
            className="mt-4 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80 transition-opacity duration-150 disabled:bg-[#1C1C1E] disabled:text-[#8E8E93]"
          >
            Começar
          </button>
        </div>
      </section>

      {/* Lista simples das materias com cartoes vencidos de cada */}
      <section aria-labelledby="review-subjects-heading">
        <h2
          id="review-subjects-heading"
          className="px-4 mb-2 text-[13px] uppercase tracking-wide text-[#8E8E93]"
        >
          Por matéria
        </h2>
        <div className="ios-group">
          {subjects.map((subject) => {
            const subjectDue = dueBySubject[subject.id] ?? 0;
            const subjectQueue = dueQueue.filter(
              (card) => card.subject_id === subject.id
            );

            if (subjectDue > 0) {
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => onStartSession(subjectQueue)}
                  className="ios-row w-full text-left py-3 gap-3 active:bg-white/[0.04]"
                >
                  <span className="min-w-0 flex-1 text-white truncate">
                    {subject.name}
                  </span>
                  <span className="shrink-0 flex items-center gap-1.5 text-[15px] text-[#8E8E93] tabular-nums">
                    <span>{subjectDue}</span>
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
                </button>
              );
            }

            return (
              <div key={subject.id} className="ios-row py-3 gap-3">
                <span className="min-w-0 flex-1 text-white truncate">
                  {subject.name}
                </span>
                <span className="shrink-0 text-[15px] text-[#8E8E93] tabular-nums">
                  0
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Botao de texto azul Novo cartao */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          disabled={subjects.length === 0}
          onClick={() => onOpenNewCard()}
          className="min-h-[44px] px-4 text-[17px] text-[#0A84FF] active:opacity-70 disabled:text-[#8E8E93]"
        >
          Novo cartão
        </button>
      </div>
    </div>
  );
}
