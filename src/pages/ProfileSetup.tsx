// First login after verification (and whenever the card is still incomplete): the exchange needs a filled-in
// card, so name, company, title, phone, e-mail and a photo are all mandatory here. Phone and e-mail stay hidden
// on the card until the owner shows them on the Profilom page; name, company, title, photo and bio always show.
// Returns to ?returnTo (e.g. the scanned /q/<token>) once saved.
import { Camera } from '@phosphor-icons/react';
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/api/client';
import { Avatar } from '@/components/CardView';
import { Screen } from '@/components/Screen';
import { ErrorText, Label, pickImage, ZbcButton, ZbcInput } from '@/components/ui';
import { nextRoute, safeReturnTo } from '@/lib/nav';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

export default function ProfileSetupScreen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, setUser } = useSession();
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '', companyName: user?.companyName ?? '', jobTitle: user?.jobTitle ?? '',
    phone: user?.phone ?? '', contactEmail: user?.contactEmail ?? user?.email ?? '',
  });
  const [photo, setPhoto] = useState<{ uri: string; file: File } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const photoUri = photo?.uri ?? user?.photoUrl ?? null;

  const pickPhoto = async () => {
    const file = await pickImage();
    if (file) setPhoto({ uri: URL.createObjectURL(file), file });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const missing = [
      [form.fullName, 'teljes név'], [form.companyName, 'cégnév'], [form.jobTitle, 'titulus'], [form.phone, 'telefonszám'], [form.contactEmail, 'e-mail cím'], [photoUri ?? '', 'profilkép'],
    ].filter(([v]) => !v.trim()).map(([, label]) => label);
    if (missing.length) { setError(`Hiányzik: ${missing.join(', ')}.`); return; }
    setBusy(true); setError(null);
    try {
      let u = await api.updateMe({ fullName: form.fullName.trim(), companyName: form.companyName.trim(), jobTitle: form.jobTitle.trim(), phone: form.phone.trim(), contactEmail: form.contactEmail.trim() });
      if (photo) u = await api.uploadPhoto(photo.file);
      setUser(u);
      navigate(nextRoute(u, safeReturnTo(params.get('returnTo'))), { replace: true });
    } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Névjegyed beállítása" back={false}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <p className="t-body">A névjegycseréhez a névjegyednek teljesnek kell lennie. Ezek az adatok jelennek meg a cserepartnereid gyűjteményében.</p>
        <button type="button" onClick={pickPhoto} className="flex items-center gap-4 text-left" aria-label="Profilkép kiválasztása">
          <span className="relative">
            <Avatar uri={photoUri} name={form.fullName} size={96} tier={user?.membershipTier ?? 'FREE'} />
            <span className="absolute -right-1 bottom-0 flex h-9 w-9 items-center justify-center rounded-full border border-gold-dark bg-navy"><Camera size={20} color={colors.gold} /></span>
          </span>
          <span className="t-body flex-1 !text-gold">{photoUri ? 'Profilkép cseréje' : 'Profilkép feltöltése (kötelező)'}</span>
        </button>
        <Label htmlFor="setup-name">Teljes név:</Label>
        <ZbcInput id="setup-name" placeholder=" Pl. Kovács Anna" value={form.fullName} onChangeText={(v) => set('fullName', v)} autoCapitalize="words" autoComplete="name" />
        <Label htmlFor="setup-company">Cégnév:</Label>
        <ZbcInput id="setup-company" placeholder=" Pl. Minta Kft." value={form.companyName} onChangeText={(v) => set('companyName', v)} autoCapitalize="words" />
        <Label htmlFor="setup-title">Titulus / beosztás:</Label>
        <ZbcInput id="setup-title" placeholder=" Pl. ügyvezető" value={form.jobTitle} onChangeText={(v) => set('jobTitle', v)} />
        <Label htmlFor="setup-phone">Telefonszám:</Label>
        <ZbcInput id="setup-phone" placeholder=" +36 30 123 4567" value={form.phone} onChangeText={(v) => set('phone', v)} type="tel" autoComplete="tel" />
        <Label htmlFor="setup-email">Kapcsolati e-mail:</Label>
        <ZbcInput id="setup-email" placeholder=" pl. nev@ceg.hu" value={form.contactEmail} onChangeText={(v) => set('contactEmail', v)} inputMode="email" />
        <ErrorText>{error}</ErrorText>
        <ZbcButton title="Mentés és tovább" type="submit" loading={busy} />
        <p className="t-small text-center !text-ink-50">A telefonszámod és az e-mail címed alapból rejtve marad a névjegyen; a Profilom oldalon kapcsolhatod be őket.</p>
      </form>
    </Screen>
  );
}
