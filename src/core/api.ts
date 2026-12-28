import type { MAct, MExtra, MView } from '../modules/formatgets/milio';
import type {
  Adjustment, AppData, AuditEntry, Attendance, EventType, GuessResult, Kid, Meetup, Member,
  Placements, RosterEntry, TierGame, TierScore, NmMatch, NmAnswer, NmResult, NmScore,
  FsRank, FsVote, FsVoteDraft, FsVoteFilter, EqState, EqResult, EqDay, EqQueued, PushSub, TierComment, TdState, TdResult, TdDay, TdQueued,
  TvState, TvItem, TvAnswer, TvPlay, TvReveal, TvDay, TvStatRow, TvRoundRow,
} from './types';

export type MeetupDraft = Omit<Meetup, 'id' | 'created_at' | 'created_by' | 'deleted_at' | 'attendance'> & { id?: string };

export interface LiveOn { msg: (m: any) => void; up: (ok: boolean) => void; watch: (ids: string[]) => void }

export interface Api {
  readonly demo: boolean;
  /** Returns the member id bound to this device, or null. */
  init(): Promise<string | null>;
  roster(code: string): Promise<RosterEntry[]>;
  join(code: string, memberId: string, pin: string): Promise<string>;
  leave(): Promise<void>;

  loadAll(): Promise<AppData>;
  saveMeetup(m: MeetupDraft, attendance: Attendance[]): Promise<void>;
  deleteMeetup(id: string): Promise<void>;
  addAdjustment(a: Pick<Adjustment, 'member_id' | 'points' | 'reason' | 'date'>): Promise<void>;
  deleteAdjustment(id: string): Promise<void>;
  audit(limit: number): Promise<AuditEntry[]>;

  // admin
  saveMember(m: Partial<Member> & { nickname: string }): Promise<void>;
  saveKid(k: Partial<Kid> & { member_id: string }): Promise<void>;
  deleteKid(id: string): Promise<void>;
  saveEventType(t: Partial<EventType> & { name: string }): Promise<void>;
  resetPin(memberId: string): Promise<void>;
  setGroupCode(code: string): Promise<void>;

  // tiers
  tierGames(): Promise<TierGame[]>;
  tierCreate(placements: Placements, categories: string[], realIndex: number): Promise<string>;
  tierGuess(gameId: string, category: number, creatorId: string | null): Promise<GuessResult>;
  tierLeaderboard(): Promise<TierScore[]>;
  tierDelete(gameId: string): Promise<void>;
  tierComments(gameId: string): Promise<TierComment[]>;
  /** game id → number of comments (visible to everyone, the comments themselves only after guessing). */
  tierCommentCounts(): Promise<Record<string, number>>;
  tierCommentAdd(gameId: string, body: string): Promise<string>;
  tierCommentDelete(id: string): Promise<void>;

  // no diguis el mateix
  nmMatches(): Promise<NmMatch[]>;
  nmCreate(items: NmMatch['items'], answers: number[]): Promise<string>;
  nmAnswer(matchId: string, q: number, option: number): Promise<NmAnswer>;
  nmResults(matchId: string): Promise<NmResult[]>;
  nmLeaderboard(): Promise<NmScore[]>;
  nmDelete(matchId: string): Promise<void>;

  // fill de puta o subnormal
  fsRanking(from: string | null): Promise<FsRank[]>;
  fsVotes(f: FsVoteFilter): Promise<FsVote[]>;
  fsVote(votes: FsVoteDraft[]): Promise<number>;
  fsDelete(voteId: string): Promise<void>;

  // enquesta del dia
  eqState(): Promise<EqState>;
  eqVote(option: number): Promise<void>;
  eqResults(day: string): Promise<EqResult[]>;
  eqHistory(limit: number): Promise<EqDay[]>;
  eqQueue(): Promise<EqQueued[]>;
  eqAdd(question: string, options: string[]): Promise<string>;
  eqDelete(id: string): Promise<void>;
  eqComments(day: string): Promise<TierComment[]>;
  eqCommentCount(day: string): Promise<number>;
  eqCommentAdd(day: string, body: string): Promise<string>;
  eqCommentDelete(id: string): Promise<void>;

  // tier del dia
  tdState(): Promise<TdState>;
  tdVote(placements: Placements): Promise<void>;
  tdResults(day: string): Promise<TdResult[]>;
  tdMyVote(day: string): Promise<{ target_id: string; tier: string }[]>;
  tdVotes(day: string): Promise<{ voter_id: string; target_id: string; tier: string }[]>;
  tdHistory(limit: number): Promise<TdDay[]>;
  tdQueue(): Promise<TdQueued[]>;
  tdAdd(category: string): Promise<string>;
  tdDelete(id: string): Promise<void>;
  tdComments(day: string): Promise<TierComment[]>;
  tdCommentCount(day: string): Promise<number>;
  tdCommentAdd(day: string, body: string): Promise<string>;
  tdCommentDelete(id: string): Promise<void>;

