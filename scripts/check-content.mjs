// Validates content/weeks/*.json with content/schema.js. Exit 1 on any error.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { validateWeek } from '../content/schema.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'content', 'weeks');
const files = readdirSync(dir).filter((f) => /^week-\d+\.json$/.test(f));
let bad = 0;
for (const f of files) {
  let errors;
  try { errors = validateWeek(JSON.parse(readFileSync(join(dir, f), 'utf8'))); } catch (e) { errors = [`${f}: ${e.message}`]; }
  if (errors.length) { bad += errors.length; console.error(`FAIL ${f}\n  ${errors.join('\n  ')}`); } else console.log(`ok   ${f}`);
}
if (!files.length) console.log('no week files yet');
process.exit(bad ? 1 : 0);
