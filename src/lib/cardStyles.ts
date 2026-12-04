// Card backgrounds (gradient presets) and tier stripes. The API only stores the preset key;
// a custom uploaded image always wins over the preset.
import type { CardPreset, Tier } from '../api/types';

export const PRESETS: Record<CardPreset, { label: string; colors: [string, string] }> = {
  navy:     { label: 'Tengerészkék', colors: ['#0B3159', '#00294C'] },
  ocean:    { label: 'Óceán',        colors: ['#0E4C8A', '#0A2A4F'] },
  forest:   { label: 'Erdő',         colors: ['#1E5A3A', '#0C2A1C'] },
  plum:     { label: 'Szilva',       colors: ['#4A1E4F', '#20102A'] },
  graphite: { label: 'Grafit',       colors: ['#3A3F47', '#1A1D22'] },
  sand:     { label: 'Homok',        colors: ['#8C6A3A', '#4A371D'] },
  gold:     { label: 'Arany',        colors: ['#A67F2E', '#4F3A10'] },
};

/** Default background per tier (used when the member picked no preset and uploaded no image). */
export const TIER_DEFAULT_PRESET: Record<Tier, CardPreset> = { FREE: 'navy', PAID: 'ocean', ZBC: 'gold' };

export const TIER_STRIPE: Record<Tier, string | null> = { FREE: null, PAID: '#2F80ED', ZBC: '#C9A84C' };
/** Avatar ring colour: the only tier cue in compact lists. */
export const TIER_RING: Record<Tier, string> = { FREE: '#8A8A8A', PAID: '#2F80ED', ZBC: '#C5A15B' };
export const TIER_LABEL: Record<Tier, string> = { FREE: 'Ingyenes tag', PAID: 'Előfizető tag', ZBC: 'ZBC klubtag' };

export function presetFor(tier: Tier, preset: CardPreset | null | undefined): CardPreset {
  return preset && PRESETS[preset] ? preset : TIER_DEFAULT_PRESET[tier] ?? 'navy';
}
