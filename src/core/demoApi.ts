// Demo backend: everything in this browser (localStorage). Used when no Supabase env is configured.
import type { Api, MeetupDraft } from './api';
import { BANK } from '../modules/enquesta/bank';
import { TD_BANK } from '../modules/tierdia/bank';
import type { AppData, Attendance, AuditEntry, EqDay, EqQueued, EqState, PushSub, TierComment, TdState, TdDay, TdQueued, TdResult, Placements, Tier, FsVote, FsVoteDraft, FsVoteFilter, Member, NmMatch, TierGame } from './types';

interface DemoState extends AppData {
  me: string | null;
  pins: Record<string, string>;
  audit: AuditEntry[];
  tiers: { id: string; placements: any; candidates: string[]; created_at: string; creator_id: string; real_index: number }[];
  nm?: { id: string; items: NmMatch['items']; created_at: string; creator_id: string; answers: number[] }[];
  nmPlays?: { match_id: string; member_id: string; answers: number[]; lost_at: number | null; finished: boolean }[];
  fs?: FsVote[];
  eqQueue?: { id: string; author_id: string; question: string; options: string[]; created_at: string; used_on: string | null }[];
  eqDays?: { day: string; question: string; options: string[]; author_id: string | null; bank_id: number | null }[];
  eqVotes?: { day: string; member_id: string; option: number; created_at: string }[];
  push?: (PushSub & { member_id: string })[];
  tierComments?: (TierComment & { game_id: string })[];
  tdQueue?: { id: string; author_id: string; category: string; created_at: string; used_on: string | null }[];
  tdDays?: { day: string; category: string; author_id: string | null; bank_id: number | null }[];
  tdVotes?: { day: string; voter_id: string; target_id: string; tier: Tier }[];
  tdComments?: (TierComment & { day: string })[];
  guesses: { game_id: string; member_id: string; category_index: number; creator_guess_id: string | null; correct_category: boolean; correct_creator: boolean }[];
}

const KEY = 'somjoves-demo-v1';
const uid = () => (crypto as any).randomUUID?.() ?? Math.random().toString(36).slice(2);
const today = (d = 0) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);

function seed(): DemoState {
  const names: [string, string][] = [
    ['Escarpa', 'ArnauE'], ['Markina', 'ArnauM'], ['Pere3', 'Pere'], ['KarbonEnergy', 'Oriol'], ['Fletxa Bava', 'Pau'],
    ['DjNovita', 'Pol'], ['Granate', 'Marc'], ['Aniol', 'Aniol'], ['MonkiBusiness', 'Sergi'], ['WillyBux', 'Guillem'],
  ];
  const avatars: Record<string, string> = (window as any).__DEMO_AVATARS ?? {};
  const members: Member[] = names.map(([n, r], i) => ({
    id: 'm' + i, nickname: n, real_name: r, avatar_data: avatars[n] ?? null,
    role: i === 0 ? 'admin' : 'member', active: true, sort_order: i,
  }));
  const T = [
    { id: 't1', name: 'Cervesa', emoji: '🍺', rule: { kind: 'fixed', points: 1 } },
    { id: 't2', name: 'Veure el Barça', emoji: '⚽', rule: { kind: 'fixed', points: 1 } },
    { id: 't3', name: 'Festa', emoji: '🎉', rule: { kind: 'sleep_hours', per_hour: 1 } },
    { id: 't4', name: 'Pàdel', emoji: '🎾', rule: { kind: 'win', points: 1 } },
    { id: 't5', name: 'Bicicleta', emoji: '🚴', rule: { kind: 'meet_time', cutoff: '09:00', early: -3, late: -1 } },
    { id: 't6', name: 'Pla de cap de setmana', emoji: '🏕️', rule: { kind: 'fixed', points: 10 } },
  ].map((t, i) => ({ ...t, active: true, sort_order: i })) as any;
  const mk = (d: number, type: string, who: number[], extra: Partial<Attendance>[] = [], start: string | null = null, comment: string | null = null) => ({
    id: uid(), date: today(d), start_time: start, type_id: type, comment, created_by: 'm0',
    created_at: new Date().toISOString(), deleted_at: null,
    attendance: who.map((w, i) => ({ member_id: 'm' + w, sleep_time: null, won: null, ...(extra[i] ?? {}) })),
  });
  return {
    me: null, pins: {}, audit: [], tiers: [], guesses: [],
    members, eventTypes: T,
    kids: [{ id: 'k1', member_id: 'm7', name: 'Fill/a', born_on: null }],
    meetups: [
      mk(2, 't1', [0, 1, 2, 3, 6], [], null, 'Birres al Racó'),
      mk(5, 't3', [0, 2, 4, 5], [{ sleep_time: '03:10' }, { sleep_time: '01:00' }, { sleep_time: '05:30' }, { sleep_time: '23:45' }], null, 'Festa major'),
      mk(9, 't4', [1, 3, 6, 9], [{ won: true }, { won: false }, { won: true }, { won: false }]),
      mk(12, 't5', [0, 7, 8], [], '08:00', 'Sortida a Montserrat'),
      mk(20, 't6', [0, 1, 2, 3, 4, 5, 6, 7], [], null, 'Cap de setmana a la Cerdanya'),
      mk(40, 't2', [2, 3, 7, 9]),
    ],
    adjustments: [{ id: uid(), member_id: 'm4', points: -2, reason: 'Va arribar 1h tard', date: today(3), created_by: 'm0', created_at: new Date().toISOString() }],
  };
}

