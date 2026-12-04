// Bubble mobile view "Udvozlo": greeting with the member's name, auto-navigates to Main after 6 s.
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import logo from '@/assets/images/zbclogo.png';
import { nextRoute } from '@/lib/nav';
import { useSession } from '@/store/session';

export default function WelcomeScreen() {
  const navigate = useNavigate();
  const user = useSession((s) => s.user);
  useEffect(() => { const t = setTimeout(() => { if (user) navigate(nextRoute(user), { replace: true }); }, 6000); return () => clearTimeout(t); }, [user, navigate]);
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-navy">
      <img src={logo} alt="Zen Business Club" className="mt-[30px] h-[60px] w-[200px] shrink-0 self-center object-contain" />
      <div className="flex flex-1 flex-col justify-center px-5">
        <p className="t-tile whitespace-pre-line text-center">
          Kedves {user?.fullName ?? 'Tagunk'}!{'\n\n'}
          Szeretettel köszöntünk a ZBC közösségében! ✨{'\n\n'}
          Örülünk, hogy velünk vagy.{'\n\n'}
          Célunk, hogy minden egyes nap valami értékeset, inspirálót vagy hasznosat hozzon számodra – és közben persze fantasztikusan érezd magad a csapatban.
        </p>
      </div>
    </div>
  );
}
