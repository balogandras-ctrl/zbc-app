// Contact detail: the currently shared fields, "Mentés a telefonra" (.vcf) and one-sided removal.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '@/api/client';
import { CardView } from '@/components/CardView';
import { Hint, Screen } from '@/components/Screen';
import { ErrorText, Spinner, ZbcButton } from '@/components/ui';
import { confirm } from '@/lib/confirm';
import { buildVCard, vcardFileName } from '@/lib/vcard';
import { saveVCard } from '@/lib/vcard-save';

export default function ContactDetailScreen() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const contact = useQuery({ queryKey: ['contact', id], queryFn: () => api.contact(id), retry: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const data = contact.data;

  const save = async () => {
    setBusy('save'); setError(null);
    try {
      let text: string, fileName: string;
      try { ({ text, fileName } = await api.contactVcard(id)); }
      // the connection dropped: build the file from the copy already on the page
      catch (e) { if (e instanceof ApiError && e.status === 0 && data) { text = buildVCard(data); fileName = vcardFileName(data.fullName); } else throw e; }
      saveVCard(text, fileName);
    } catch (e: any) { setError(e?.message ?? 'A mentés nem sikerült.'); } finally { setBusy(null); }
  };
  const remove = async () => {
    if (!(await confirm('Eltávolítás a gyűjteményből', 'Csak a saját listádból tűnik el; a másik fél listája nem változik. Új cserével újra felvehető.'))) return;
    setBusy('remove'); setError(null);
    try {
      await api.removeContact(id);
      qc.invalidateQueries({ queryKey: ['contacts'] }); qc.invalidateQueries({ queryKey: ['contact-count'] });
      navigate('/contacts', { replace: true });
    } catch (e: any) { setError(e?.message); setBusy(null); }
  };

  return (
    <Screen title="Névjegy" fallback="/contacts">
      {!data && contact.isLoading ? <Spinner className="mt-10 self-center" /> : !data ? (
        <div className="flex flex-col gap-3">
          <ErrorText>{(contact.error as any)?.message ?? 'Nem található.'}</ErrorText>
          <ZbcButton title="Névjegyeim" variant="outline" onPress={() => navigate('/contacts', { replace: true })} />
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <CardView card={data} />
          <p className="t-small text-center !text-ink-50">Hozzáadva: {new Date(data.addedAt).toLocaleDateString('hu-HU')}</p>
          {!data.phone && !data.contactEmail && <Hint>A partner jelenleg nem oszt meg telefonszámot vagy e-mail címet.</Hint>}
          <ErrorText>{error}</ErrorText>
          <ZbcButton title="Üzenet küldése" onPress={() => navigate(`/messages/${id}`)} />
          <ZbcButton title="Mentés a telefonra" variant="outline" onPress={save} loading={busy === 'save'} />
          <Hint>Szabványos .vcf névjegyfájlt kapsz, amit a telefon névjegyalkalmazása importál.</Hint>
          <ZbcButton title="Eltávolítás a gyűjteményből" variant="outline" onPress={remove} loading={busy === 'remove'} className="mt-3" />
        </div>
      )}
    </Screen>
  );
}
