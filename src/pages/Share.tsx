// "Névjegy megosztása": shows what the user shares, issues a 10-minute single-use QR, then waits for a
// scanner's request. The exchange only happens when the owner clicks "Elfogadom" here (two-sided consent).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import type { Card, QrIssued } from '@/api/types';
import { CardView } from '@/components/CardView';
import { Hint, Screen } from '@/components/Screen';
import { ErrorText, Spinner, ZbcButton } from '@/components/ui';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

function useCountdown(until: string | null) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!until) return;
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(until).getTime() - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [until]);
  return left;
}

export default function ShareScreen() {
  const navigate = useNavigate();
  const user = useSession((s) => s.user);
  const qc = useQueryClient();
  const card = useQuery({ queryKey: ['me', 'card'], queryFn: () => api.myCard(), enabled: !!user });
  const [qr, setQr] = useState<QrIssued | null>(null);
  const [done, setDone] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'issue' | 'revoke' | 'approve' | 'decline' | null>(null);
  // While a code is shown, poll the owner's view so an incoming request appears within seconds.
  const mine = useQuery({ queryKey: ['qr', 'mine'], queryFn: () => api.qrMine(), enabled: !!qr && !done, refetchInterval: 2500, refetchIntervalInBackground: false });
  const left = useCountdown(qr?.expiresAt ?? null);
  const expired = !!qr && left <= 0;
  const request = mine.data?.status === 'requested' ? mine.data : null;

  useEffect(() => {
    if (mine.data?.status === 'redeemed' && !done) { setDone(mine.data.contact); qc.invalidateQueries({ queryKey: ['contacts'] }); qc.invalidateQueries({ queryKey: ['contact-count'] }); }
  }, [mine.data, done, qc]);

  const issue = async () => {
    setBusy('issue'); setError(null); setDone(null);
    try { setQr(await api.qrIssue()); qc.removeQueries({ queryKey: ['qr', 'mine'] }); }
    catch (e: any) { if (e?.code === 'PROFILE_INCOMPLETE') navigate('/profile-setup?returnTo=%2Fshare', { replace: true }); else setError(e?.message); }
    finally { setBusy(null); }
  };
  const revoke = async () => {
    setBusy('revoke'); setError(null);
    try { await api.qrRevoke(); setQr(null); qc.removeQueries({ queryKey: ['qr', 'mine'] }); } catch (e: any) { setError(e?.message); } finally { setBusy(null); }
  };
  const approve = async () => {
    setBusy('approve'); setError(null);
    try { const r = await api.qrApprove(); setDone(r.contact); for (const k of ['contacts', 'contact-count', 'notifications']) qc.invalidateQueries({ queryKey: [k] }); }
    catch (e: any) { setError(e?.message); mine.refetch(); } finally { setBusy(null); }
  };
  const decline = async () => {
    setBusy('decline'); setError(null);
    try { await api.qrDecline(); setQr(null); qc.removeQueries({ queryKey: ['qr', 'mine'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); } catch (e: any) { setError(e?.message); } finally { setBusy(null); }
  };
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');

  return (
    <Screen title="Névjegy megosztása" fallback="/contacts">
      {done ? (
        <div className="flex flex-col gap-3.5">
          <p className="t-subtitle text-center font-semibold">Sikeres csere!</p>
          <p className="t-body text-center">{done.fullName} névjegye bekerült a gyűjteményedbe, és ő is megkapta a tiédet.</p>
          <CardView card={done} />
          <ZbcButton title="Névjegy megnyitása" onPress={() => navigate(`/contacts/${done.id}`, { replace: true })} />
          <ZbcButton title="Új QR-kód" variant="outline" onPress={issue} loading={busy === 'issue'} />
        </div>
      ) : request ? (
        <div className="flex flex-col gap-3.5">
          <p className="t-subtitle text-center font-semibold">Cserekérés érkezett</p>
          <p className="t-body text-center">
            <span className="font-semibold">{request.requester?.fullName ?? 'Egy klubtag'}</span> szeretné kicserélni veled a névjegyét. Elfogadás után mindketten megkapjátok a másik névjegyét.
          </p>
          {request.requester && <CardView card={request.requester} compact />}
          <Hint>A telefonszám és az e-mail cím csak elfogadás után válik láthatóvá, mindkét oldalon.</Hint>
          <ErrorText>{error}</ErrorText>
          <ZbcButton title="Elfogadom a cserét" onPress={approve} loading={busy === 'approve'} />
          <ZbcButton title="Elutasítom" variant="outline" onPress={decline} loading={busy === 'decline'} />
        </div>
      ) : (
        <>
          {card.isLoading ? <Spinner className="self-center" /> : card.data ? (
            <>
              <p className="t-label text-center">Ezt osztod meg:</p>
              <CardView card={card.data} compact />
              {!card.data.phone && !card.data.contactEmail && <Hint>Telefonszám és e-mail nincs megosztva. A Profilom oldalon kapcsolhatod be.</Hint>}
            </>
          ) : <ErrorText>{(card.error as any)?.message ?? 'Nem sikerült betölteni a névjegyed.'}</ErrorText>}

          {!qr ? (
            <div className="flex flex-col gap-3">
              <p className="t-body text-center">
                A másik fél beolvassa a kódot és cserét kér; <span className="font-semibold">te itt fogadod el</span>. Csak ezután kapjátok meg egymás névjegyét. A kód 10 percig érvényes és egyszer használható.
              </p>
              <ErrorText>{error}</ErrorText>
              <ZbcButton title="QR-kód létrehozása" onPress={issue} loading={busy === 'issue'} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className={`rounded-2xl bg-white p-4 ${expired ? 'opacity-30' : ''}`}>
                <QRCodeSVG value={qr.url} size={240} bgColor="#FFFFFF" fgColor="#00294C" />
              </div>
              {expired ? (
                <p className="t-body !text-danger">A kód lejárt. Kérj újat.</p>
              ) : (
                <>
                  <p className="t-body">Érvényes még: <span className="font-semibold text-gold">{mm}:{ss}</span></p>
                  <div className="flex items-center gap-2">
                    <Spinner color={colors.gray50} size={16} />
                    <p className="t-small flex-1 !text-ink-50">Várakozás a beolvasásra… a kérés itt jelenik meg.</p>
                  </div>
                </>
              )}
              <Hint>Csak annak mutasd meg, akivel névjegyet szeretnél cserélni. Tartsd nyitva ezt a képernyőt, amíg a másik fél beolvassa.</Hint>
              <ErrorText>{error}</ErrorText>
              <div className="flex gap-2.5 self-stretch">
                <ZbcButton title="Új QR-kód" onPress={issue} loading={busy === 'issue'} className="flex-1" />
                <ZbcButton title="Visszavonás" variant="outline" onPress={revoke} loading={busy === 'revoke'} className="flex-1" />
              </div>
            </div>
          )}
        </>
      )}
    </Screen>
  );
}
