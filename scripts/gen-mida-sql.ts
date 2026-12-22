// Regenerates the «mida» block of tv_ensure_day in supabase/schema.sql from src/modules/formatgets/mida.ts (sizes and tolerances).
// Run: node scripts/gen-mida-sql.ts   (mida.test.ts fails if the two differ)
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
const out: any = await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: false, lib: { entry: 'src/modules/formatgets/mida.ts', formats: ['es'] } } });
const code = (Array.isArray(out) ? out[0] : out).output[0].code;
const { MIDA_QS, MIDA_TOL } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const rows = MIDA_QS.map((q: any, i: number) => `        (${i + 1}, '${q.id}', ${q.target.cm}::float8, ${q.tol ?? MIDA_TOL}::float8)`).join(',\n');
const f = 'supabase/schema.sql', s = readFileSync(f, 'utf8');
writeFileSync(f, s.replace(/(-- >>> mida\n)[\s\S]*?(\n        -- <<< mida)/, (_m, a, b) => a + rows + b));
console.log(MIDA_QS.length, 'comparacions');
