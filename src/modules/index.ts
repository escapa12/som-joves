import type { ModuleDef } from '../core/registry';
import { assistencia } from './assistencia';
import { tiers } from './tiers';
import { fdps } from './fdps';
import { enquesta } from './enquesta';
import { tierdia } from './tierdia';
import { formatgets } from './formatgets';
import { nomateix } from './nomateix';
import { duelo } from './duel';
import { milionari } from './milionari';

/** Order here = order on the home screen. Add new mini-games to this list. */
export const modules: ModuleDef[] = [assistencia, formatgets, milionari, enquesta, tierdia, fdps, tiers, nomateix, duelo];
