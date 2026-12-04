// In-app account deletion (GDPR): password re-check, then the account is anonymised server-side, contacts are
// removed from every collection and all sessions end.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { Screen, useGoBack } from '@/components/Screen';
import { ErrorText, Label, ZbcButton, ZbcInput } from '@/components/ui';
import { useSession } from '@/store/session';

export default function DeleteAccountScreen() {
  const navigate = useNavigate();
  const goBack = useGoBack('/profile');
  const { user, signOut } = useSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (confirm.trim().toUpperCase() !== 'TÖRLÉS') { setError('A megerősítéshez írd be: TÖRLÉS'); return; }
    setBusy(true);
    try {
      await api.deleteAccount(password);
      await signOut();
      navigate('/login', { replace: true });
    } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Fiók törlése" fallback="/profile">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <p className="t-body">A fiókod ({user?.email}) végleg törlődik: a névjegyed eltűnik minden klubtag gyűjteményéből, a fotóid és elérhetőségeid törlődnek, és minden eszközön kijelentkezel. A korábban küldött hálakártyák név nélkül maradnak meg a klub statisztikájában.</p>
        <p className="t-body !text-danger">Ez a művelet nem vonható vissza.</p>
        <Label htmlFor="del-password">Jelszó:</Label>
        <ZbcInput id="del-password" type="password" autoComplete="current-password" value={password} onChangeText={setPassword} placeholder=" Jelszó" />
        <Label htmlFor="del-confirm">Írd be, hogy TÖRLÉS:</Label>
        <ZbcInput id="del-confirm" value={confirm} onChangeText={setConfirm} placeholder=" TÖRLÉS" autoCapitalize="characters" />
        <ErrorText>{error}</ErrorText>
        <ZbcButton title="Fiók végleges törlése" type="submit" loading={busy} className="!border-danger !bg-danger" />
        <ZbcButton title="Mégsem" variant="outline" onPress={goBack} />
      </form>
    </Screen>
  );
}
