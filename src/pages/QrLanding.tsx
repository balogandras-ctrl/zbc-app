// Landing page of a scanned QR link (/q/<token>). Logged-out users go through login/registration,
// verification and profile setup with returnTo=/q/<token>, then come back here. The scanner only
// *requests* the exchange; it completes when the QR owner approves it on their share screen.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/client';
import { CardView } from '@/components/CardView';
import { Hint, Screen } from '@/components/Screen';
import { ErrorText, Spinner, ZbcButton } from '@/components/ui';
import { nextRoute } from '@/lib/nav';
import { useSession } from '@/store/session';

/** Hand the scanned link to the installed app (Android intent with browser fallback, iOS custom scheme). */
function OpenInAppBanner({ token }: { token: string }) {
  const ua = navigator.userAgent || '';
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua);
  if (!android && !ios) return null;
  const href = android
    ? `intent://q/${token}#Intent;scheme=zbc;package=hu.zenbusinessclub.app;S.browser_fallback_url=${encodeURIComponent(location.href)};end`
    : `zbc://q/${token}`;
  return (
    <a href={href} className="flex flex-col items-center rounded-xl bg-gold p-3">
      <span className="font-semibold text-ink-black">Megnyitás a ZBC alkalmazásban</span>
      <span className="text-xs text-black/65">Ha telepítve van az app, a csere ott folytatódik.</span>
    </a>
  );
}

export default function QrLandingScreen() {
  const { token: qrToken = '' } = useParams<{ token: string }>();
  const user = useSession((s) => s.user);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const self = `/q/${qrToken}`;
  // the server token is 43 chars of base64url; anything else is not ours (and never reaches the intent:// banner)
  const validToken = /^[A-Za-z0-9_-]{20,100}$/.test(qrToken);

  // After the request is sent, keep polling until the owner approves or declines (or the code expires).
  const preview = useQuery({
    queryKey: ['qr', qrToken],
    queryFn: () => api.qrPreview(qrToken),
    enabled: !!user?.emailVerified && validToken,
    retry: false,
    refetchInterval: (q) => (q.state.data?.status === 'pending_approval' ? 2500 : false),
  });
  const status = preview.data?.status;

  React.useEffect(() => {
    if (status === 'already_redeemed' && requested) { qc.invalidateQueries({ queryKey: ['contacts'] }); qc.invalidateQueries({ queryKey: ['contact-count'] }); }
  }, [status, requested, qc]);

  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(self)}`} replace />;
  const gate = nextRoute(user, self);
  if (gate !== self) return <Navigate to={gate} replace />;
  // (an incomplete card is reported by the request itself as PROFILE_INCOMPLETE; a cached pre-setup preview must not redirect again)

  const request = async () => {
    setBusy(true); setError(null);
    try { await api.qrRequest(qrToken); setRequested(true); await preview.refetch(); } catch (e: any) { setError(e?.message); preview.refetch(); } finally { setBusy(false); }
  };
  const home = () => navigate('/', { replace: true });

  const issuer = preview.data?.issuer ?? null;
  return (
    <Screen title="Névjegycsere" fallback="/contacts">
      {status !== 'already_redeemed' && <OpenInAppBanner token={qrToken} />}
      {preview.isLoading ? (
        <Spinner className="mt-10 self-center" />
      ) : preview.error ? (
        <div className="flex flex-col gap-3">
          <ErrorText>{(preview.error as any)?.message ?? 'Nem sikerült betölteni a QR-kódot.'}</ErrorText>
          <ZbcButton title="Újra" variant="outline" onPress={() => preview.refetch()} />
        </div>
      ) : !preview.data ? null : status === 'ok' ? (
        <div className="flex flex-col gap-3.5">
          <p className="t-label text-center">Ezt a névjegyet kapnád:</p>
          {issuer && <CardView card={issuer} />}
          <p className="t-label mt-2 text-center">Ezt osztod meg te:</p>
          <CardView card={preview.data.me} compact />
          <Hint>A csere akkor jön létre, ha {issuer?.fullName ?? 'a másik fél'} is elfogadja a kérésedet. A telefonszám és az e-mail cím csak ezután válik láthatóvá.</Hint>
          <ErrorText>{error}</ErrorText>
          <ZbcButton title="Csere kérése" onPress={request} loading={busy} />
          <ZbcButton title="Mégsem" variant="outline" onPress={home} />
        </div>
      ) : status === 'pending_approval' ? (
        <div className="flex flex-col items-center gap-3.5">
          <Spinner />
          <p className="t-subtitle text-center font-semibold">Várakozás az elfogadásra</p>
          <p className="t-body text-center">{issuer?.fullName ?? 'A másik fél'} a saját telefonján látja a kérésedet. Amint elfogadja, a névjegy itt megjelenik.</p>
          {issuer && <CardView card={issuer} compact className="self-stretch" />}
          <ZbcButton title="Vissza a kezdőlapra" variant="outline" onPress={home} />
        </div>
      ) : status === 'already_redeemed' && issuer ? (
        <div className="flex flex-col gap-3.5">
          <p className="t-subtitle text-center font-semibold">{requested ? 'Sikeres csere!' : 'Már elmentett névjegy'}</p>
          <p className="t-body text-center">{requested ? `A névjegy bekerült a gyűjteményedbe, és ${issuer.fullName} is megkapta a tiédet.` : preview.data.message}</p>
          <CardView card={issuer} />
          <ZbcButton title="Névjegy megnyitása" onPress={() => navigate(`/contacts/${issuer.id}`, { replace: true })} />
          <ZbcButton title="Névjegyeim" variant="outline" onPress={() => navigate('/contacts', { replace: true })} />
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <p className={`t-subtitle text-center ${status === 'declined' ? '!text-ink-40' : '!text-danger'}`}>{preview.data.message}</p>
          {status === 'declined' && issuer && <CardView card={issuer} compact />}
          {status === 'self' && <ZbcButton title="Saját QR-kód megosztása" onPress={() => navigate('/share', { replace: true })} />}
          <ZbcButton title="Vissza a kezdőlapra" variant="outline" onPress={home} />
        </div>
      )}
    </Screen>
  );
}
