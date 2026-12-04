// Stat tiles and ranked rows used on the home and statistics screens.
import type { MemberSummary } from '@/api/types';
import { colors } from '@/theme';
import { Avatar } from './CardView';

export const fmt = (n: number) => new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 }).format(n);

export function StatTile({ label, value, hint, accent, className = '' }: { label: string; value: string | number; hint?: string; accent?: boolean; className?: string }) {
  const soft = accent ? 'text-black/60' : 'text-ink-50';
  return (
    <div style={accent ? { background: `linear-gradient(135deg, ${colors.gold}, ${colors.goldDark})` } : undefined}
      className={`flex min-w-[140px] flex-1 flex-col gap-1 rounded-[20px] border p-4 ${accent ? 'border-gold-dark' : 'border-line bg-panel'} ${className}`}>
      <span className={`text-xs uppercase tracking-[0.6px] ${soft}`}>{label}</span>
      <span className={`text-[28px] font-bold leading-[34px] ${accent ? 'text-ink-black' : 'text-ink-20'}`}>{value}</span>
      {!!hint && <span className={`text-xs ${soft}`}>{hint}</span>}
    </div>
  );
}

export function RankList({ title, rows, value, meId, max }: { title: string; rows: MemberSummary[]; value: (m: MemberSummary) => number; meId?: string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map(value));
  return (
    <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-panel p-4">
      <h3 className="text-[15px] font-semibold text-ink-20">{title}</h3>
      {rows.length === 0 && <p className="t-small !text-ink-50">Még nincs adat.</p>}
      {rows.map((m, i) => {
        const v = value(m); const me = m.id === meId;
        return (
          <div key={m.id} className="flex items-center gap-3">
            <span className={`w-[18px] text-center text-base font-bold ${i === 0 ? 'text-gold' : 'text-ink-50'}`}>{i + 1}</span>
            <Avatar uri={m.photoUrl} name={m.fullName} size={36} tier={m.tier} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex justify-between gap-2">
                <span className={`t-body min-w-0 flex-1 truncate ${me ? 'font-semibold !text-gold' : ''}`}>{m.fullName}{me ? ' (te)' : ''}</span>
                <span className="t-body font-semibold">{fmt(v)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-1.5 rounded-full" style={{ width: `${Math.max(4, Math.round((v / top) * 100))}%`, backgroundColor: i === 0 ? colors.gold : colors.iconBlue }} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
