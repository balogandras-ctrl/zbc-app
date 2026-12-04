// Bubble mobile view "Home": logo, welcome texts, e-mail + password, BELÉPEK, forgot link, gold warning banner.
// Accepts ?returnTo=/q/<token> so a scanned QR link continues after login.
import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/api/client';
import logo from '@/assets/images/zbclogo.png';
import banner from '@/assets/images/zbc_warning_gold.png';
import { ErrorText, ZbcButton, ZbcInput } from '@/components/ui';
import { nextRoute, safeReturnTo } from '@/lib/nav';
import { useSession } from '@/store/session';

export default function LoginScreen() {
  const navigate = useNavigate();
  const existing = useSession((s) => s.user);
  const [params] = useSearchParams();
  const rt = safeReturnTo(params.get('returnTo'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      const member = await api.login(email, password);
      useSession.getState().setUser(member);
      navigate(nextRoute(member, rt), { replace: true });
    } catch (e: any) {
      setError(e?.message ?? 'Sikertelen belépés.');
    } finally { setBusy(false); }
  };
  const withReturn = (path: string) => (rt ? `${path}?returnTo=${encodeURIComponent(rt)}` : path);
  if (existing) return <Navigate to={nextRoute(existing, rt)} replace />;   // a restored session must not show the login again

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-navy pb-8">
      <img src={logo} alt="Zen Business Club" className="my-[30px] h-[70px] w-[240px] shrink-0 self-center object-contain" />
      <h1 className="t-title px-4 text-center">Üdvözlünk a ZBC-ben!</h1>
      <p className="t-subtitle px-4 text-center">Lépj be a cégvezetők<br />háttérországába.</p>
      {rt?.startsWith('/q/') && <p className="t-small mt-3 px-4 text-center !text-gold">Névjegycseréhez lépj be vagy regisztrálj, utána folytatjuk a cserét.</p>}

      <form onSubmit={submit} className="mx-[30px] mt-6 flex flex-col gap-2.5">
        <ZbcInput placeholder=" Add meg email címed" aria-label="E-mail cím" inputMode="email" autoComplete="email" value={email} onChangeText={setEmail} />
        <ZbcInput placeholder=" Add meg jelszavad" aria-label="Jelszó" type="password" autoComplete="current-password" value={password} onChangeText={setPassword} />
        <ErrorText>{error}</ErrorText>
        <ZbcButton title="BELÉPEK" type="submit" loading={busy} />
        <Link to={withReturn('/reset-password')} className="t-small mt-2.5 text-right">Elfelejtetted a jelszavad?</Link>
        <ZbcButton title="Regisztráció" variant="outline" onPress={() => navigate(withReturn('/register'))} className="mt-4" />
        <Link to={withReturn('/first-login')} className="t-small mt-4 text-center !text-gold">Meghívott tag vagy? Első belépés</Link>
      </form>

      <img src={banner} alt="" className="mt-8 h-[150px] w-full shrink-0 object-contain" />
    </div>
  );
}
