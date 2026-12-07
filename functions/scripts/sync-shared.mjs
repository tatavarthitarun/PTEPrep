// Cloud Functions deploy only functions/, so copy the pure app modules it reuses (persona prompt, progress math,
// lesson content, model name) from the app. Run automatically before tests, build and deploy.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'functions', 'src', 'shared');
mkdirSync(out, { recursive: true });
for (const f of ['prompts.js', 'progress.js']) cpSync(join(root, 'src', 'lib', f), join(out, f));
cpSync(join(root, 'content', 'weeks'), join(out, 'weeks'), { recursive: true });
const m = readFileSync(join(root, 'src', 'lib', 'ai.js'), 'utf8').match(/export const MODEL_NAME = '([^']+)'/);
if (!m) throw new Error('MODEL_NAME not found in src/lib/ai.js');
writeFileSync(join(out, 'model.js'), `// GENERATED from src/lib/ai.js by scripts/sync-shared.mjs. Do not edit.\nexport const MODEL_NAME = '${m[1]}';\n`);
console.log('synced shared modules, model', m[1]);
