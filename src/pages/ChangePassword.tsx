// Logged-in password change: current password required; other sessions are logged out.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { Screen } from '@/components/Screen';
import { ErrorText, Label, ZbcButton, ZbcInput } from '@/components/ui';

export default function ChangePasswordScreen() {
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next.length < 8) { setError('Az új jelszó legalább 8 karakter legyen.'); return; }
    if (next !== again) { setError('A két jelszó nem egyezik.'); return; }
    setBusy(true);
    try { await api.changePassword(current, next); setDone(true); } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Jelszó módosítása" fallback="/profile">
      {done ? (
        <div className="flex flex-col gap-3">
          <h2 className="t-subtitle">Kész!</h2>
          <p className="t-body">A jelszavad megváltozott. A többi eszközön kijelentkeztettünk.</p>
          <ZbcButton title="Vissza a profilhoz" onPress={() => navigate('/profile', { replace: true })} />
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Label htmlFor="pw-current">Jelenlegi jelszó:</Label>
          <ZbcInput id="pw-current" type="password" autoComplete="current-password" value={current} onChangeText={setCurrent} placeholder=" Jelenlegi jelszó" />
          <Label htmlFor="pw-next">Új jelszó (legalább 8 karakter):</Label>
          <ZbcInput id="pw-next" type="password" autoComplete="new-password" value={next} onChangeText={setNext} placeholder=" Új jelszó" />
          <Label htmlFor="pw-again">Új jelszó újra:</Label>
          <ZbcInput id="pw-again" type="password" autoComplete="new-password" value={again} onChangeText={setAgain} placeholder=" Új jelszó újra" />
          <ErrorText>{error}</ErrorText>
          <ZbcButton title="Jelszó mentése" type="submit" loading={busy} />
        </form>
      )}
    </Screen>
  );
}
