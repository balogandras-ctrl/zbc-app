// Client-side vCard 3.0 (same output as apps/api/src/vcard.ts) so "Mentés a telefonra" also works offline,
// from the cached contact detail.
import type { Card } from '../api/types';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');

export function buildVCard(c: Pick<Card, 'fullName' | 'companyName' | 'phone' | 'contactEmail'>) {
  const name = (c.fullName ?? '').trim();
  const [family, ...given] = name.split(/\s+/);
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(family ?? '')};${esc(given.join(' '))};;;`, `FN:${esc(name)}`];
  if (c.companyName?.trim()) lines.push(`ORG:${esc(c.companyName.trim())}`);
  if (c.phone?.trim()) lines.push(`TEL;TYPE=CELL:${esc(c.phone.trim())}`);
  if (c.contactEmail?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${esc(c.contactEmail.trim())}`);
  lines.push('END:VCARD');
  return lines.join('\r\n') + '\r\n';
}

export function vcardFileName(fullName: string | null) {
  const base = (fullName ?? '').trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '_').slice(0, 60) || 'nevjegy';
  return `${base}.vcf`;
}
