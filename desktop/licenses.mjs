// Collects the licences of everything that ends up in the packaged game.
import fs from 'node:fs'; import path from 'node:path';
/** Every npm package that `names` need, with the text of its licence. */
export function packages(root, names) {
  const seen = new Map(), walk = (name, from) => { for (let d = from; ; d = path.dirname(d)) { const p = path.join(d, 'node_modules', name); if (fs.existsSync(path.join(p, 'package.json'))) { const j = JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8')), k = `${j.name} ${j.version}`; if (seen.has(k)) return; const f = fs.readdirSync(p).find(n => /^(licen[cs]e|copying)/i.test(n)); seen.set(k, `${k}\nLicence: ${typeof j.license === 'string' ? j.license : j.license?.type ?? 'see below'}${j.homepage ? '\n' + j.homepage : ''}\n\n${f ? fs.readFileSync(path.join(p, f), 'utf8').trim() : '(The package comes without a licence file.)'}`); for (const n of Object.keys(j.dependencies ?? {})) walk(n, p); return; } if (path.dirname(d) === d) return; } };
  for (const n of names) walk(n, root); return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, t]) => t);
}
