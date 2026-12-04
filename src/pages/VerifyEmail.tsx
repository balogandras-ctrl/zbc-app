// E-mail verification: "check your inbox". The mailed link signs the member in and lands on the home page; this
// page is the gate shown until then (signed in but unverified, or right after registering without a session).
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/api/client';
import logo from '@/assets/images/zbclogo.png';
import { Screen } from '@/components/Screen';
import { ErrorText, ZbcButton } from '@/components/ui';
import { nextRoute, safeReturnTo } from '@/lib/nav';
import { useSession } from '@/store/session';

export default function VerifyEmailScreen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, refresh, signOut } = useSession();
  const rt = safeReturnTo(params.get('returnTo'));
  const email = user?.email ?? params.get('email') ?? '';
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toLogin = () => navigate('/login' + (rt ? `?returnTo=${encodeURIComponent(rt)}` : ''), { replace: true });
  const cont = async () => {
    setBusy(true); setError(null);
    try {
      const u = await refresh();   // null: no session in this browser (the link was opened elsewhere, or not yet)
      if (!u) toLogin();
      else if (!u.emailVerified) setError('Még nem látjuk a megerősítést. Nyisd meg az e-mailben kapott linket, majd próbáld újra.');
      else navigate(nextRoute(u, rt), { replace: true });
    } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };
  const resend = async () => {
    setBusy(true); setError(null); setInfo(null);
    try { await api.resendVerification(email); setInfo('Új megerősítő levelet küldtünk.'); } catch (e: any) { setError(e?.message); } finally { setBusy(false); }
  };

  if (user?.emailVerified) return <Navigate to={nextRoute(user, rt)} replace />;
  return (
    <Screen title="E-mail megerősítése" back={false}>
      <img src={logo} alt="Zen Business Club" className="my-2.5 h-[60px] w-[200px] shrink-0 self-center object-contain" />
      <div className="flex flex-col gap-3.5">
        <h2 className="t-subtitle">Erősítsd meg az e-mail címed</h2>
        <p className="t-body">
          {email ? <>Küldtünk egy megerősítő linket ide: <span className="break-all">{email}</span>. </> : ''}
          A névjegy- és QR-funkciókhoz megerősített fiók szükséges. Nyisd meg a levélben kapott linket, majd gyere vissza.
        </p>
        <ErrorText>{error}</ErrorText>
        {!!info && <p className="t-body text-center !text-gold">{info}</p>}
        <ZbcButton title="Már megerősítettem" onPress={cont} loading={busy} />
        {!!email && <ZbcButton title="Levél újraküldése" variant="outline" onPress={resend} loading={busy} />}
        {user
          ? <ZbcButton title="Kijelentkezés" variant="outline" onPress={async () => { await signOut(); navigate('/login', { replace: true }); }} />
          : <ZbcButton title="Vissza a belépéshez" variant="outline" onPress={toLogin} />}
      </div>
    </Screen>
  );
}
