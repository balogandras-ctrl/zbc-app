// E-mail + password registration. New accounts are always USER; verification mail follows.
import React, { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/api/client';
import logo from '@/assets/images/zbclogo.png';
import { Screen } from '@/components/Screen';
import { ErrorText, Label, ZbcButton, ZbcInput } from '@/components/ui';
import { nextRoute, safeReturnTo } from '@/lib/nav';
import { useSession } from '@/store/session';

export default function RegisterScreen() {
  const navigate = useNavigate();
  const existing = useSession((s) => s.user);
  const [params] = useSearchParams();
  const rt = safeReturnTo(params.get('returnTo'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) { setError('Add meg az e-mail címed.'); return; }
    if (password.length < 8) { setError('A jelszó legalább 8 karakter legyen.'); return; }
    if (password !== again) { setError('A két jelszó nem egyezik.'); return; }
    setBusy(true);
    try {
      const member = await api.register(email.trim(), password);
      if (member) {
        useSession.getState().setUser(member);
        navigate(nextRoute(member, rt), { replace: true });
      } else {
        // no session until the mailed link is opened
        navigate(`/verify-email?email=${encodeURIComponent(email.trim())}${rt ? `&returnTo=${encodeURIComponent(rt)}` : ''}`, { replace: true });
      }
    } catch (e: any) {
      setError(e?.message ?? 'Sikertelen regisztráció.');
    } finally { setBusy(false); }
  };

  if (existing) return <Navigate to={nextRoute(existing, rt)} replace />;
  return (
    <Screen title="Regisztráció" fallback="/login">
      <img src={logo} alt="Zen Business Club" className="my-2.5 h-[60px] w-[200px] shrink-0 self-center object-contain" />
      <form onSubmit={submit} className="flex flex-col gap-3">
        <p className="t-body">Hozd létre a fiókodat. A regisztráció után e-mailben küldünk egy megerősítő linket.</p>
        <Label htmlFor="reg-email">E-mail cím:</Label>
        <ZbcInput id="reg-email" placeholder=" Add meg e-mail címed" inputMode="email" autoComplete="email" value={email} onChangeText={setEmail} />
        <Label htmlFor="reg-password">Jelszó (legalább 8 karakter):</Label>
        <ZbcInput id="reg-password" placeholder=" Add meg jelszavad" type="password" autoComplete="new-password" value={password} onChangeText={setPassword} />
        <Label htmlFor="reg-again">Jelszó újra:</Label>
        <ZbcInput id="reg-again" placeholder=" Add meg jelszavad újra" type="password" autoComplete="new-password" value={again} onChangeText={setAgain} />
        <ErrorText>{error}</ErrorText>
        <ZbcButton title="Fiók létrehozása" type="submit" loading={busy} />
        <ZbcButton title="Már van fiókom" variant="outline" onPress={() => navigate('/login', { replace: true })} />
        <p className="t-small text-center !text-ink-50">A belépési e-mail címed privát marad; a névjegyeden csak a külön megadott kapcsolati adatok jelennek meg.</p>
      </form>
    </Screen>
  );
}
