// A digital business card, rendered identically on the profile preview, the QR pages and the collection.
// Background: custom image > chosen preset > tier default. Stripe on the left edge: PAID blue, ZBC gold, FREE none.
import { Crown, Envelope, Eye, EyeSlash, Phone, SealCheck, type Icon } from '@phosphor-icons/react';
import React from 'react';
import type { Card, Tier } from '@/api/types';
import { PRESETS, presetFor, TIER_LABEL, TIER_RING, TIER_STRIPE } from '@/lib/cardStyles';
import { colors } from '@/theme';

export function initials(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') : '?';
}

export function Avatar({ uri, name, size = 96, tier }: { uri: string | null | undefined; name: string | null | undefined; size?: number; tier?: Tier | null }) {
  const style: React.CSSProperties = { width: size, height: size, borderColor: tier ? TIER_RING[tier] : colors.gray60, borderWidth: size >= 72 ? 3 : 2 };
  const [broken, setBroken] = React.useState<string | null>(null);   // a dead image URL shows the initials instead of a blank circle
  if (uri && broken !== uri) return <img src={uri} alt={name ?? ''} onError={() => setBroken(uri)} style={style} className="shrink-0 rounded-full border-solid bg-navy object-cover" />;
  return (
    <div style={style} className="flex shrink-0 items-center justify-center rounded-full border-solid bg-navy">
      <span className="font-semibold text-gold-dark" style={{ fontSize: size * 0.36 }}>{initials(name)}</span>
    </div>
  );
}

/** Background layer: image (under a dark scrim) or gradient, clipped to the card radius. */
function CardBackground({ card, children, className = '' }: { card: Pick<Card, 'tier' | 'backgroundPreset' | 'backgroundUrl'>; children: React.ReactNode; className?: string }) {
  const [from, to] = PRESETS[presetFor(card.tier, card.backgroundPreset)].colors;
  const background = card.backgroundUrl
    ? `linear-gradient(rgba(0,20,40,0.55), rgba(0,20,40,0.55)), url("${card.backgroundUrl}") center / cover`
    : `linear-gradient(135deg, ${from}, ${to})`;
  return <div style={{ background }} className={`relative overflow-hidden rounded-card border border-ink-60/50 ${className}`}>{children}</div>;
}

/** Owner's preview: every contact field with its current visibility, clickable to toggle. */
export interface OwnerView {
  phone: string | null;
  contactEmail: string | null;
  showPhone: boolean;
  showContactEmail: boolean;
  onToggle?: (field: 'showPhone' | 'showContactEmail') => void;
}

function OwnerRow({ Icon, value, shown, placeholder, onToggle }: { Icon: Icon; value: string | null; shown: boolean; placeholder: string; onToggle?: () => void }) {
  const has = !!value;
  const visible = has && shown;
  return (
    <button type="button" onClick={onToggle} disabled={!has || !onToggle}
      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${visible ? 'border-gold bg-gold/15' : 'border-white/10 bg-black/20'}`}>
      <Icon size={20} color={visible ? colors.gold : colors.gray60} weight="light" />
      <span className={`t-body min-w-0 flex-1 truncate ${visible ? '' : '!text-ink-50'} ${has ? '' : 'italic'}`}>{value || placeholder}</span>
      <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${visible ? 'bg-gold text-ink-black' : 'bg-white/10 text-ink-40'}`}>
        {visible ? <Eye size={14} weight="bold" /> : <EyeSlash size={14} weight="bold" />}
        {!has ? 'NINCS MEGADVA' : visible ? 'LÁTHATÓ' : 'REJTETT'}
      </span>
    </button>
  );
}

function TierLine({ card, founder }: { card: Card; founder: boolean }) {
  const stripe = TIER_STRIPE[card.tier];
  if (founder) return <span className="t-small font-semibold tracking-wide !text-gold">ALAPÍTÓ TAG</span>;
  if (card.tier === 'FREE') return null;
  return <span className="t-small font-semibold tracking-wide" style={{ color: stripe ?? colors.gray40 }}>{TIER_LABEL[card.tier].toUpperCase()}</span>;
}

