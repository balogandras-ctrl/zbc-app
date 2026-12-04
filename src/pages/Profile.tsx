// "Profilom": editable digital business card (photo, name, company, bio, contact e-mail + phone with
// visibility switches), live "Így látják a névjegyed" preview, legacy links, password change, logout.
import { Camera, Eye, EyeClosed, IdentificationCard, Trash } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import type { CardPreset, Member } from '@/api/types';
import { AppHeader } from '@/components/AppHeader';
import { Avatar, CardView } from '@/components/CardView';
import { Hint, Section } from '@/components/Screen';
import { ErrorText, Label, pickImage, Spinner, ZbcButton, ZbcInput, ZbcTextarea } from '@/components/ui';
import { PRESETS, TIER_DEFAULT_PRESET, TIER_LABEL } from '@/lib/cardStyles';
import { confirm } from '@/lib/confirm';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

function SwitchRow({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded border border-line bg-panel px-3 py-2">
      <span className="t-body flex-1">{label}</span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onValueChange(e.target.checked)} className="peer sr-only" />
      <span className="h-6 w-11 shrink-0 rounded-full bg-ink-60 p-0.5 transition-colors after:block after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-gold peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-white" />
    </label>
  );
}

export default function ProfileScreen() {
  const navigate = useNavigate();
  const { user, setUser, signOut, refresh } = useSession();
  const qc = useQueryClient();
  const [form, setForm] = useState<{ fullName: string; firstName: string; companyName: string; jobTitle: string; bio: string; contactEmail: string; phone: string; showContactEmail: boolean; showPhone: boolean; website: string; linkedin: string }>({
    fullName: '', firstName: '', companyName: '', jobTitle: '', bio: '', contactEmail: '', phone: '', showContactEmail: false, showPhone: false, website: '', linkedin: '',
  });
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<'save' | 'photo' | 'bg' | null>(null);
  const [legacyOpen, setLegacyOpen] = useState(false);

  useEffect(() => {
    if (!user || dirty) return;
    setForm({
      fullName: user.fullName ?? '', firstName: user.firstName ?? '', companyName: user.companyName ?? '', jobTitle: user.jobTitle ?? '', bio: user.bio ?? '', contactEmail: user.contactEmail ?? '', phone: user.phone ?? '',
      showContactEmail: user.showContactEmail, showPhone: user.showPhone, website: user.website ?? '', linkedin: user.linkedin ?? '',
    });
  }, [user, dirty]);

  // tier, tags and badges are set by admins: re-read them whenever the page opens
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);
  if (!user) return null;

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => { setForm((f) => ({ ...f, [k]: v })); setDirty(true); setSaved(false); };
  const applyUser = async (call: () => Promise<Member>) => { setUser(await call()); qc.invalidateQueries({ queryKey: ['me', 'card'] }); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save'); setError(null);
    try {
      await applyUser(() => api.updateMe({
        fullName: form.fullName.trim(), firstName: form.firstName.trim() || null, companyName: form.companyName.trim() || null, jobTitle: form.jobTitle.trim() || null, bio: form.bio.trim() || null,
        contactEmail: form.contactEmail.trim() || null, phone: form.phone.trim() || null,
        showContactEmail: form.showContactEmail, showPhone: form.showPhone, website: form.website.trim() || null, linkedin: form.linkedin.trim() || null,
      }));
      setDirty(false); setSaved(true);
    } catch (e: any) { setError(e?.message); } finally { setBusy(null); }
  };
  const withBusy = async (kind: 'photo' | 'bg', fn: () => Promise<void>) => {
    setBusy(kind); setError(null);
    try { await fn(); } catch (e: any) { setError(e?.message); } finally { setBusy(null); }
  };
  const pickPhoto = async () => {
    const file = await pickImage();
    if (file) await withBusy('photo', () => applyUser(() => api.uploadPhoto(file)));
  };
  const removePhoto = () => withBusy('photo', () => applyUser(() => api.deletePhoto()));
  const choosePreset = async (preset: CardPreset | null) => {
    // the uploaded image covers every preset, so switching back means deleting it: ask first
    if (user.cardBackgroundUrl && !(await confirm('Váltás háttérszínre', 'A feltöltött háttérkép törlődik, és a kiválasztott szín lesz a névjegyed háttere.', 'Váltás'))) return;
    await withBusy('bg', async () => {
      if (user.cardBackgroundUrl) await applyUser(() => api.deleteCardBackground());
      await applyUser(() => api.updateMe({ cardBackgroundPreset: preset }));
    });
  };
  const pickBackground = async () => {
    const file = await pickImage();
    if (file) await withBusy('bg', () => applyUser(() => api.uploadCardBackground(file)));
  };
  const presetClass = (active: boolean) => `rounded-[10px] border-2 px-3 py-2 text-[13px] font-semibold text-ink-20 ${active ? 'border-gold' : 'border-transparent'}`;

  return (
    <div className="flex min-h-full flex-col bg-navy">
      <AppHeader title="Profilom" />
      <form onSubmit={save} className="flex flex-col gap-[18px] p-4 pb-10">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar uri={user.photoUrl} name={user.fullName} size={112} tier={user.membershipTier} />
            <button type="button" onClick={pickPhoto} disabled={busy === 'photo'} aria-label="Profilkép cseréje" className="absolute -right-1 bottom-0 flex h-10 w-10 items-center justify-center rounded-full border border-gold-dark bg-navy">
              {busy === 'photo' ? <Spinner color={colors.goldDark} size={18} /> : <Camera size={20} color={colors.goldDark} weight="light" />}
            </button>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="t-body !text-ink-40">Belépési e-mail (privát):</p>
            <p className="t-body break-all">{user.email}</p>
            {user.role === 'ADMIN' && <p className="t-small !text-gold">Adminisztrátor</p>}
            {!!user.photoUrl && (
              <button type="button" onClick={removePhoto} className="flex items-center gap-1.5 self-start">
                <Trash size={16} color={colors.gray50} /><span className="t-small !text-ink-50">Fotó törlése</span>
              </button>
            )}
          </div>
        </div>
        <Hint>JPEG, PNG vagy WebP, legfeljebb 5 MB.</Hint>

        <Section title="Névjegy adatai">
          <Label htmlFor="p-fullName">Teljes név (kötelező):</Label>
          <ZbcInput id="p-fullName" value={form.fullName} onChangeText={(v) => set('fullName', v)} placeholder=" Teljes név" autoCapitalize="words" />
          <Label htmlFor="p-firstName">Keresztnév (a kezdőlapi köszöntéshez):</Label>
          <ZbcInput id="p-firstName" value={form.firstName} onChangeText={(v) => set('firstName', v)} placeholder=" Keresztnév" autoCapitalize="words" />
          <Label htmlFor="p-companyName">Cégnév (kötelező):</Label>
          <ZbcInput id="p-companyName" value={form.companyName} onChangeText={(v) => set('companyName', v)} placeholder=" Cégnév" autoCapitalize="words" />
          <Label htmlFor="p-jobTitle">Titulus / beosztás (kötelező):</Label>
          <ZbcInput id="p-jobTitle" value={form.jobTitle} onChangeText={(v) => set('jobTitle', v)} placeholder=" Pl. ügyvezető" autoCapitalize="sentences" />
          <Label htmlFor="p-bio">Rövid bemutatkozás ({form.bio.length}/300):</Label>
          <ZbcTextarea id="p-bio" value={form.bio} onChangeText={(v) => set('bio', v.slice(0, 300))} placeholder=" Miben segíthetsz másoknak?" className="min-h-[90px]" />
        </Section>

        <Section title="Elérhetőségek a névjegyen">
          <Hint>Alapból rejtettek. Csak akkor kerülnek a névjegyedre, ha a kapcsolót bekapcsolod.</Hint>
          <Label htmlFor="p-contactEmail">Kapcsolati e-mail (kötelező, a névjegyen elrejthető):</Label>
          <ZbcInput id="p-contactEmail" value={form.contactEmail} onChangeText={(v) => set('contactEmail', v)} placeholder=" pl. nev@ceg.hu" inputMode="email" />
          <SwitchRow label="E-mail megosztása a névjegyen" value={form.showContactEmail} onValueChange={(v) => set('showContactEmail', v)} />
          <Label htmlFor="p-phone">Telefonszám (kötelező, a névjegyen elrejthető):</Label>
          <ZbcInput id="p-phone" value={form.phone} onChangeText={(v) => set('phone', v)} placeholder=" +36 30 123 4567" type="tel" />
          <SwitchRow label="Telefonszám megosztása a névjegyen" value={form.showPhone} onValueChange={(v) => set('showPhone', v)} />
        </Section>

        <ErrorText>{error}</ErrorText>
        {saved && !dirty && <p className="t-body text-center !text-gold">Mentve.</p>}
        <ZbcButton title="Mentés" type="submit" loading={busy === 'save'} className={dirty ? '' : 'opacity-60'} />

        <Section title="Így látják a névjegyed">
          <CardView
            card={{
              id: user.id, fullName: form.fullName || user.fullName, companyName: form.companyName || null, jobTitle: form.jobTitle || null, bio: form.bio || null,
              photoUrl: user.photoUrl, tier: user.membershipTier, badges: user.badges ?? [], backgroundPreset: user.cardBackgroundPreset, backgroundUrl: user.cardBackgroundUrl,
              contactEmail: form.showContactEmail ? form.contactEmail || null : null, phone: form.showPhone ? form.phone || null : null,
            }}
            owner={{ phone: form.phone || null, contactEmail: form.contactEmail || null, showPhone: form.showPhone, showContactEmail: form.showContactEmail, onToggle: (f) => set(f, !form[f]) }}
          />
          {dirty && <p className="t-small text-center !text-gold">Az előnézet a még nem mentett módosításokat mutatja. Nyomd meg a Mentés gombot.</p>}
          <p className="t-small text-center !text-ink-50">Tagsági szint: {TIER_LABEL[user.membershipTier]}{user.tags.length ? ` · ${user.tags.join(', ')}` : ''}. A szintet a klub adminisztrátora állítja be.</p>
          <ZbcButton title="Névjegy megosztása QR-kóddal" variant="outline" onPress={() => navigate('/share')} />
        </Section>

        <Section title="Névjegy háttere">
          <Hint>Válassz egy hátteret, vagy tölts fel saját képet (JPEG, PNG, WebP, max. 5 MB). A csík a tagsági szintedet jelzi.</Hint>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => choosePreset(null)} disabled={busy === 'bg'} style={{ backgroundColor: PRESETS[TIER_DEFAULT_PRESET[user.membershipTier]].colors[0] }} className={presetClass(!user.cardBackgroundPreset && !user.cardBackgroundUrl)}>
              Alap
            </button>
            {(Object.keys(PRESETS) as CardPreset[]).map((k) => (
              <button type="button" key={k} onClick={() => choosePreset(k)} disabled={busy === 'bg'} style={{ backgroundColor: PRESETS[k].colors[0] }} className={presetClass(user.cardBackgroundPreset === k && !user.cardBackgroundUrl)}>
                {PRESETS[k].label}
              </button>
            ))}
          </div>
          <div className="flex gap-2.5">
            <ZbcButton title="Saját kép feltöltése" variant="outline" onPress={pickBackground} loading={busy === 'bg'} className="flex-1" />
            {!!user.cardBackgroundUrl && <ZbcButton title="Kép törlése" variant="outline" onPress={() => withBusy('bg', () => applyUser(() => api.deleteCardBackground()))} loading={busy === 'bg'} className="flex-1" />}
          </div>
        </Section>

        <button type="button" onClick={() => setLegacyOpen((o) => !o)} aria-expanded={legacyOpen} className="mt-1.5 flex items-center justify-center gap-2.5">
          <IdentificationCard size={24} color={colors.goldDark} weight="light" />
          <span className="t-body !text-ink-40">További adatok (weboldal, LinkedIn)</span>
          {legacyOpen ? <Eye size={20} color={colors.gray50} weight="light" /> : <EyeClosed size={20} color={colors.gray40} weight="light" />}
        </button>
        {legacyOpen && (
          <div className="flex flex-col gap-2.5">
            <Hint>Ezek a klubtagok számára láthatók, a névjegycserében nem szerepelnek.</Hint>
            <Label htmlFor="p-website">Weboldal:</Label>
            <ZbcInput id="p-website" value={form.website} onChangeText={(v) => set('website', v)} placeholder=" https://www.mintaceg.hu" inputMode="url" />
            <Label htmlFor="p-linkedin">LinkedIn:</Label>
            <ZbcInput id="p-linkedin" value={form.linkedin} onChangeText={(v) => set('linkedin', v)} placeholder=" https://www.linkedin.com/in/..." inputMode="url" />
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          <ZbcButton title="Jelszó módosítása" variant="outline" onPress={() => navigate('/change-password')} />
          <ZbcButton title="Kijelentkezés" variant="outline" onPress={async () => { await signOut(); navigate('/login', { replace: true }); }} />
          <button type="button" onClick={() => navigate('/delete-account')} className="t-small mt-2 self-center underline !text-ink-50">Fiók törlése</button>
        </div>
      </form>
    </div>
  );
}
