// Cover photo of every catalog tile (home tiles, working and info pages): src/assets/catalog/<id>.webp.
// A tile without a file falls back to its tint gradient.
import type { ModuleId, ServiceId } from './catalog';

const files = import.meta.glob<string>('../assets/catalog/*.webp', { eager: true, import: 'default' });

export const COVERS = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.webp', ''), url]),
) as Partial<Record<ServiceId | ModuleId, string>>;
