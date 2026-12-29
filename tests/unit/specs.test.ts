import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { NEEDS, SPECS, TIERS } from '../../client/src/ui/specs';

test('the README lists the same requirements as the game', () => {
  const md = fs.readFileSync(new URL('../../README.md', import.meta.url), 'utf8'); assert.ok(md.includes(`| | ${TIERS.join(' | ')} |`));
  for (const r of SPECS) assert.ok(md.includes(`| ${r.join(' | ')} |`), r[0]); for (const [k, v] of NEEDS) assert.ok(md.includes(`- **${k}:** ${v}`), k);
});
