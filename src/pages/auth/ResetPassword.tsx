// "Elfelejtett jelszó": request a link, then set a new password. The e-mail link opens /reset-password with a
// Supabase recovery session, which switches this page to the new-password step.
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import logo from '@/assets/images/zbclogo.png';
import { Screen } from '@/components/Screen';
import { ErrorText, Label, ZbcButton, ZbcInput } from '@/components/ui';
import { supabase } from '@/integrations/supabase/client';
import { useSession } from '@/store/session';

// Supabase reads and clears the recovery link while App is still waiting for the session, before this page
// mounts: note it when the module loads.
let recoveryLink = window.location.hash.includes('type=recovery');
supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') recoveryLink = true; });

export default function ResetPasswordScreen() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'request' | 'sent' | 'reset'>(recoveryLink ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setStep('reset'); });
    return () => data.subscription.unsubscribe();
  }, []);

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await api.forgotPassword(email.trim()); setStep('sent'); } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };
  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError('A jelszó legalább 8 karakter legyen.'); return; }
    if (password !== again) { setError('A két jelszó nem egyezik.'); return; }
    setBusy(true);
    try {
      await api.resetPassword(password);
      recoveryLink = false;
      await useSession.getState().refresh();
      navigate('/', { replace: true });
    } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Jelszó visszaállítása" fallback="/login">
      <img src={logo} alt="Zen Business Club" className="my-2.5 h-[60px] w-[200px] shrink-0 self-center object-contain" />
      <div className="flex flex-col gap-3">
        {step === 'request' && (
          <form onSubmit={request} className="flex flex-col gap-3">
            <h2 className="t-subtitle">Elfelejtett jelszó</h2>
            <p className="t-body">Add meg az e-mail címed, és küldünk egy linket a jelszó visszaállításához. A link 30 percig és egyszer használható.</p>
            <ZbcInput placeholder=" Add meg e-mail címed" aria-label="E-mail cím" inputMode="email" autoComplete="email" value={email} onChangeText={setEmail} />
            <ErrorText>{error}</ErrorText>
            <ZbcButton title="Link küldése" type="submit" loading={busy} />
          </form>
        )}
        {step === 'sent' && (
          <>
            <h2 className="t-subtitle">Ellenőrizd a postafiókod</h2>
            <p className="t-body">Ha az e-mail címhez tartozik fiók, elküldtük a visszaállító linket. Nyisd meg a levélben kapott linket ezen az eszközön.</p>
          </>
        )}
        {step === 'reset' && (
          <form onSubmit={reset} className="flex flex-col gap-3">
            <h2 className="t-subtitle">Új jelszó beállítása</h2>
            <p className="t-body">Adj meg egy új jelszót a ZBC fiókodhoz. A korábbi munkameneteid kijelentkeznek.</p>
            <Label htmlFor="reset-password">Jelszó:</Label>
            <ZbcInput id="reset-password" placeholder=" Add meg új jelszavad" type="password" autoComplete="new-password" value={password} onChangeText={setPassword} />
            <Label htmlFor="reset-again">Jelszó újra:</Label>
            <ZbcInput id="reset-again" placeholder=" Add meg jelszavad újra" type="password" autoComplete="new-password" value={again} onChangeText={setAgain} />
            <ErrorText>{error}</ErrorText>
            <ZbcButton title="Jelszó mentése" type="submit" loading={busy} />
          </form>
        )}
        <ZbcButton title="Vissza a belépéshez" variant="outline" onPress={() => navigate('/login', { replace: true })} />
      </div>
    </Screen>
  );
}