export class DemoApi implements Api {
  readonly demo = true;
  private s: DemoState;
  constructor() {
    let s: DemoState | null = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* ignore */ }
    this.s = s ?? seed();
    // members removed from the roster (demo only)
    this.s.members = this.s.members.filter((m) => m.nickname !== 'Roc');
    // add members introduced after this browser's demo data was created
    for (const m of seed().members) if (!this.s.members.some((x) => x.nickname === m.nickname)) this.s.members.push({ ...m, id: 'm' + this.s.members.length, sort_order: this.s.members.length });
    // fill in faces provided at load time (demo build), without touching ones set in the app
    const avatars: Record<string, string> = (window as any).__DEMO_AVATARS ?? {};
    for (const m of this.s.members) if (avatars[m.nickname]) m.avatar_data = avatars[m.nickname];
  }
  private save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* ignore */ }
  }
  private log(entity: string, entity_id: string, action: AuditEntry['action'], before: any, after: any) {
    this.s.audit.unshift({ id: this.s.audit.length + 1, at: new Date().toISOString(), actor_id: this.s.me, entity, entity_id, action, before, after });
  }
  private isAdmin() { return this.s.members.find((m) => m.id === this.s.me)?.role === 'admin'; }
  private need(cond: boolean, code = 'no_permis') { if (!cond) throw new Error(code); }

  async init() { return this.s.me; }
  async roster() {
    return this.s.members.filter((m) => m.active).map((m) => ({ id: m.id, nickname: m.nickname, avatar_data: m.avatar_data, has_pin: !!this.s.pins[m.id] }));
  }
  async join(_code: string, memberId: string, pin: string) {
    this.need(/^\d{4}$/.test(pin), 'pin_invalid');
    if (this.s.pins[memberId]) this.need(this.s.pins[memberId] === pin, 'pin_incorrecte');
    else this.s.pins[memberId] = pin;
    this.s.me = memberId; this.save(); return memberId;
  }
  async leave() { this.s.me = null; this.save(); }

  async loadAll(): Promise<AppData> {
    const c = structuredClone(this.s);
    return { members: c.members, kids: c.kids, eventTypes: c.eventTypes, meetups: c.meetups.filter((m) => !m.deleted_at), adjustments: c.adjustments };
  }
  async saveMeetup(m: MeetupDraft, attendance: Attendance[]) {
    if (m.id) {
      const cur = this.s.meetups.find((x) => x.id === m.id)!;
      this.need(this.isAdmin() || cur.created_by === this.s.me);
      const before = structuredClone(cur);
      Object.assign(cur, { date: m.date, start_time: m.start_time, type_id: m.type_id, comment: m.comment, attendance });
      this.log('att_meetups', cur.id, 'update', before, cur);
    } else {
      const row = { ...m, id: uid(), created_by: this.s.me, created_at: new Date().toISOString(), deleted_at: null, attendance } as any;
      this.s.meetups.unshift(row); this.log('att_meetups', row.id, 'insert', null, row);
    }
    this.s.meetups.sort((a, b) => b.date.localeCompare(a.date)); this.save();
  }
  async deleteMeetup(id: string) {
    const cur = this.s.meetups.find((x) => x.id === id)!;
    this.need(this.isAdmin() || cur.created_by === this.s.me);
    cur.deleted_at = new Date().toISOString(); this.log('att_meetups', id, 'update', null, cur); this.save();
  }
  async addAdjustment(a: any) {
    const row = { ...a, id: uid(), created_by: this.s.me, created_at: new Date().toISOString() };
    this.s.adjustments.unshift(row); this.log('att_adjustments', row.id, 'insert', null, row); this.save();
  }
  async deleteAdjustment(id: string) {
    const cur = this.s.adjustments.find((x) => x.id === id)!;
    this.need(this.isAdmin() || cur.created_by === this.s.me);
    this.s.adjustments = this.s.adjustments.filter((x) => x.id !== id); this.log('att_adjustments', id, 'delete', cur, null); this.save();
  }
  async audit(limit: number) { return this.s.audit.slice(0, limit); }

  private upsert(list: any[], row: any, entity: string) {
    this.need(this.isAdmin(), 'nomes_admin');
    if (row.id) { const cur = list.find((x) => x.id === row.id); const before = { ...cur }; Object.assign(cur, row); this.log(entity, row.id, 'update', before, cur); }
    else { const r = { active: true, sort_order: list.length, ...row, id: uid() }; list.push(r); this.log(entity, r.id, 'insert', null, r); }
    this.save();
  }
  async saveMember(m: any) { this.upsert(this.s.members, { role: 'member', avatar_data: null, real_name: null, ...m }, 'members'); }
  async saveKid(k: any) { this.upsert(this.s.kids, k, 'member_kids'); }
  async deleteKid(id: string) { this.need(this.isAdmin(), 'nomes_admin'); this.s.kids = this.s.kids.filter((k) => k.id !== id); this.save(); }
  async saveEventType(t: any) { this.upsert(this.s.eventTypes, t, 'att_event_types'); }
  async resetPin(memberId: string) { this.need(this.isAdmin(), 'nomes_admin'); delete this.s.pins[memberId]; this.save(); }
  async setGroupCode() { this.need(this.isAdmin(), 'nomes_admin'); }

  async tierGames(): Promise<TierGame[]> {
    return this.s.tiers.map((t) => {
      const mine = this.s.guesses.find((g) => g.game_id === t.id && g.member_id === this.s.me);
      const all = this.s.guesses.filter((g) => g.game_id === t.id);
      const see = t.creator_id === this.s.me || !!mine;
      return {
        id: t.id, placements: t.placements, candidates: t.candidates, created_at: t.created_at,
        is_creator: t.creator_id === this.s.me, my_category: mine?.category_index ?? null, my_creator_guess: mine?.creator_guess_id ?? null,
        real_index: see ? t.real_index : null, creator_id: see ? t.creator_id : null,
        guesses: all.length, correct: all.filter((g) => g.correct_category).length,
      };
    }).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  async tierCreate(placements: any, categories: string[], realIndex: number) {
    this.need(categories.length >= 3 && categories.length <= 5, 'cal_3_a_5_categories');
    const order = categories.map((_, i) => i).sort(() => Math.random() - 0.5);
    const id = uid();
    this.s.tiers.push({ id, placements, candidates: order.map((i) => categories[i].trim()), created_at: new Date().toISOString(), creator_id: this.s.me!, real_index: order.indexOf(realIndex) });
    this.save(); return id;
  }
  async tierGuess(gameId: string, category: number, creatorId: string | null) {
    const t = this.s.tiers.find((x) => x.id === gameId)!;
    this.need(t.creator_id !== this.s.me, 'ets_el_creador');
    this.need(!this.s.guesses.some((g) => g.game_id === gameId && g.member_id === this.s.me), 'ja_has_votat');
    const r = { real_index: t.real_index, creator_id: t.creator_id, correct_category: category === t.real_index, correct_creator: creatorId === t.creator_id };
    this.s.guesses.push({ game_id: gameId, member_id: this.s.me!, category_index: category, creator_guess_id: creatorId, correct_category: r.correct_category, correct_creator: r.correct_creator });
    this.save(); return r;
  }
  async tierLeaderboard() {
    return this.s.members.filter((m) => m.active).map((m) => {
      const g = this.s.guesses.filter((x) => x.member_id === m.id);
      const created = this.s.tiers.filter((t) => t.creator_id === m.id);
      let pts = g.reduce((s, x) => s + (x.correct_category ? 3 : 0) + (x.correct_creator ? 2 : 0), 0);
      for (const t of created) {
        const gs = this.s.guesses.filter((x) => x.game_id === t.id); const ok = gs.filter((x) => x.correct_category).length;
        if (gs.length > 0 && ok > 0 && ok < gs.length) pts += 3;
      }
      return { member_id: m.id, points: pts, games_played: g.length, games_created: created.length };
    });
  }
  async tierDelete(gameId: string) {
    const t = this.s.tiers.find((x) => x.id === gameId)!;
    this.need(this.isAdmin() || t.creator_id === this.s.me);
    this.s.tiers = this.s.tiers.filter((x) => x.id !== gameId); this.s.guesses = this.s.guesses.filter((g) => g.game_id !== gameId); this.save();
  }  private get tc() { return (this.s.tierComments ??= []); }
  private tierCan(gameId: string) {
    const t = this.s.tiers.find((x) => x.id === gameId);
    return !!t && (t.creator_id === this.s.me || this.s.guesses.some((g) => g.game_id === gameId && g.member_id === this.s.me));
  }
  async tierComments(gameId: string) {
    if (!this.tierCan(gameId)) return [];
    return this.tc.filter((c) => c.game_id === gameId).map(({ game_id: _, ...c }) => c);
  }
  async tierCommentCounts() {
    const r: Record<string, number> = {};
    for (const c of this.tc) r[c.game_id] = (r[c.game_id] ?? 0) + 1;
    return r;
  }
  async tierCommentAdd(gameId: string, body: string) {
    this.need(!!this.s.me, 'no_membre'); this.need(this.s.tiers.some((t) => t.id === gameId), 'joc_desconegut');
    this.need(this.tierCan(gameId), 'respon_primer');
    const b = body.trim(); this.need(b.length >= 1 && b.length <= 500, 'comentari_invalid');
    const id = uid(); this.tc.push({ id, game_id: gameId, member_id: this.s.me!, body: b, created_at: new Date().toISOString() }); this.save(); return id;
  }
  async tierCommentDelete(id: string) {
    const c = this.tc.find((x) => x.id === id); this.need(!!c && (c.member_id === this.s.me || this.isAdmin()));
    this.s.tierComments = this.tc.filter((x) => x.id !== id); this.save();
  }


  private get nm() { return (this.s.nm ??= []); }
  private get nmPlays() { return (this.s.nmPlays ??= []); }
  async nmMatches(): Promise<NmMatch[]> {
    return this.nm.map((m) => {
      const p = this.nmPlays.find((x) => x.match_id === m.id && x.member_id === this.s.me);
      const see = m.creator_id === this.s.me || !!p?.finished;
      const fin = this.nmPlays.filter((x) => x.match_id === m.id && x.finished);
      return { id: m.id, items: m.items, created_at: m.created_at, is_creator: m.creator_id === this.s.me,
        creator_id: m.creator_id, my_answers: p?.answers ?? null, my_finished: !!p?.finished, my_lost_at: p?.lost_at ?? null,
        creator_answers: see ? m.answers : null, players: fin.length, winners: fin.filter((x) => x.lost_at === null).length };
    }).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  async nmCreate(items: NmMatch['items'], answers: number[]) {
    this.need(answers.length === items.length, 'respostes_incompletes');
    const id = uid(); this.nm.push({ id, items, answers, creator_id: this.s.me!, created_at: new Date().toISOString() }); this.save(); return id;
  }
  async nmAnswer(matchId: string, q: number, option: number) {
    const m = this.nm.find((x) => x.id === matchId); this.need(!!m, 'joc_desconegut');
    this.need(m!.creator_id !== this.s.me, 'ets_el_creador');
    let p = this.nmPlays.find((x) => x.match_id === matchId && x.member_id === this.s.me);
    if (!p) { p = { match_id: matchId, member_id: this.s.me!, answers: [], lost_at: null, finished: false }; this.nmPlays.push(p); }
    this.need(!p.finished, 'ja_has_votat'); this.need(q === p.answers.length, 'ordre_incorrecte');
    const same = m!.answers[q] === option, last = q + 1 === m!.answers.length;
    p.answers.push(option); if (same) p.lost_at = q; p.finished = same || last; this.save();
    return { same, creator_option: m!.answers[q], done: p.finished, won: !same && last };
  }
  async nmResults(matchId: string) {
    const m = this.nm.find((x) => x.id === matchId)!;
    const me = this.nmPlays.find((x) => x.match_id === matchId && x.member_id === this.s.me);
    if (!(m.creator_id === this.s.me || me?.finished)) return [];
    return this.nmPlays.filter((x) => x.match_id === matchId && x.finished);
  }
  async nmLeaderboard() {
    return this.s.members.filter((m) => m.active).map((m) => {
      const pl = this.nmPlays.filter((x) => x.member_id === m.id && x.finished);
      const wins = pl.filter((x) => x.lost_at === null).length;
      const trapped = this.nmPlays.filter((x) => x.finished && x.lost_at !== null && this.nm.find((n) => n.id === x.match_id)?.creator_id === m.id).length;
      return { member_id: m.id, points: wins * 3 + trapped, wins, played: pl.length, trapped };
    });
  }
  async nmDelete(matchId: string) {
    const m = this.nm.find((x) => x.id === matchId)!; this.need(this.isAdmin() || m.creator_id === this.s.me);
    this.s.nm = this.nm.filter((x) => x.id !== matchId); this.s.nmPlays = this.nmPlays.filter((x) => x.match_id !== matchId); this.save();
  }

  private get fs() { return (this.s.fs ??= []); }
  async fsRanking(from: string | null) {
    return this.s.members.filter((m) => m.active).map((m) => {
      const v = this.fs.filter((x) => x.target_id === m.id && (!from || x.day >= from));
      const avg = (k: 'fdp' | 'sub') => (v.length ? Math.round((v.reduce((a, x) => a + x[k], 0) / v.length) * 100) / 10 : null);
      return { member_id: m.id, fdp_pct: avg('fdp'), sub_pct: avg('sub'), votes: v.length };
    });
  }
  async fsVotes(f: FsVoteFilter) {
    return this.fs.filter((x) => (!f.day || x.day === f.day) && (!f.from || x.day >= f.from) && (!f.voter || x.voter_id === f.voter) && (!f.target || x.target_id === f.target))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, f.limit ?? 500);
  }
  async fsVote(votes: FsVoteDraft[]) {
    const me = this.s.me; this.need(!!me, 'no_membre'); this.need(votes.length > 0, 'vot_invalid');
    const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    for (const v of votes) {
      this.need(v.target !== me, 'vot_a_tu_mateix');
      this.need(!!this.s.members.find((m) => m.id === v.target && m.active), 'membre_desconegut');
      this.need(Number.isInteger(v.fdp) && v.fdp >= 0 && v.fdp <= 10, 'vot_invalid');
      this.need(!this.fs.some((x) => x.day === day && x.voter_id === me && x.target_id === v.target), 'ja_votat_avui');
    }
    for (const v of votes) this.fs.push({ id: uid(), day, voter_id: me!, target_id: v.target, fdp: v.fdp, sub: 10 - v.fdp, created_at: new Date().toISOString() });
    this.save(); return votes.length;
  }
  async fsDelete(voteId: string) {
    this.need(this.isAdmin(), 'nomes_admin'); this.s.fs = this.fs.filter((x) => x.id !== voteId); this.save();
  }

  // ── enquesta del dia (same rules as the SQL functions) ──
  private get eqQ() { return (this.s.eqQueue ??= []); }
  private get eqD() { return (this.s.eqDays ??= []); }
  private get eqV() { return (this.s.eqVotes ??= []); }
  private madrid() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }); }
  private eqEnsure(day: string) {
    let d = this.eqD.find((x) => x.day === day);
    if (d) return d;
    const q = this.eqQ.filter((x) => !x.used_on).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (q) { q.used_on = day; d = { day, question: q.question, options: q.options, author_id: q.author_id, bank_id: null }; }
    else {
      const last = (id: number) => this.eqD.filter((x) => x.bank_id === id).map((x) => x.day).sort().pop() ?? '';
      const b = [...BANK].sort((a, c) => last(a.id).localeCompare(last(c.id)) || Math.random() - 0.5)[0];
      d = { day, question: b.q, options: [...b.options], author_id: null, bank_id: b.id };
    }
    this.eqD.push(d); this.save(); return d;
  }
  async eqState(): Promise<EqState> {
    this.need(!!this.s.me, 'no_membre');
    const day = this.madrid(), d = this.eqEnsure(day);
    return { day, question: d.question, options: d.options, author_id: d.author_id,
      my_vote: this.eqV.find((v) => v.day === day && v.member_id === this.s.me)?.option ?? null,
      answers: this.eqV.filter((v) => v.day === day).length, pending: this.eqQ.filter((x) => !x.used_on).length };
  }
  async eqVote(option: number) {
    this.need(!!this.s.me, 'no_membre'); this.need(Number.isInteger(option) && option >= 0 && option <= 3, 'vot_invalid');
    const day = this.madrid(); this.eqEnsure(day);
    this.need(!this.eqV.some((v) => v.day === day && v.member_id === this.s.me), 'ja_respost_avui');
    this.eqV.push({ day, member_id: this.s.me!, option, created_at: new Date().toISOString() }); this.save();
  }
  async eqResults(day: string) {
    const mine = this.eqV.some((v) => v.day === day && v.member_id === this.s.me);
    if (!(day < this.madrid() || mine)) return [];
    return this.eqV.filter((v) => v.day === day).map((v) => ({ member_id: v.member_id, option: v.option }));
  }
  async eqHistory(limit: number): Promise<EqDay[]> {
    const today = this.madrid();
    return this.eqD.filter((d) => d.day < today).sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit).map((d) => ({
      day: d.day, question: d.question, options: d.options, author_id: d.author_id,
      counts: [0, 1, 2, 3].map((i) => this.eqV.filter((v) => v.day === d.day && v.option === i).length),
      my_vote: this.eqV.find((v) => v.day === d.day && v.member_id === this.s.me)?.option ?? null,
    }));
  }
  async eqQueue(): Promise<EqQueued[]> {
    return this.eqQ.filter((x) => !x.used_on).sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((x, i) => ({ id: x.id, author_id: x.author_id, question: x.question, options: x.options, created_at: x.created_at, queue_pos: i + 1 }))
      .filter((x) => x.author_id === this.s.me || this.isAdmin());
  }
  async eqAdd(question: string, options: string[]) {
    this.need(!!this.s.me, 'no_membre');
    const q = question.trim(), o = options.map((x) => x.trim());
    this.need(q.length >= 3 && q.length <= 200 && o.length === 4 && o.every((x) => x.length >= 1 && x.length <= 80)
      && new Set(o.map((x) => x.toLowerCase())).size === 4, 'pregunta_invalida');
    this.need(this.eqQ.filter((x) => x.author_id === this.s.me && !x.used_on).length < 10, 'massa_preguntes');
    const id = uid(); this.eqQ.push({ id, author_id: this.s.me!, question: q, options: o, created_at: new Date().toISOString(), used_on: null }); this.save(); return id;
  }
  async eqDelete(id: string) {
    const q = this.eqQ.find((x) => x.id === id && !x.used_on);
    this.need(!!q && (q.author_id === this.s.me || this.isAdmin()));
    this.s.eqQueue = this.eqQ.filter((x) => x.id !== id); this.save();
  }
  async pushSubscribe(sub: PushSub) {
    this.need(!!this.s.me, 'no_membre');
    this.s.push = [...(this.s.push ?? []).filter((x) => x.endpoint !== sub.endpoint), { ...sub, member_id: this.s.me! }]; this.save();
  }
  async pushUnsubscribe(endpoint: string) {
    this.s.push = (this.s.push ?? []).filter((x) => x.endpoint !== endpoint); this.save();
  }

  // ── tier del dia (same rules as the SQL functions) ──
  private get tdQ() { return (this.s.tdQueue ??= []); }
  private get tdD() { return (this.s.tdDays ??= []); }
  private get tdV() { return (this.s.tdVotes ??= []); }
  private get tdC() { return (this.s.tdComments ??= []); }
  private tdEnsure(day: string) {
    let d = this.tdD.find((x) => x.day === day);
    if (d) return d;
    const q = this.tdQ.filter((x) => !x.used_on).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (q) { q.used_on = day; d = { day, category: q.category, author_id: q.author_id, bank_id: null }; }
    else {
      const last = (id: number) => this.tdD.filter((x) => x.bank_id === id).map((x) => x.day).sort().pop() ?? '';
      const b = [...TD_BANK].sort((a, c) => last(a.id).localeCompare(last(c.id)) || a.id - c.id)[0];
      d = { day, category: b.category, author_id: null, bank_id: b.id };
    }
    this.tdD.push(d); this.save(); return d;
  }
  private tdVoted(day: string) { return this.tdV.some((v) => v.day === day && v.voter_id === this.s.me); }
  async tdState(): Promise<TdState> {
    this.need(!!this.s.me, 'no_membre');
    const day = this.madrid(), d = this.tdEnsure(day);
    return { day, category: d.category, author_id: d.author_id, voted: this.tdVoted(day),
      voters: new Set(this.tdV.filter((v) => v.day === day).map((v) => v.voter_id)).size, pending: this.tdQ.filter((x) => !x.used_on).length };
  }
  async tdVote(placements: Placements) {
    this.need(!!this.s.me, 'no_membre');
    const day = this.madrid(); this.tdEnsure(day);
    this.need(!this.tdVoted(day), 'ja_respost_avui');
    const pairs = (Object.keys(placements) as Tier[]).flatMap((t) => placements[t].map((id) => ({ t, id })));
    const want = this.s.members.filter((m) => m.active && m.id !== this.s.me).map((m) => m.id).sort();
    const got = pairs.map((p) => p.id).sort();
    this.need(JSON.stringify(want) === JSON.stringify(got), 'tria_invalida');
    for (const p of pairs) this.tdV.push({ day, voter_id: this.s.me!, target_id: p.id, tier: p.t });
    this.save();
  }
  async tdResults(day: string): Promise<TdResult[]> {
    if (!(day < this.madrid() || this.tdVoted(day))) return [];
    const m = new Map<string, TdResult>();
    for (const v of this.tdV.filter((x) => x.day === day)) {
      const k = v.target_id + v.tier;
      m.set(k, { target_id: v.target_id, tier: v.tier, n: (m.get(k)?.n ?? 0) + 1 });
    }
    return [...m.values()];
  }
  async tdMyVote(day: string) {
    return this.tdV.filter((v) => v.day === day && v.voter_id === this.s.me).map((v) => ({ target_id: v.target_id, tier: v.tier }));
  }
  async tdVotes(day: string) {
    if (!(day < this.madrid() || this.tdVoted(day))) return [];
    return this.tdV.filter((v) => v.day === day).map((v) => ({ voter_id: v.voter_id, target_id: v.target_id, tier: v.tier }));
  }
  async tdHistory(limit: number): Promise<TdDay[]> {
    const today = this.madrid();
    return this.tdD.filter((d) => d.day < today).sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit).map((d) => ({
      day: d.day, category: d.category, author_id: d.author_id,
      voters: new Set(this.tdV.filter((v) => v.day === d.day).map((v) => v.voter_id)).size, voted: this.tdVoted(d.day),
    }));
  }
  async tdQueue(): Promise<TdQueued[]> {
    return this.tdQ.filter((x) => !x.used_on).sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((x, i) => ({ id: x.id, author_id: x.author_id, category: x.category, created_at: x.created_at, queue_pos: i + 1 }))
      .filter((x) => x.author_id === this.s.me || this.isAdmin());
  }
  async tdAdd(category: string) {
    this.need(!!this.s.me, 'no_membre');
    const c = category.trim(); this.need(c.length >= 3 && c.length <= 120, 'categoria_invalida');
    this.need(this.tdQ.filter((x) => x.author_id === this.s.me && !x.used_on).length < 10, 'massa_preguntes');
    const id = uid(); this.tdQ.push({ id, author_id: this.s.me!, category: c, created_at: new Date().toISOString(), used_on: null }); this.save(); return id;
  }
  async tdDelete(id: string) {
    const q = this.tdQ.find((x) => x.id === id && !x.used_on);
    this.need(!!q && (q.author_id === this.s.me || this.isAdmin()));
    this.s.tdQueue = this.tdQ.filter((x) => x.id !== id); this.save();
  }
  private tdCan(day: string) { return this.tdD.some((d) => d.day === day) && (day < this.madrid() || this.tdVoted(day)); }
  async tdComments(day: string) {
    if (!this.tdCan(day)) return [];
    return this.tdC.filter((c) => c.day === day).map(({ day: _, ...c }) => c);
  }
  async tdCommentCount(day: string) { return this.tdC.filter((c) => c.day === day).length; }
  async tdCommentAdd(day: string, body: string) {
    this.need(!!this.s.me, 'no_membre'); this.need(this.tdCan(day), 'respon_primer');
    const b = body.trim(); this.need(b.length >= 1 && b.length <= 500, 'comentari_invalid');
    const id = uid(); this.tdC.push({ id, day, member_id: this.s.me!, body: b, created_at: new Date().toISOString() }); this.save(); return id;
  }
  async tdCommentDelete(id: string) {
    const c = this.tdC.find((x) => x.id === id); this.need(!!c && (c.member_id === this.s.me || this.isAdmin()));
    this.s.tdComments = this.tdC.filter((x) => x.id !== id); this.save();
  }
}