  // formatgets
  tvState(): Promise<TvState>;
  /** Starts round idx of today (the clock starts now). If it had been started before and left unanswered, it's lost: returns { lost: true }. */
  tvStart(idx: number): Promise<TvItem>;
  tvAnswer(idx: number, answer: unknown): Promise<TvAnswer>;
  /** «Qui vol ser milionari?» of today (its round must be started): one step of the game. The server keeps the clock and the right answers. */
  tvMilio(act: MAct, arg?: number | null): Promise<MView>;
  /** Once the game is over: the questions left, for fun. null = show the next one, number = answer it. */
  tvMilioExtra(pick: number | null): Promise<MExtra>;
  /** Everyone's plays (once I've finished that day, or for past days). */
  tvResults(day: string): Promise<TvPlay[]>;
  tvItems(day: string): Promise<TvReveal[]>;
  /** Past days (not today) with their board, newest first. */
  tvHistory(limit: number): Promise<TvDay[]>;
  /** Superdiumenge winner: put the wildcard wedge in Seny or Rauxa (once). */
  tvWildPick(day: string, kind: 'coneixement' | 'sensorial'): Promise<void>;
  /** Per member × category/game totals over closed days (stats page). */
  tvStats(): Promise<TvStatRow[]>;
  /** Every answered round of closed days, for the detailed per-prova stats. */
  tvRounds(): Promise<TvRoundRow[]>;
  /** Totals of one day (no answers): today's table is visible before playing. */
  tvBoard(day: string): Promise<TvDay['board']>;

  /** Live channel (nothing is stored): the duel. `on.up` = connected or not; `on.watch` = members with it open. */
  live(name: string, me: string, on: LiveOn): { send: (m: unknown) => void; close: () => void };

  // push notifications (this device)
  pushSubscribe(sub: PushSub): Promise<void>;
  pushUnsubscribe(endpoint: string): Promise<void>;
}

const MSG: Record<string, string> = {
  codi_incorrecte: 'Codi del grup incorrecte.',
  pin_incorrecte: 'PIN incorrecte.',
  massa_intents: 'Massa intents. Espera 15 minuts o demana a l\'admin que et reiniciï el PIN.',
  pin_invalid: 'El PIN ha de tenir 4 xifres.',
  membre_desconegut: 'Aquest membre no existeix.',
  nomes_admin: 'Només l\'admin pot fer això.',
  ets_el_creador: 'No pots endevinar la teva pròpia llista 😅',
  ja_has_votat: 'Ja hi has jugat.',
  cal_3_a_5_categories: 'Calen entre 3 i 5 categories.',
  no_membre: 'Primer has d\'entrar al grup.',
  no_permis: 'No tens permís per fer això.',
  ordre_incorrecte: 'Respon les preguntes en ordre.',
  respostes_incompletes: 'Respon totes les preguntes.',
  joc_desconegut: 'Aquesta partida ja no existeix.',
  ja_votat_avui: 'Avui ja has votat aquesta persona. Torna demà 😉',
  vot_a_tu_mateix: 'No et pots votar a tu mateix 😅',
  vot_invalid: 'Vot invàlid (0–10).',
  respon_primer: 'Endevina primer la llista per veure i escriure comentaris 😉',
  comentari_invalid: 'El comentari ha de tenir entre 1 i 500 caràcters.',
  tria_invalida: 'Has de col·locar tothom (menys tu) en algun tier.',
  categoria_invalida: 'La categoria ha de tenir entre 3 i 120 caràcters.',
  ja_respost_avui: 'Ja has respost l\'enquesta d\'avui. Torna demà!',
  pregunta_invalida: 'La pregunta necessita text i 4 opcions diferents.',
  massa_preguntes: 'Ja tens 10 preguntes a la cua. Espera que en surtin algunes 😉',
  permis_denegat: 'Has bloquejat les notificacions. Activa-les a la configuració del navegador.',
  permis_no_donat: 'No has donat permís per a les notificacions.',
  ronda_jugada: 'Aquesta ronda ja l\'has jugat.',
  ronda_no_comencada: 'Aquesta ronda no l\'has començada.',
  ronda_invalida: 'Aquesta ronda no existeix.',
  resposta_invalida: 'Resposta invàlida.',
  subscripcio_invalida: 'No s\'han pogut activar les notificacions.',
};

export function humanError(e: unknown): string {
  const raw = (e as any)?.message ?? String(e);
  for (const k of Object.keys(MSG)) if (raw.includes(k)) return MSG[k];
  if (/row-level security|permission denied/i.test(raw)) return 'No tens permís per fer això.';
  if (/fetch|network/i.test(raw)) return 'Sense connexió. Torna-ho a provar.';
  return 'Alguna cosa ha fallat: ' + raw;
}
