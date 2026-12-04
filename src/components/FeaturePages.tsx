// Shared pages behind the catalog: list, info page (locked items), gated feature shell.
// Every tile keeps its own id, texts, route and access decision; only the layout is shared.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '@/api/client';
import { useHome } from '@/lib/access';
import { decisionFor, moduleById, SERVICES, serviceById, sortModules, tileHref, type CatalogTile } from '@/lib/catalog';
import { DETAILS } from '@/lib/catalogDetails';
import { COVERS } from '@/lib/covers';
import { useSession } from '@/store/session';
import { colors } from '@/theme';
import { ConnectionFinder } from './ConnectionFinder';
import { AccessBadge, TileIcon } from './FeatureTile';
import { Screen, useGoBack } from './Screen';
import { ErrorText, Spinner, ZbcButton } from './ui';

export const ACCESS_LOAD_ERROR = 'A hozzáféréseket most nem sikerült betölteni.';
const lookup = (kind: 'services' | 'modules', id: string) => (kind === 'services' ? serviceById(id) : moduleById(id));

export function AccessError({ onRetry, message = ACCESS_LOAD_ERROR }: { onRetry: () => void; message?: string }) {
  return (
    <div className="flex flex-col gap-2.5 p-4">
      <ErrorText>{message}</ErrorText>
      <ZbcButton title="Újrapróbálom" variant="outline" onPress={onRetry} />
    </div>
  );
}

function NotFound() {
  const navigate = useNavigate();
  return (
    <Screen title="Nem található">
      <p className="t-body">Ez az oldal nem létezik.</p>
      <ZbcButton title="Vissza a kezdőlapra" variant="outline" onPress={() => navigate('/', { replace: true })} />
    </Screen>
  );
}

/** "Összes szolgáltatás" / "Modulok részletesen": same order and access rules as the home grids. */
export function CatalogListPage({ kind }: { kind: 'services' | 'modules' }) {
  const home = useHome();
  const decisions = home.data?.access.decisions;
  const tiles = kind === 'services' ? SERVICES : sortModules(decisions);
  const loading = !home.data;
  return (
    <Screen title={kind === 'services' ? 'Összes szolgáltatás' : 'ZBC modulok'}>
      {home.isError && !home.data ? <AccessError onRetry={() => home.refetch()} /> : null}
      {tiles.map((t) => {
        const d = decisionFor(decisions, t.key);
        return (
          <Link key={t.key} to={tileHref(t, d)}
            aria-description={loading ? 'Hozzáférés betöltése' : d.status === 'available' ? 'Elérhető' : 'Zárolt, részletek megnyitása'}
            className="flex min-h-16 shrink-0 items-center gap-3 rounded-2xl border border-line bg-panel p-3.5 active:opacity-85">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold text-ink-20">{t.title}</span>
              <span className="text-[13px] leading-[18px] text-ink-40">{t.description}</span>
            </span>
            {loading ? <span className="h-[22px] w-[22px] rounded-full bg-line" /> : <AccessBadge available={d.status === 'available'} />}
          </Link>
        );
      })}
    </Screen>
  );
}

/** Cover banner of a service / module page: the tile's photo with its title over a dark fade. */
function Cover({ tile }: { tile: CatalogTile }) {
  const cover = COVERS[tile.id];
  return (
    <div className="relative flex h-[170px] shrink-0 flex-col justify-end overflow-hidden rounded-2xl border border-[rgba(220,230,240,0.35)] p-3.5"
      style={{ background: cover ? `url("${cover}") center / cover` : `linear-gradient(135deg, ${tile.tint[0]}, ${tile.tint[1]})` }}>
      <div className="absolute inset-0 bg-[rgba(3,30,50,0.45)]" />
      <div className="absolute left-3.5 top-3.5 opacity-90"><TileIcon iconKey={tile.iconKey} size={56} color={colors.goldActive} /></div>
      <h2 className="relative text-2xl font-bold text-white">{tile.title}</h2>
      <p className="relative text-xs font-semibold tracking-[0.5px] text-gold-active">{tile.kind === 'service' ? 'Szolgáltatás' : 'ZBC modul'}</p>
    </div>
  );
}