export function CardView({ card, className = '', compact, mini, owner }: { card: Card; className?: string; compact?: boolean; mini?: boolean; owner?: OwnerView }) {
  const stripe = TIER_STRIPE[card.tier] ?? null;
  const badges = card.badges ?? [];
  const founder = badges.includes('founder');
  const member = badges.includes('member');
  const stripeEl = stripe && <div className="absolute inset-y-0 left-0 w-2.5" style={{ backgroundColor: stripe }} />;
  // mini: one row, half the height of the compact card (the chat header)
  if (mini) return (
    <CardBackground card={card} className={className}>
      {stripeEl}
      <div className="flex items-center gap-3 py-2.5 pl-[22px] pr-3.5">
        <Avatar uri={card.photoUrl} name={card.fullName} size={44} tier={card.tier} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="t-body truncate font-bold">{card.fullName || 'Névtelen'}</span>
            {founder ? <Crown size={16} color={colors.gold} weight="fill" /> : member ? <SealCheck size={16} color={colors.gold} weight="fill" /> : null}
          </div>
          {!!(card.companyName || card.jobTitle) && <p className="t-small truncate !text-gold">{[card.companyName, card.jobTitle].filter(Boolean).join(' · ')}</p>}
          <TierLine card={card} founder={founder} />
        </div>
      </div>
    </CardBackground>
  );
  return (
    <CardBackground card={card} className={className}>
      {stripeEl}
      <div className="flex flex-col items-center gap-2 p-5 pl-[26px]">
        <Avatar uri={card.photoUrl} name={card.fullName} size={compact ? 72 : 104} tier={card.tier} />
        <div className="flex max-w-full items-center justify-center gap-2">
          <span className="t-title text-center font-bold">{card.fullName || 'Névtelen'}</span>
          {founder ? <Crown size={24} color={colors.gold} weight="fill" aria-label="Alapító tag" /> : member ? <SealCheck size={24} color={colors.gold} weight="fill" aria-label="Ellenőrzött ZBC tag" /> : null}
        </div>
        {!!card.companyName && <p className="t-subtitle text-center !text-gold">{card.companyName}</p>}
        {!!card.jobTitle && <p className="t-small text-center">{card.jobTitle}</p>}
        {founder ? (
          <span className="flex items-center gap-1.5 rounded-full bg-gold px-2.5 py-1 text-[11px] font-semibold tracking-wider text-ink-black">
            <Crown size={14} weight="fill" /> ALAPÍTÓ TAG
          </span>
        ) : <TierLine card={card} founder={false} />}
        {!!card.bio && !compact && <p className="t-body whitespace-pre-line text-center !text-ink-30">{card.bio}</p>}
        {owner && (
          <div className="mt-2 flex flex-col gap-2 self-stretch border-t border-white/25 pt-3">
            <p className="t-small mb-0.5 text-center !text-ink-40">Elérhetőségek a névjegyen (kattints a váltáshoz)</p>
            <OwnerRow Icon={Phone} value={owner.phone} shown={owner.showPhone} placeholder="Telefonszám nincs megadva" onToggle={owner.onToggle && (() => owner.onToggle!('showPhone'))} />
            <OwnerRow Icon={Envelope} value={owner.contactEmail} shown={owner.showContactEmail} placeholder="Kapcsolati e-mail nincs megadva" onToggle={owner.onToggle && (() => owner.onToggle!('showContactEmail'))} />
          </div>
        )}
        {!owner && (card.phone || card.contactEmail) && (
          <div className="mt-2 flex flex-col gap-2 self-stretch border-t border-white/25 pt-3">
            {!!card.phone && (
              <a href={`tel:${card.phone}`} className="flex items-center justify-center gap-2.5">
                <Phone size={20} color={colors.gold} weight="light" /><span className="t-body break-all">{card.phone}</span>
              </a>
            )}
            {!!card.contactEmail && (
              <a href={`mailto:${card.contactEmail}`} className="flex items-center justify-center gap-2.5">
                <Envelope size={20} color={colors.gold} weight="light" /><span className="t-body break-all">{card.contactEmail}</span>
              </a>
            )}
          </div>
        )}
      </div>
    </CardBackground>
  );
}
