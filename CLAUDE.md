# Som joves però no tant — context for Claude

Web app for Arnau's friend group (12 members). UI 100% in **Catalan**, mobile-first. Talk to Arnau in Catalan, concise and decisive. He is "Escarpa", the admin.

- Live: https://escapa12.github.io/som-joves/ (join link: `#/join/<group code>`, the code is private: never commit it)
- Repo: github.com/escapa12/som-joves, branch `main`. Push to `main` → GitHub Actions (tests → build → Pages) → live in 1–2 min.
- Backend: Supabase project `som-joves` (EU), https://bajaggfebebhgykhupfm.supabase.co, anonymous sign-ins ON. Free tier: pauses after 7 days idle.

## Stack & layout
Vite + Preact + TypeScript. `src/core/` (api interface, `supabaseApi.ts`, `demoApi.ts` localStorage backend, store, types), `src/shell/` (home, join, members, audit), `src/ui/` (components, `styles.css`), `src/modules/<id>/` (one mini-game each, `ModuleDef` in `src/core/registry.ts`, listed in `src/modules/index.ts`).

Modules:
- `assistencia`: attendance ranking (`att_` tables, points rules in `scoring.ts`, kids multiplier ×2^kids).
- `tiers`: tier list game (`tier_`): guess hidden category + author. **Legacy** (`legacy: true`): off the home screen, listed in #/antics ("🕹️ Jocs antics", footer link).
- `formatgets` = **Seny i Rauxa** in the UI: daily trivial (`tv_`). Days alternate 🧠 Seny = coneixement (4 questions, 10 s each: lèxic, mates, geo, cultura general; server-side clock; «No ho sé» = wrong + full time; a round started and left unanswered (back, reload, closed app) is lost: client sends a null answer on leave, and `tv_start` closes it with 0 if it never arrived) / 🔥 Rauxa = sentits (`kind = 'sensorial'`: 6 rounds, one of each game in fixed order ovelles (shown as «Contar polles»: cartoon doodles drawn on canvas), tempo, angle, split=Fraccions, track, esquiva; angle and split have a 20 s limit (`TimeLimit` in games.tsx sends what's on screen at 0; `tv_answer` gives 0 past 22.5 s) (drag to dodge accelerating balls, score 100·(1−e^(−s/5)) for s seconds survived); score /100 each = 100·exp(−½(err/tol)²), only a perfect answer gets 100 (error measured at the precision shown — whole degrees, 0.1 %, whole units, ms — any error ≤ 99, rounded down; `gauss` / `tv_gauss`, since 2026-12-12); tempo = rhythm only: mean |interval − beat| over 8 intervals, the 1st one from the last reference beat (so a late entry counts once), tol 40 ms, see `tempoStats` (since 2026-12-12; before it was 65 % rhythm + 35 % alignment); result screen = `TempoChart` (error of each interval); Fraccions targets are always fractions). Day winner(s) get a cheese wedge; 6 + 6 wins the season. Winners/seasons computed client-side in `logic.ts` from `tv_history()`. Question banks: `src/modules/formatgets/bank/*.json` → run `node scripts/gen-formatgets-sql.ts` to regenerate the `tv_bank` block in schema.sql. Entrena (practice) = attempts/day per device = your position in the last closed Rauxa (`trainLimit` in stats.ts: 1st → 1, 2nd → 2…, ties share the better position; didn't play → 3); localStorage, not announced; then a 'putu tryhard' message that explains the rule; unlimited in demo mode. Demo mode has a 🧪 tool to switch today's challenge (Seny / Rauxa). Main page: today's table always complete (`tv_board(day)`, totals only, hidden until you've finished today's challenge: before that only the number of players), last 4 days + #/formatgets/dies (20/page), minimal cracks faces, Entrena in one row, rules behind the (?) button. Stats page #/formatgets/stats (`StatsPage.tsx`, pure logic + awards in `stats.ts`, data from `tv_stats()` = per member × category/game over closed days + `tv_history()`; «Per prova» table per category/game from `tv_rounds()` = every answered round of closed days, computed in `buildProva`). Day page: each round's answers sorted best first (`roundOrder`). Daily pop-up (`DailyPopup`): first visit of the day per device (localStorage `somjoves-tv-popup`) shows the last closed day's champion(s) with a crown + top 6; it also carries «Novetats» (`NEWS`, shown until seen: bump `NEWS_ID` when adding news).
- `enquesta` (`eq_`, comments in `eq_comments`), `tierdia` (`td_`).
- `nomateix`: No diguis el mateix (`nm_`): 5 questions, lose if you match the creator. **Legacy**: only in #/antics.
- Floating 😈 button (top right, every screen) = `FdpQuick` in `fdps`: overlay vote grid; the phone's back closes it.
- `fdps`: Fill de puta o Subnormal (`fs_`): one 0–10 vote per person per day (10 = 😈 fill de puta, 0 = 🤪 subnormal, sub = 10 − fdp), public votes, split-bar ranking.

## Rules when changing things
- Arnau develops on macOS (case-insensitive file names): never put two files whose names differ only by case in one folder (`Stats.tsx` + `stats.ts` gave a blank page in `npm run dev` on the Mac).
- Every API method must exist in **both** `supabaseApi.ts` and `demoApi.ts`.
- DB changes go in `supabase/schema.sql`, must be **idempotent** and **additive** (old app versions in open tabs still hit the same DB: never rename/drop what the live app uses). Tables prefixed per module, RLS with `is_member()` / `is_admin()`, writes via `security definer` RPCs with `set search_path = public, extensions`, function bodies quoted with `$fn$`.
- Deploy order: **run the SQL in Supabase first, then push**.
- Before committing: `npx tsc --noEmit && npm test && npm run build`. Check UI in demo mode (`npm run dev`, no `VITE_` vars in `.env.local` → localStorage demo, never touches prod).
- New players are added in the app (Membres → ＋), not in code. Private seed `supabase/seed.local.sql` is gitignored.

## Running SQL on production
Connection string lives in `.env.local` as `SUPABASE_DB_URL=postgresql://...` (Supabase → Connect → Session pooler). Do NOT put `VITE_SUPABASE_*` there or `npm run dev` will use prod.
```bash
set -a; source .env.local; set +a
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql
```
Ask Arnau before any destructive SQL (delete/update of real data).

- Seny i Rauxa — guaranteed cheese (from 2026-12-15, `SURE_FROM` in logic.ts): Rauxa ≥ 500/600 or Seny all correct wins a wedge on top of the day's winner (`winners(kind, board, day)`). Tempo: beat times come from the audio clock (`getOutputTimestamp`/outputLatency), not from when the click was scheduled.
- Contar polles (`ovelles`): from 2026-12-15 each day's params carry `theme` = polles | pits | conys (random, same for everyone; old days without it = polles). Drawings in games.tsx (`DRAW`), nouns in logic.ts (`OV_NOUN`), SQL tv_ensure_day + expected text mirror it.
- Contar polles mixes (from 2026-12-15, `genOvelles` / tv_ensure_day): 40 % one kind, 40 % two, 20 % three; `theme` is counted, `others` = decoys; counts all different, total ≤ 120.
- Seny = 6 questions from 2026-12-17 (`SIX_FROM`, `knowCats(day)`): + esports (idx 4, bank/esports.json: Barça, NBA, Catalunya, general; never Madrid, never ACB) and cultura = Cultura: música, cinema, some literature (idx 5, bank/cultura.json; literature less often). Rounds per day in SQL = `tv_day_rounds(day)` (count of items).
- Superdiumenge (kind 'super'): only the Sundays listed in `SUPER_DAYS` (logic.ts) / `tv_super_for()` (SQL) — each has hand-built special tests; others are normal days. 2026-12-20: 10 «Banderes de mentida» (idx 0–9, choice Existeix/És inventada, fakes = real flag + fx mirror x/y or hue hNNN, pools in bank/banderes.json → tv_flags; warm-up FR + ES mirrored never asked) + «La paperera» (idx 10, client-side game in games.tsx, physics `paperThrow`, answer = [{in, v}] ×10, 1 point per basket, ms 0). Score /20, ties by time. Winner(s) get a wildcard wedge: `tv_wild` / `tv_wild_pick(day, kind)`, `DayRow.wild`; not counted until chosen. Sunday roulette pop-up `SuperSpin` lands on `seny`/`rauxa` of the SuperDef. Server branches per item (`data ? 'input'`), not per day kind. tv_stats / tv_rounds skip super days.
