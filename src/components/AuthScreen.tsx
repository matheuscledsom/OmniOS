import { useState, type FormEvent } from 'react';
import type { AuthError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type AuthMode = 'login' | 'signup';

function mapAuthError(error: AuthError | null, mode: AuthMode): string {
  if (!error) {
    return 'Não foi possível concluir. Tente novamente.';
  }

  const code = (error.code ?? '').toLowerCase();
  const message = (error.message ?? '').toLowerCase();

  if (
    code === 'email_not_confirmed' ||
    message.includes('email not confirmed') ||
    message.includes('not confirmed')
  ) {
    return 'Confirme seu e-mail e volte para entrar.';
  }

  if (
    code === 'signup_disabled' ||
    code === 'email_provider_disabled' ||
    message.includes('signups not allowed') ||
    message.includes('signup is disabled') ||
    message.includes('signups are disabled')
  ) {
    return 'Novos cadastros estão fechados no momento.';
  }

  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials') ||
    message.includes('invalid credentials')
  ) {
    return 'E-mail ou senha incorretos.';
  }

  if (
    code === 'user_already_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  ) {
    return 'Este e-mail já tem conta. Tente entrar.';
  }

  if (
    code === 'weak_password' ||
    message.includes('password should be at least') ||
    message.includes('weak password')
  ) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }

  if (
    code === 'validation_failed' ||
    code === 'email_address_invalid' ||
    message.includes('invalid email') ||
    message.includes('unable to validate email')
  ) {
    return 'Digite um e-mail válido.';
  }

  if (
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    error.status === 429 ||
    message.includes('rate limit') ||
    message.includes('too many requests')
  ) {
    return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  }

  return mode === 'login'
    ? 'E-mail ou senha incorretos.'
    : 'Não foi possível criar a conta agora. Tente novamente.';
}

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  function toggleMode() {
    setMode((prev) => (prev === 'login' ? 'signup' : 'login'));
    setErrorMessage(null);
    setInfoMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !supabase) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Preencha seu e-mail e sua senha.');
      setInfoMessage(null);
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      setErrorMessage('A senha precisa ter pelo menos 6 caracteres.');
      setInfoMessage(null);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(mapAuthError(error, 'login'));
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(mapAuthError(error, 'signup'));
        } else if (data.user && !data.session) {
          if (data.user.identities && data.user.identities.length === 0) {
            setErrorMessage('Este e-mail já tem conta. Tente entrar.');
          } else {
            setInfoMessage('Confirme seu e-mail e volte para entrar.');
          }
        }
      }
    } catch {
      setErrorMessage('Sem conexão no momento. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh w-full bg-black text-white flex flex-col justify-center px-[30px] safe-pt safe-pb">
      <div className="w-full max-w-[390px] mx-auto py-10">
        <header className="mb-10">
          <h1 className="text-[34px] leading-[1.15] font-light tracking-[-0.02em] text-white">
            Omni OS
          </h1>
          <p className="mt-1.5 text-[17px] text-[#8E8E93]">
            Sistema Operacional de Estudos
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate>
          <div className="ios-group">
            <div className="ios-row">
              <label htmlFor="auth-email" className="sr-only">
                E-mail
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="E-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                className="w-full py-2.5 text-[17px] text-white placeholder:text-[#8E8E93]"
              />
            </div>

            <div className="ios-row">
              <label htmlFor="auth-password" className="sr-only">
                Senha
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full py-2.5 text-[17px] text-white placeholder:text-[#8E8E93]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-5 w-full min-h-[48px] rounded-xl bg-[#0A84FF] text-white font-medium text-[17px] flex items-center justify-center gap-2 transition-opacity duration-150 active:opacity-80 disabled:opacity-50"
          >
            {loading && (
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
            <span>{mode === 'login' ? 'Entrar' : 'Criar Conta'}</span>
          </button>

          {errorMessage && (
            <p
              role="alert"
              className="mt-3 text-[14px] leading-snug text-[#FF453A] px-1"
            >
              {errorMessage}
            </p>
          )}

          {infoMessage && (
            <p
              role="status"
              className="mt-3 text-[14px] leading-snug text-[#8E8E93] px-1"
            >
              {infoMessage}
            </p>
          )}
        </form>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={toggleMode}
            disabled={loading}
            className="min-h-[44px] px-3 text-[15px] text-[#0A84FF] active:opacity-70 disabled:opacity-50"
          >
            {mode === 'login' ? 'Criar uma conta' : 'Já tenho uma conta'}
          </button>
        </div>
      </div>
    </div>
  );
}
