import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { AuthScreen } from './components/AuthScreen';
import { AwakeningWizard } from './components/AwakeningWizard';
import { MainDashboard } from './components/MainDashboard';
import type { HunterProfile, Subject } from './types/omni';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<HunterProfile | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!supabase) return;

    if (!userId) {
      setProfile(null);
      setSubjects([]);
      setLoadedForUserId(null);
      setLoadError(false);
      return;
    }

    let cancelled = false;
    setLoadError(false);

    async function loadUserData(currentUserId: string) {
      if (!supabase) return;

      try {
        const [profileRes, subjectsRes] = await Promise.all([
          supabase
            .from('hunter_profiles')
            .select('*')
            .eq('user_id', currentUserId)
            .maybeSingle(),
          supabase
            .from('subjects')
            .select('*')
            .eq('user_id', currentUserId)
            .eq('active', true)
            .order('created_at', { ascending: true }),
        ]);

        if (cancelled) return;

        if (profileRes.error || subjectsRes.error) {
          setLoadError(true);
          setLoadedForUserId(currentUserId);
          return;
        }

        setProfile((profileRes.data as HunterProfile | null) ?? null);
        setSubjects((subjectsRes.data as Subject[] | null) ?? []);
        setLoadedForUserId(currentUserId);
      } catch {
        if (cancelled) return;
        setLoadError(true);
        setLoadedForUserId(currentUserId);
      }
    }

    loadUserData(userId);

    return () => {
      cancelled = true;
    };
  }, [userId, retryCount]);

  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className="min-h-dvh w-full bg-black text-white flex items-center justify-center px-[30px] safe-pt safe-pb">
        <p className="text-[17px] text-[#8E8E93] text-center">
          Configuração incompleta
        </p>
      </div>
    );
  }

  const isLoadingProfile = Boolean(userId && loadedForUserId !== userId);

  if (!authReady || isLoadingProfile) {
    return <div className="min-h-dvh w-full bg-black" aria-busy="true" />;
  }

  if (!session || !userId) {
    return (
      <div key="auth" className="animate-omni-fade">
        <AuthScreen />
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        key="error"
        className="min-h-dvh w-full bg-black text-white flex flex-col items-center justify-center px-[30px] safe-pt safe-pb animate-omni-fade"
      >
        <div className="w-full max-w-[340px] text-center">
          <p className="text-[17px] text-white">
            Não foi possível carregar seus dados.
          </p>
          <p className="mt-1.5 text-[14px] text-[#8E8E93]">
            Verifique sua conexão e tente novamente.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoadedForUserId(null);
              setRetryCount((prev) => prev + 1);
            }}
            className="mt-6 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] active:opacity-80"
          >
            Tentar novamente
          </button>
          <button
            type="button"
            onClick={() => supabase?.auth.signOut()}
            className="mt-3 min-h-[44px] px-4 text-[15px] text-[#FF453A] active:opacity-70"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div key="awakening" className="animate-omni-fade">
        <AwakeningWizard
          userId={userId}
          onComplete={(savedProfile, savedSubjects) => {
            setProfile(savedProfile);
            setSubjects(savedSubjects);
            setLoadedForUserId(userId);
          }}
        />
      </div>
    );
  }

  return (
    <div key="dashboard" className="animate-omni-fade">
      <MainDashboard
        userId={userId}
        profile={profile}
        subjects={subjects}
        onProfileChange={setProfile}
        onSubjectsChange={setSubjects}
      />
    </div>
  );
}
