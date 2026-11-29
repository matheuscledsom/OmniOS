import React, { useState } from 'react';
import { 
  Shield, 
  Terminal, 
  Activity, 
  Brain, 
  Zap, 
  Flame, 
  Eye, 
  Lock, 
  RotateCcw,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface Attribute {
  code: string;
  name: string;
  val: number;
  max: number;
  icon: React.ElementType;
  description: string;
}

export default function App() {
  const [hunterName, setHunterName] = useState('CAÇADOR_RECRUTA');
  const [rank] = useState<'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S'>('F');
  const [xp] = useState(0);
  const [nextRankXp] = useState(500);

  const attributes: Attribute[] = [
    { code: 'INT', name: 'Intelecto', val: 10, max: 100, icon: Brain, description: 'Resolução de problemas e teoria complexa' },
    { code: 'AGI', name: 'Agilidade', val: 10, max: 100, icon: Zap, description: 'Velocidade de raciocínio e execução cronometrada' },
    { code: 'VIT', name: 'Vitalidade', val: 15, max: 100, icon: Flame, description: 'Energia cognitiva e resistência a sessões longas' },
    { code: 'PER', name: 'Percepção', val: 12, max: 100, icon: Eye, description: 'Identificação de pegadinhas e auto-correção' },
    { code: 'DIS', name: 'Disciplina', val: 20, max: 100, icon: Activity, description: 'Constância de estudo e streaks cumpridos' },
    { code: 'RET', name: 'Retenção', val: 8, max: 100, icon: RotateCcw, description: 'Eficiência de consolidação via FSRS' },
  ];

  return (
    <div className="min-h-screen bg-[#050505] text-slate-100 flex flex-col font-sans selection:bg-[#06B6D4]/30">
      {/* Top Protocol Bar */}
      <header className="border-b border-white/5 bg-[#080A0F]/90 backdrop-blur-md px-6 py-3.5 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#06B6D4] to-[#8B5CF6] flex items-center justify-center p-[1px]">
            <div className="h-full w-full bg-[#080A0F] rounded-[7px] flex items-center justify-center">
              <Terminal className="w-4 h-4 text-[#06B6D4]" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs tracking-wider font-bold text-white uppercase">OMNI OS</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#06B6D4]/10 text-[#06B6D4] border border-[#06B6D4]/30">
                v0.1.0-ALPHA
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono">STATUS: OPERACIONAL // OFFLINE-READY</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-md bg-white/[0.03] border border-white/5 text-xs font-mono text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>DEXIE: LOCAL_SYNC</span>
          </div>
          <div className="px-3 py-1.5 rounded-md bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 text-xs font-mono text-[#8B5CF6]">
            RANK MAESTRIA: [ {rank} ]
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-10 flex flex-col gap-8">
        
        {/* Onboarding Hero Banner: O Despertar */}
        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#080A0F] to-[#050505] p-6 md:p-8 shadow-2xl">
          <div className="absolute top-0 right-0 w-96 h-96 bg-[#06B6D4]/5 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-[#8B5CF6]/5 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#06B6D4]/10 text-[#06B6D4] text-xs font-mono border border-[#06B6D4]/20">
                <Shield className="w-3.5 h-3.5" />
                <span>INICIAÇÃO PROTOCOLO: O DESPERTAR</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
                Bem-vindo ao Sistema Operacional de Estudos
              </h1>
              <p className="text-slate-400 text-sm max-w-xl">
                O Omni OS não possui assistentes de bate-papo vazios. Todo o progresso, XP e elevação de Rank exigem registros verificáveis de evidências de estudo.
              </p>
            </div>

            <div className="flex flex-col gap-2 min-w-[240px] bg-[#0d1117] p-4 rounded-xl border border-white/5">
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Identificador Hunter</span>
              <input 
                type="text" 
                value={hunterName} 
                onChange={(e) => setHunterName(e.target.value)}
                className="bg-black/50 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-cyan-400 focus:outline-none focus:border-[#06B6D4] transition"
              />
              <span className="text-[10px] text-slate-500 font-mono">Registro salvo no Dexie IndexedDB</span>
            </div>
          </div>
        </section>

        {/* Hunter Status Card */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Card Left: Rank & XP Overview */}
          <div className="md:col-span-1 rounded-xl border border-white/10 bg-[#080A0F] p-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start mb-6">
                <div>
                  <span className="text-xs font-mono text-slate-400 tracking-wider">CARTÃO DO CAÇADOR</span>
                  <h2 className="text-lg font-bold text-white mt-0.5">{hunterName}</h2>
                </div>
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#06B6D4]/20 to-[#8B5CF6]/20 border border-[#06B6D4]/40 flex items-center justify-center">
                  <span className="text-3xl font-mono font-black text-white">{rank}</span>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-mono mb-1">
                    <span className="text-slate-400">XP ACUMULADO</span>
                    <span className="text-[#06B6D4] font-bold">{xp} / {nextRankXp} XP</span>
                  </div>
                  <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden p-[1px]">
                    <div 
                      className="h-full bg-gradient-to-r from-[#06B6D4] to-[#8B5CF6] rounded-full" 
                      style={{ width: `${(xp / nextRankXp) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-black/40 border border-white/5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>TRAVA DE MAESTRIA ATIVA</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    O rank só é desbloqueado após teste de benchmark auditado. Acúmulo de XP puro não altera a patente.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-white/5 text-[11px] font-mono text-slate-500 flex justify-between">
              <span>SYNC ENGINE: IDLE</span>
              <span>EVIDÊNCIAS: 0</span>
            </div>
          </div>

          {/* Card Right: Attributes Matrix */}
          <div className="md:col-span-2 rounded-xl border border-white/10 bg-[#080A0F] p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#8B5CF6]" />
                <h3 className="font-mono text-sm uppercase font-bold text-white">Matriz de Atributos Oficiais</h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">STATUS BASE</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {attributes.map((attr) => {
                const IconComponent = attr.icon;
                return (
                  <div 
                    key={attr.code} 
                    className="p-3.5 rounded-lg bg-[#0d1117] border border-white/5 hover:border-white/10 transition-colors flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded bg-white/5 text-[#06B6D4]">
                          <IconComponent className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-200">{attr.name}</span>
                          <span className="text-[10px] font-mono text-slate-500 ml-1.5">[{attr.code}]</span>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-cyan-400">{attr.val}</span>
                    </div>

                    <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-[#06B6D4]" 
                        style={{ width: `${(attr.val / attr.max) * 100}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-2 truncate">{attr.description}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-2 text-xs text-slate-400 font-mono">
              <AlertTriangle className="w-3.5 h-3.5 text-[#06B6D4]" />
              <span>Concessão de pontos condicionada à tabela <code className="text-slate-200">study_evidences</code>.</span>
            </div>
          </div>
        </section>

        {/* Audit Evidence Log Preview */}
        <section className="rounded-xl border border-white/10 bg-[#080A0F] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <h3 className="font-mono text-sm uppercase font-bold text-white">Log Transparente de Evidências Recentes</h3>
            </div>
            <span className="text-xs font-mono text-slate-500">TABELA: study_evidences</span>
          </div>

          <div className="rounded-lg border border-white/5 bg-black/40 p-6 text-center text-xs font-mono text-slate-500">
            Nenhuma evidência submetida no ciclo atual. Execute um simulado, revisão FSRS ou resolução de questões para gerar XP auditável.
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-4 px-6 text-center text-xs font-mono text-slate-500">
        OMNI OS // SISTEMA OPERACIONAL DE ESTUDOS DE ALTA PERFORMANCE // PERSISTÊNCIA DUAL DEXIE + SUPABASE
      </footer>
    </div>
  );
}
