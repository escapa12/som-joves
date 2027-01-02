// Question banks. Only the demo backend imports this (dynamically, so it never ships in the live app's main bundle);
// production reads the same data from the tv_ tables (regenerate them with `node scripts/gen-formatgets-sql.ts`).
import type { FlagQ } from './logic';
import type { BankQ, Place } from './logic';
import lexic from './bank/lexic.json';
import general from './bank/general.json';
import paisos from './bank/paisos.json';
import esports from './bank/esports.json';
import ciencia from './bank/ciencia.json';
import actualitat from './bank/actualitat.json';
import cultura from './bank/cultura.json';
import banderes from './bank/banderes.json';

export const LEXIC = lexic as BankQ[];
export const GENERAL = (general as BankQ[]).filter((q) => !q.easy);
export const ESPORTS = esports as BankQ[];
export const CIENCIA = ciencia as BankQ[];
export const CULTURA = (cultura as BankQ[]).filter((q) => !q.easy);
export const ACTUALITAT = actualitat as BankQ[];
export const FLAGS = banderes.flags as FlagQ[];
export const PLACES = paisos as Place[];
