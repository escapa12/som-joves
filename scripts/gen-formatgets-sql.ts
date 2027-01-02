// Regenerates the Formatgets question banks inside supabase/schema.sql (between the tv_bank markers)
// from src/modules/formatgets/bank/*.json. Run after editing the JSON:  node scripts/gen-formatgets-sql.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { norm } from '../src/modules/formatgets/logic.ts';

const dir = new URL('../src/modules/formatgets/bank/', import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const arr = (a: string[]) => `array[${a.map(q).join(', ')}]::text[]`;

const bank = (table: string, rows: { id: number; q: string; a: string; w: string[] }[]) =>
  `insert into ${table}(id, q, a, w) values\n` +
  rows.map((r) => `  (${r.id}, ${q(r.q)}, ${q(r.a)}, ${arr(r.w)})`).join(',\n') +
  `\non conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w;\n`;

// with the extra columns: easy (never asked) and fins (last day it can be asked)
const bank2 = (table: string, rows: { id: number; q: string; a: string; w: string[]; easy?: boolean; fins?: string }[], col: 'easy' | 'fins') =>
  `insert into ${table}(id, q, a, w, ${col}) values\n` +
  rows.map((r) => `  (${r.id}, ${q(r.q)}, ${q(r.a)}, ${arr(r.w)}, ${col === 'easy' ? !!r.easy : r.fins ? `date ${q(r.fins)}` : 'null::date'})`).join(',\n') +
  `\non conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, ${col} = excluded.${col};\n`;

const places = read('paisos.json') as { iso: string; country: string; capital: string; country_alts: string[]; capital_alts: string[]; de: string }[];
const placesSql =
  'insert into tv_places(iso, country, capital, de, country_acc, capital_acc) values\n' +
  places.map((p) => `  (${q(p.iso)}, ${q(p.country)}, ${q(p.capital)}, ${q(p.de)}, ${arr([...new Set([p.country, ...p.country_alts].map(norm))])}, ${arr([...new Set([p.capital, ...p.capital_alts].map(norm))])})`).join(',\n') +
  '\non conflict (iso) do update set country = excluded.country, capital = excluded.capital, de = excluded.de, country_acc = excluded.country_acc, capital_acc = excluded.capital_acc;\n';

const flags = read('banderes.json').flags as { id: string; real: boolean; label: string; easy?: boolean }[];
const flagsSql =
  'insert into tv_flags(id, real, label, easy) values\n' +
  flags.map((f) => `  (${q(f.id)}, ${f.real}, ${q(f.label)}, ${!!f.easy})`).join(',\n') +
  '\non conflict (id) do update set real = excluded.real, label = excluded.label, easy = excluded.easy;\n';

const BEGIN = '-- >>> tv_bank (generat per scripts/gen-formatgets-sql.ts a partir de src/modules/formatgets/bank/*.json: no editar a mà)\n';
const END = '-- <<< tv_bank\n';
const block = BEGIN + bank('tv_lexic', read('lexic.json')) + bank2('tv_general', read('general.json'), 'easy') + bank('tv_esports', read('esports.json')) + bank2('tv_cultura', read('cultura.json'), 'easy') + bank('tv_ciencia', read('ciencia.json')) + bank2('tv_actualitat', read('actualitat.json'), 'fins') + placesSql + flagsSql + END;

const path = new URL('../supabase/schema.sql', import.meta.url);
const sql = readFileSync(path, 'utf8');
const a = sql.indexOf(BEGIN), b = sql.indexOf(END);
if (a < 0 || b < 0) throw new Error('Markers not found in schema.sql');
writeFileSync(path, sql.slice(0, a) + block + sql.slice(b + END.length));
console.log('tv_bank updated');
