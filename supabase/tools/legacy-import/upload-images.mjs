// Step 3 (only if image-map.csv lists files): uploads the old photo files into Supabase Storage under their new paths.
// First copy the old API's photo folder (PHOTO_DIR on the server, default apps/api/data/photos) to this computer.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node supabase/tools/legacy-import/upload-images.mjs <export folder> <photo folder>
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const [dataDir, photoDir] = process.argv.slice(2);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
// image-map.csv holds only file names made of hex digits, dashes, slashes and dots: a plain split is enough
const rows = fs.readFileSync(path.join(dataDir, 'image-map.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
let ok = 0, failed = 0;
for (const [oldFile, bucket, newPath] of rows) {
  const file = path.join(photoDir, path.basename(oldFile));
  if (!fs.existsSync(file)) { console.warn('missing file:', oldFile); failed++; continue; }
  const { error } = await supabase.storage.from(bucket).upload(newPath, fs.readFileSync(file), { contentType: TYPES[oldFile.split('.').pop()], upsert: true });
  if (error) { console.warn('upload failed:', newPath, error.message); failed++; } else ok++;
}
console.log(`${ok} uploaded, ${failed} failed, ${rows.length} in the list`);
process.exit(failed ? 1 : 0);
