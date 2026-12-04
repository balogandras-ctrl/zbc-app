// Route table. Signed-out visitors are sent to the login page and come back to where they were going.
import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { CatalogListPage, FeatureInfoPage, FeaturePageShell } from '@/components/FeaturePages';
import { TabsLayout } from '@/components/TabsLayout';
import { ConfirmHost } from '@/lib/confirm';
import { useSession } from '@/store/session';
import Admin from '@/pages/Admin';
import ChangePassword from '@/pages/ChangePassword';
import Community from '@/pages/Community';
import ContactDetail from '@/pages/ContactDetail';
import Contacts from '@/pages/Contacts';
import DeleteAccount from '@/pages/DeleteAccount';
import Events from '@/pages/Events';
import Gratitude from '@/pages/Gratitude';
import Home from '@/pages/Home';
import Messages from '@/pages/Messages';
import Notifications from '@/pages/Notifications';
import PartnerAppearances from '@/pages/PartnerAppearances';
import Profile from '@/pages/Profile';
import ProfileSetup from '@/pages/ProfileSetup';
import QrLanding from '@/pages/QrLanding';
import Scan from '@/pages/Scan';
import Share from '@/pages/Share';
import Stats from '@/pages/Stats';
import Thread from '@/pages/Thread';
import VerifyEmail from '@/pages/VerifyEmail';
import Welcome from '@/pages/Welcome';
import FirstLogin from '@/pages/auth/FirstLogin';
import Login from '@/pages/auth/Login';
import Register from '@/pages/auth/Register';
import ResetPassword from '@/pages/auth/ResetPassword';

/** `verified`: the page needs a confirmed e-mail address (everything except the account pages). */
function RequireAuth({ verified = true }: { verified?: boolean }) {
  const user = useSession((s) => s.user);
  const loc = useLocation();
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname)}`} replace />;
  if (verified && !user.emailVerified) return <Navigate to="/verify-email" replace />;
  return <Outlet />;
}

function Feature({ kind, info }: { kind: 'services' | 'modules'; info?: boolean }) {
  const { id = '' } = useParams();
  return info ? <FeatureInfoPage kind={kind} id={id} /> : <FeaturePageShell kind={kind} id={id} />;
}

export default function App() {
  const { hydrated, hydrate } = useSession();
  useEffect(() => { hydrate(); }, [hydrate]);
  if (!hydrated) return null;   // the navy page background shows for the moment the stored session is read
  return (
    <>
      <ConfirmHost />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/first-login" element={<FirstLogin />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />

        <Route element={<RequireAuth verified={false} />}>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route path="/delete-account" element={<DeleteAccount />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route element={<TabsLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/community" element={<Community />} />
            <Route path="/events" element={<Events />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/gratitude" element={<Gratitude />} />
            <Route path="/contacts" element={<Contacts />} />
            <Route path="/stats" element={<Stats />} />
          </Route>
          <Route path="/profile-setup" element={<ProfileSetup />} />
          <Route path="/share" element={<Share />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/q/:token" element={<QrLanding />} />
          <Route path="/contacts/:id" element={<ContactDetail />} />
          <Route path="/messages/:id" element={<Thread />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/partner-appearances" element={<PartnerAppearances />} />
          <Route path="/services" element={<CatalogListPage kind="services" />} />
          <Route path="/services/:id" element={<Feature kind="services" />} />
          <Route path="/services/:id/info" element={<Feature kind="services" info />} />
          <Route path="/modules" element={<CatalogListPage kind="modules" />} />
          <Route path="/modules/:id" element={<Feature kind="modules" />} />
          <Route path="/modules/:id/info" element={<Feature kind="modules" info />} />
          <Route path="/admin" element={<Admin />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
