// The gratitude card as a card: navy-to-gold gradient, the club mark, sender -> recipient with both photos, the value
// as gold stars, the reason and the date. Shown live while writing one and in the thank-you popup after sending.
import { ArrowRight, Star } from '@phosphor-icons/react';
import logo from '@/assets/images/zbclogo.png';
import { colors } from '@/theme';
import { Avatar } from './CardView';

type Party = { fullName: string | null; companyName?: string | null; photoUrl?: string | null } | null;

function PartyView({ party, label, fallback }: { party: Party; label: string; fallback: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
      <Avatar uri={party?.photoUrl ?? null} name={party?.fullName} size={52} />
      <span className="text-xs text-ink-40">{label}</span>
      <span className="max-w-full truncate text-center text-base font-bold text-white">{party?.fullName || fallback}</span>
      {!!party?.companyName && <span className="max-w-full truncate text-center text-xs text-ink-40">{party.companyName}</span>}
    </div>
  );
}

export function GratitudeCardView({ recipient, value, message, sender, date }: { recipient: Party; value: number; message: string; sender: Party; date?: Date }) {
  return (
    <div role="group" aria-label={`Hálakártya előnézet: ${recipient?.fullName ?? 'címzett nélkül'}, ${value} pont`}
      style={{ background: 'linear-gradient(135deg, #0B3159, #00294C, #3A2E0E)' }}
      className="relative flex flex-col gap-3 overflow-hidden rounded-[20px] border border-gold-dark p-[18px] text-left shadow-[0_6px_12px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between">
        <img src={logo} alt="" className="h-7 w-24 object-contain" />
        <span className="text-xs font-semibold tracking-[2px] text-gold-active">HÁLAKÁRTYA</span>
      </div>
      <div className="flex items-center gap-2.5">
        <PartyView party={sender} label="Küldi" fallback="–" />
        <ArrowRight size={26} color={colors.goldActive} weight="bold" className="shrink-0" />
        <PartyView party={recipient} label="Köszönet neki" fallback="Válassz egy tagot" />
      </div>
      <div className="flex items-center gap-1" role="img" aria-label={`${value} csillag az ötből`}>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={26} color={n <= value ? colors.goldActive : 'rgba(255,255,255,0.25)'} weight={n <= value ? 'fill' : 'regular'} />)}
        <span className="ml-2 text-sm font-semibold text-gold-active">{value ? `${value} pont` : ''}</span>
      </div>
      <p className={`line-clamp-6 whitespace-pre-line break-words text-base leading-[23px] ${message.trim() ? 'text-ink-10' : 'italic text-white/45'}`}>{message.trim() || 'Ide kerül, amiért hálás vagy…'}</p>
      <div className="mt-1 flex justify-between gap-2 text-xs text-ink-40">
        <span className="truncate">Zen Business Club</span>
        <span>{(date ?? new Date()).toLocaleDateString('hu-HU')}</span>
      </div>
      <div className="absolute -right-[30px] top-[70px] h-1.5 w-20 -rotate-45 bg-gold opacity-60" />
    </div>
  );
}
