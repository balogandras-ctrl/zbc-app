// Home (spec 2026-11-05, hero changed 2026-11-07): header, greeting, the own name card as hero with share / scan
// shortcuts, catalog search, 9 services + 9 modules in 3x3 grids.
// Access state comes from the `home` call only; while it loads or fails no tile shows a check or a padlock.
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlass, QrCode, Scan } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import type { Card } from '@/api/types';
import { AppHeader } from '@/components/AppHeader';
import { CardView } from '@/components/CardView';
import { AccessBadge, FeatureTile } from '@/components/FeatureTile';
import { AccessError } from '@/components/FeaturePages';
import { useHome } from '@/lib/access';
import { decisionFor, searchCatalog, SERVICES, sortModules, tileHref, type AccessDecision, type CatalogTile } from '@/lib/catalog';
import { useSession } from '@/store/session';
import { colors } from '@/theme';

const CARD_ACTION = 'flex h-10 w-10 items-center justify-center rounded-full border border-gold-dark bg-[rgba(0,41,76,0.8)] active:opacity-80';
const MUTED = 'p-1 text-xs text-[#E1E6EB]';

// auto-rows-fr: every tile of a block gets the height of the tallest one
function Grid({ tiles, decisions, loading }: { tiles: readonly CatalogTile[]; decisions: Record<string, AccessDecision> | undefined; loading: boolean }) {
  return (
    <div className="grid auto-rows-fr grid-cols-3 gap-2.5">
      {tiles.map((t) => loading
        ? <div key={t.key} className="min-h-24 rounded-2xl border border-[rgba(220,230,240,0.2)] bg-[#173247]" role="img" aria-label={`${t.title}, hozzáférés betöltése`} />
        : <FeatureTile key={t.key} tile={t} decision={decisionFor(decisions, t.key)} />)}
    </div>
  );
}

export default function Home() {
  const user = useSession((s) => s.user);
  const navigate = useNavigate();
  const home = useHome();
  const [q, setQ] = useState('');
  const decisions = home.data?.access.decisions;
  const loading = !home.data;
  const hits = searchCatalog(q);
  const firstName = home.data?.firstName ?? user?.firstName ?? null;
  // same query key as the profile page; the session user fills the first paint
  const myCard = useQuery({ queryKey: ['me', 'card'], queryFn: () => api.myCard(), enabled: !!user });
  const card: Card | null = myCard.data ?? (user ? {
    id: user.id, fullName: user.fullName, companyName: user.companyName, jobTitle: user.jobTitle ?? null, bio: user.bio, photoUrl: user.photoUrl,
    tier: user.membershipTier, badges: user.badges ?? [], backgroundPreset: user.cardBackgroundPreset, backgroundUrl: user.cardBackgroundUrl, contactEmail: null, phone: null,
  } : null);

  return (
    <div className="flex min-h-full flex-col bg-deep">
      <AppHeader />
      <div className="flex flex-col gap-3.5 px-4 pb-8 pt-1">
        <h2 className="text-[22px] font-bold leading-7 text-white">Üdv{firstName ? `, ${firstName}` : ' a ZBC-ben'}! 👋</h2>
        {card && (
          <div className="relative">
            <CardView card={card} compact />
            <div className="absolute right-2.5 top-2.5 flex gap-2">
              <Link to="/share" aria-label="Névjegyem megosztása" className={CARD_ACTION}><QrCode size={22} color={colors.gold} /></Link>
              <Link to="/scan" aria-label="QR-kód beolvasása" className={CARD_ACTION}><Scan size={22} color={colors.gold} /></Link>
            </div>
          </div>
        )}

        <label className="flex min-h-12 items-center gap-2 rounded-[14px] border border-[rgba(220,230,240,0.45)] bg-[#173247] px-3 focus-within:border-gold">
          <MagnifyingGlass size={20} color={colors.gray50} />
          <input
            value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keresés a szolgáltatásokban, modulokban, tartalmakban..."
            aria-label="Keresés" autoCorrect="off" onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-white placeholder:text-ink-60 focus:outline-none"
          />
        </label>
        {q.trim().length > 0 && (
          <div className="flex flex-col gap-1 rounded-[14px] border border-[rgba(220,230,240,0.45)] bg-[#173247] p-2" role="list">
            {hits.length === 0 && <p className={MUTED}>Nincs találat.</p>}
            {hits.map((t) => {
              const d = decisionFor(decisions, t.key);
              return (
                <button key={t.key} type="button" onClick={() => { setQ(''); navigate(tileHref(t, d)); }}
                  aria-description={loading ? 'Hozzáférés betöltése' : d.status === 'available' ? 'Elérhető' : 'Zárolt, részletek megnyitása'}
                  className="flex min-h-12 items-center gap-2.5 rounded-[10px] p-2.5 text-left hover:bg-line active:bg-line">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-semibold text-white">{t.title}</span>
                    <span className={MUTED}>{t.kind === 'service' ? 'Szolgáltatás' : 'ZBC modul'} · {loading ? 'betöltés…' : d.status === 'available' ? 'Elérhető' : 'Zárolt'}</span>
                  </span>
                  {!loading && <AccessBadge available={d.status === 'available'} />}
                </button>
              );
            })}
            <p className={MUTED}>Jelenleg a szolgáltatások és modulok között kereshetsz.</p>
          </div>
        )}

        {home.isError && loading && <AccessError onRetry={() => home.refetch()} />}

        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-1.5">
          <h2 className="text-lg font-bold text-white">Szolgáltatások</h2>
          <Link to="/services" className="text-[13px] font-semibold text-gold-active">Összes szolgáltatás →</Link>
        </div>
        <Grid tiles={SERVICES} decisions={decisions} loading={loading} />

        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-1.5">
          <h2 className="text-lg font-bold text-white">ZBC modulok</h2>
          <Link to="/modules" className="text-[13px] font-semibold text-gold-active">Modulok részletesen →</Link>
        </div>
        <Grid tiles={sortModules(decisions)} decisions={decisions} loading={loading} />
      </div>
    </div>
  );
}
