// Cloud Functions deploy only functions/, so copy the pure app modules it reuses (persona prompt, progress math,
// model names) from the app. Run automatically before tests, build and deploy.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'functions', 'src', 'shared');
mkdirSync(out, { recursive: true });
for (const f of ['prompts.js', 'progress.js', 'chart.js']) cpSync(join(root, 'src', 'lib', f), join(out, f));
const src = readFileSync(join(root, 'src', 'lib', 'ai.js'), 'utf8');
const grab = (name) => {
  const m = src.match(new RegExp(`export const ${name} = '([^']+)'`));
  if (!m) throw new Error(`${name} not found in src/lib/ai.js`);
  return m[1];
};
const [mark, chat, reminder] = [grab('MARK_MODEL'), grab('CHAT_MODEL'), grab('REMINDER_MODEL')];
writeFileSync(join(out, 'model.js'), `// GENERATED from src/lib/ai.js by scripts/sync-shared.mjs. Do not edit.\nexport const MARK_MODEL = '${mark}';\nexport const CHAT_MODEL = '${chat}';\nexport const REMINDER_MODEL = '${reminder}';\n`);
console.log('synced shared modules, models', mark, chat, reminder);
