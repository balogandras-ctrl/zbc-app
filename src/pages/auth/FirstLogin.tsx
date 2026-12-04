// Bubble mobile view "Firts_login": whitelist check, set password twice, then welcome screen.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import logo from '@/assets/images/zbclogo.png';
import { useGoBack } from '@/components/Screen';
import { ErrorText, Label, ZbcButton, ZbcInput } from '@/components/ui';
import { useSession } from '@/store/session';

export default function FirstLoginScreen() {
  const navigate = useNavigate();
  const goBack = useGoBack('/login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== again) { setError('A két jelszó nem egyezik.'); return; }
    setBusy(true);
    try {
      const member = await api.firstLogin(email, password);
      if (member) {
        useSession.getState().setUser(member);
        navigate('/welcome', { replace: true });
      } else {
        // no session until the mailed link is opened
        navigate(`/verify-email?email=${encodeURIComponent(email.trim())}`, { replace: true });
      }
    } catch (e: any) {
      setError(e?.message ?? 'Sikertelen regisztráció.');
    } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-navy px-4 pb-8">
      <img src={logo} alt="Zen Business Club" className="my-[30px] h-[70px] w-[240px] shrink-0 self-center object-contain" />
      <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
        <h1 className="t-subtitle !text-xl">Üdvözlünk a ZBC-ben!</h1>
        <Label htmlFor="first-email">E-mail cím:</Label>
        <ZbcInput id="first-email" placeholder=" Add meg e-mail címed" inputMode="email" autoComplete="email" value={email} onChangeText={setEmail} />
        <p className="t-body my-[5px]">Állítsd be a jelszavadat az első belépéshez.</p>
        <Label htmlFor="first-password">Jelszó:</Label>
        <ZbcInput id="first-password" placeholder=" Add meg új jelszavad" type="password" autoComplete="new-password" value={password} onChangeText={setPassword} />
        <Label htmlFor="first-again">Jelszó újra:</Label>
        <ZbcInput id="first-again" placeholder=" Add meg jelszavad újra" type="password" autoComplete="new-password" value={again} onChangeText={setAgain} />
        <ErrorText>{error}</ErrorText>
        <ZbcButton title="Jelszó mentése" type="submit" loading={busy} />
        <ZbcButton title="Vissza" variant="outline" onPress={goBack} />
      </form>
    </div>
  );
}
