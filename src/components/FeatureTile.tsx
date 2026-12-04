// One catalog tile: cover photo (greyed when locked) under a dark scrim, gold/light icon,
// access badge (green check / light padlock), title + full description. The whole tile is one control.
import { Books, Buildings, ChalkboardTeacher, Check, Coffee, Compass, Crosshair, GenderFemale, GenderMale, Gift, Handshake, Lighthouse, Lock, Microphone, Package, PenNib, Plant, RocketLaunch, Scales, Waves, type Icon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { tileHref, type AccessDecision, type CatalogTile } from '@/lib/catalog';
import { COVERS } from '@/lib/covers';
import { colors } from '@/theme';

// Soft hyphens (U+00AD) give long titles a clean break point in a 3-column grid; the catalog text itself stays exact.
const HYPHENATED: Record<string, string> = { 'Kapcsolatkereső': 'Kapcsolat­kereső', 'Kedvezmények': 'Kedvez­mények', 'Mentorprogram': 'Mentor­program', 'Alapcsomag': 'Alap­csomag', 'ADVENTURES': 'ADVEN­TURES' };

const ICONS: Record<string, Icon> = {
  handshake: Handshake, gift: Gift, microphone: Microphone, meeting: Buildings, pen: PenNib, coffee: Coffee, mentor: ChalkboardTeacher, books: Books, lighthouse: Lighthouse,
  package: Package, grow: Plant, focus: Crosshair, balance: Scales, base: Buildings, flow: Waves, men: GenderMale, women: GenderFemale, adventures: RocketLaunch,
};

/** The tile's icon, also used on the page banner. */
export function TileIcon({ iconKey, size, color }: { iconKey: string; size: number; color: string }) {
  const Icon = ICONS[iconKey] ?? Compass;
  return <Icon size={size} color={color} weight="regular" />;
}

export function AccessBadge({ available }: { available: boolean }) {
  return (
    <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full ${available ? 'bg-[#6EAD38]' : 'bg-[#E1E6EB]'}`}>
      {available ? <Check size={13} color={colors.white} weight="bold" /> : <Lock size={13} color={colors.navy} weight="fill" />}
    </span>
  );
}

export function FeatureTile({ tile, decision }: { tile: CatalogTile; decision: AccessDecision }) {
  const available = decision.status === 'available';
  const cover = COVERS[tile.id];
  // locked: a grey wash over the photo, like the mockup's greyed tiles; available: the tile's tint fading into the photo
  const wash = available ? `${tile.tint[1]}F2, ${tile.tint[1]}99, ${tile.tint[1]}33` : '#20262CF2, #4A525ACC, #4A525A99';
  return (
    <Link
      to={tileHref(tile, decision)}
      aria-label={`${tile.title}. ${tile.description}. ${available ? 'Elérhető' : 'Zárolt, részletek megnyitása'}`}
      className="relative flex min-h-11 min-w-0 flex-col gap-1.5 overflow-hidden rounded-2xl border border-[rgba(220,230,240,0.45)] p-[9px] active:opacity-85"
    >
      {!!cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${wash})` }} />
      <div className="absolute inset-0 bg-[rgba(3,30,50,0.35)]" />
      <div className="relative flex items-center justify-between">
        <TileIcon iconKey={tile.iconKey} size={24} color={available ? colors.goldActive : colors.gray20} />
        <AccessBadge available={available} />
      </div>
      <span className="relative text-[13px] font-bold leading-[17px] text-white">{HYPHENATED[tile.title] ?? tile.title}</span>
      <span className="relative text-xs leading-4 text-[#E1E6EB]">{tile.description}</span>
    </Link>
  );
}
