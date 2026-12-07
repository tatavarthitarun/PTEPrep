// Hash router: #/home, #/lesson/:id ... Screens are (params) => Node (Element or DocumentFragment), optional node.destroy().
const routes = [];
let current = null;
let guard = () => true;
let started = false;
export const setGuard = (fn) => { guard = fn; };

export const route = (pattern, load) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ re, keys, load });
};

export const go = (path) => { location.hash = '#' + path; };
export const here = () => location.hash.replace(/^#/, '') || '/';

export async function render(root, fallback = '/home') {
  if (!guard()) return;
  const path = here();
  for (const r of routes) {
    const m = path.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    current?.destroy?.();
    const node = await r.load(params);
    if (path !== here()) return; // navigated away while loading
    current = node;
    root.replaceChildren(node);
    root.firstElementChild?.scrollTo?.(0, 0);
    return;
  }
  go(fallback);
}

export function start(root, fallback) {
  const run = () => render(root, fallback);
  if (!started) { started = true; addEventListener('hashchange', run); }
  return run();
}