const H = 'mt-1.5 text-[13px] font-semibold tracking-[0.5px] text-ink-50';

/** Info / subscription page of one item. Approved facts only; unapproved copy is marked as such. */
export function FeatureInfoPage({ kind, id }: { kind: 'services' | 'modules'; id: string }) {
  const tile = lookup(kind, id);
  const home = useHome();
  const navigate = useNavigate();
  const goBack = useGoBack();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!tile) return <NotFound />;
  const d = decisionFor(home.data?.access.decisions, tile.key);
  const available = !!home.data && d.status === 'available';
  const isMatcha = tile.id === 'matcha';
  const canBuyMatcha = !!home.data?.access.canPurchaseMatcha;
  const purchase = async () => {
    setBusy(true); setMsg(null);
    try { await api.matchaPurchase(); } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Hiba történt.'); } finally { setBusy(false); }
  };
  return (
    <Screen title={tile.title}>
      <Cover tile={tile} />
      <h3 className={H}>Rövid bemutatás</h3>
      <p className="t-body">{tile.description}</p>
      <h3 className={H}>Miről szól</h3>
      <p className="t-body">{DETAILS[tile.id]}</p>
      <h3 className={H}>Hozzáférés</h3>
      <p className="t-body">{tile.accessNote ?? (tile.kind === 'module' ? 'Önálló ZBC-moduljogosultsággal érhető el.' : 'Külön jogosultsággal érhető el.')}</p>
      {home.isError && !home.data ? <AccessError onRetry={() => home.refetch()} /> : null}
      {home.data && (
        <div className="mt-1.5 flex flex-col gap-2.5 rounded-2xl border border-line bg-panel p-3.5">
          {available ? (
            <>
              <p className="t-body !text-gold-active">Elérhető számodra.</p>
              <ZbcButton title="Megnyitás" onPress={() => navigate(tile.destination, { replace: true })} />
            </>
          ) : isMatcha && !canBuyMatcha ? (
            <p className="t-body">A Matcha-előfizetéshez aktív app-alapelőfizetés szükséges.</p>
          ) : isMatcha ? (
            <>
              <ZbcButton title="Matcha-előfizetés indítása" onPress={purchase} loading={busy} />
              <ErrorText>{msg}</ErrorText>
            </>
          ) : (
            <p className="t-body !text-ink-50">Az online csatlakozás még nem érhető el.</p>
          )}
        </div>
      )}
      <ZbcButton title="Vissza" variant="outline" onPress={goBack} />
    </Screen>
  );
}

/** Working page of one item: the server gate decides first; locked -> info page (no loop), error -> retry. */
export function FeaturePageShell({ kind, id }: { kind: 'services' | 'modules'; id: string }) {
  const tile = lookup(kind, id);
  const userId = useSession((s) => s.user?.id);
  const navigate = useNavigate();
  const gate = useQuery({ queryKey: ['feature', userId, kind, id], queryFn: () => api.feature(kind, id), enabled: !!tile && !!userId, retry: false, staleTime: 0, gcTime: 0 });
  const denied = gate.error instanceof ApiError && gate.error.status === 403;
  useEffect(() => { if (tile && denied) navigate(tile.informationDestination, { replace: true }); }, [tile, denied, navigate]);
  if (!tile) return <NotFound />;
  return (
    <Screen title={tile.title}>
      {gate.isLoading || denied ? <Spinner className="mt-6 self-center" /> : gate.isError ? (
        <AccessError onRetry={() => gate.refetch()} message={gate.error instanceof ApiError && gate.error.status === 404 ? 'Ez az oldal nem létezik.' : ACCESS_LOAD_ERROR} />
      ) : (
        <>
          <Cover tile={tile} />
          <p className="t-body">{DETAILS[tile.id]}</p>
          {tile.id === 'kapcsolatkereso' ? (
            <ConnectionFinder />
          ) : (
            <p className="t-body !text-ink-50">A funkció tartalma még nem érhető el az appban.</p>
          )}
        </>
      )}
    </Screen>
  );
}
