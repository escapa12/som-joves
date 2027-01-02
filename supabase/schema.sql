-- Som joves però no tant — Supabase schema
-- Run once in Supabase → SQL Editor. Safe to re-run (idempotent where possible).
-- Requires: Authentication → Sign In / Providers → "Allow anonymous sign-ins" ON.

-- Supabase installs pgcrypto in the `extensions` schema; locally it may be in public. Functions use search_path public, extensions.
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
set search_path = public, extensions;

-- ───────────────────────── Core ─────────────────────────
create table if not exists app_config (
  id int primary key default 1 check (id = 1),
  group_code_hash text not null
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  nickname text not null unique,
  real_name text,
  avatar_data text,                 -- data:image/webp;base64,...
  role text not null default 'member' check (role in ('admin','member')),
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists member_secrets (
  member_id uuid primary key references members(id) on delete cascade,
  pin_hash text not null
);

create table if not exists devices (
  auth_uid uuid primary key,
  member_id uuid not null references members(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists member_kids (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  name text,
  born_on date                       -- null = counts for all dates
);

create table if not exists audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  entity text not null,
  entity_id text,
  action text not null,
  before jsonb,
  after jsonb
);

-- ───────────────────────── Assistència ─────────────────────────
create table if not exists att_event_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '📍',
  rule jsonb not null default '{"kind":"fixed","points":1}',
  active boolean not null default true,
  sort_order int not null default 0
);

create table if not exists att_meetups (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  start_time time,
  type_id uuid not null references att_event_types(id),
  comment text,
  created_by uuid references members(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists att_attendance (
  meetup_id uuid not null references att_meetups(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  sleep_time time,
  won boolean,
  primary key (meetup_id, member_id)
);

create table if not exists att_adjustments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  points numeric not null,
  reason text not null check (length(trim(reason)) > 0),
  date date not null default current_date,
  created_by uuid references members(id),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Joc de tiers ─────────────────────────
create table if not exists tier_games (
  id uuid primary key default gen_random_uuid(),
  placements jsonb not null,          -- {"S":[member ids],"A":[],...,"E":[]}
  candidates jsonb not null,          -- ["cat 1","cat 2",...] 3..5, shuffled
  created_at timestamptz not null default now()
);

create table if not exists tier_secrets (
  game_id uuid primary key references tier_games(id) on delete cascade,
  creator_id uuid not null references members(id),
  real_index int not null
);

create table if not exists tier_guesses (
  game_id uuid not null references tier_games(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  category_index int not null,
  creator_guess_id uuid references members(id),
  correct_category boolean not null,
  correct_creator boolean not null,
  at timestamptz not null default now(),
  primary key (game_id, member_id)
);

-- ───────────────────────── Helpers ─────────────────────────
create or replace function current_member() returns uuid
language sql stable security definer set search_path = public, extensions as $fn$
  select member_id from devices where auth_uid = auth.uid()
$fn$;

create or replace function is_member() returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select exists(select 1 from devices d join members m on m.id = d.member_id
                where d.auth_uid = auth.uid() and m.active)
$fn$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select exists(select 1 from devices d join members m on m.id = d.member_id
                where d.auth_uid = auth.uid() and m.role = 'admin')
$fn$;

-- Brute-force protection: failed code / PIN attempts are logged and limited.
create table if not exists auth_attempts (
  id bigserial primary key,
  auth_uid uuid,
  member_id uuid,
  kind text not null,               -- 'code' | 'pin'
  at timestamptz not null default now()
);
alter table auth_attempts enable row level security;
create index if not exists auth_attempts_idx on auth_attempts (kind, at);

create or replace function too_many_attempts(p_kind text, p_member uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select case when p_kind = 'pin'
    then (select count(*) from auth_attempts where kind = 'pin' and member_id = p_member and at > now() - interval '15 minutes') >= 5
    else (select count(*) from auth_attempts where kind = 'code' and auth_uid = auth.uid() and at > now() - interval '15 minutes') >= 10
  end
$fn$;

-- Public (pre-login) roster: only nickname + avatar, after checking the group code.
-- Wrong code → empty result (and the attempt is logged; 10 wrong codes in 15 min → 'massa_intents').
drop function if exists roster_for_code(text);
create or replace function roster_for_code(p_code text)
returns table(id uuid, nickname text, avatar_data text, has_pin boolean)
language plpgsql volatile security definer set search_path = public, extensions as $fn$
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  if too_many_attempts('code', null) then raise exception 'massa_intents'; end if;
  if not exists(select 1 from app_config where group_code_hash = crypt(p_code, group_code_hash)) then
    insert into auth_attempts(auth_uid, kind) values (auth.uid(), 'code');
    return;
  end if;
  return query
    select m.id, m.nickname, m.avatar_data, (s.member_id is not null)
    from members m left join member_secrets s on s.member_id = m.id
    where m.active order by m.sort_order, m.nickname;
end $fn$;

-- Join: first time sets the PIN, afterwards verifies it. Binds this anonymous auth user to the member.
-- Wrong PIN → returns null (attempt logged; 5 wrong PINs for a member in 15 min → 'massa_intents').
create or replace function join_group(p_code text, p_member uuid, p_pin text)
returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_hash text;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  if not exists(select 1 from app_config where group_code_hash = crypt(p_code, group_code_hash)) then
    raise exception 'codi_incorrecte';
  end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'pin_invalid'; end if;
  if not exists(select 1 from members where id = p_member and active) then raise exception 'membre_desconegut'; end if;
  if too_many_attempts('pin', p_member) then raise exception 'massa_intents'; end if;
  select pin_hash into v_hash from member_secrets where member_id = p_member;
  if v_hash is null then
    insert into member_secrets(member_id, pin_hash) values (p_member, crypt(p_pin, gen_salt('bf')));
  elsif v_hash <> crypt(p_pin, v_hash) then
    insert into auth_attempts(auth_uid, member_id, kind) values (auth.uid(), p_member, 'pin');
    return null;
  end if;
  insert into devices(auth_uid, member_id) values (auth.uid(), p_member)
    on conflict (auth_uid) do update set member_id = excluded.member_id, created_at = now();
  return p_member;
end $fn$;

create or replace function leave_group() returns void
language sql security definer set search_path = public, extensions as $fn$
  delete from devices where auth_uid = auth.uid()
$fn$;

create or replace function admin_reset_pin(p_member uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not is_admin() then raise exception 'nomes_admin'; end if;
  delete from member_secrets where member_id = p_member;
  delete from devices where member_id = p_member;
  delete from auth_attempts where member_id = p_member;
end $fn$;

create or replace function admin_set_group_code(p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not is_admin() then raise exception 'nomes_admin'; end if;
  update app_config set group_code_hash = crypt(p_code, gen_salt('bf')) where id = 1;
end $fn$;

-- ───────────────────────── Audit trigger ─────────────────────────
create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_id text;
begin
  v_id := coalesce(
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id',
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'meetup_id');
  insert into audit_log(actor_id, entity, entity_id, action, before, after)
  values (current_member(), tg_table_name, v_id, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) - 'avatar_data' end,
          case when tg_op <> 'DELETE' then to_jsonb(new) - 'avatar_data' end);
  return coalesce(new, old);
end $fn$;

do $fn$ declare t text; begin
  foreach t in array array['members','member_kids','att_event_types','att_meetups','att_attendance','att_adjustments'] loop
    execute format('drop trigger if exists audit_%1$s on %1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function audit_trigger()', t);
  end loop;
end $fn$;

-- ───────────────────────── Tier RPCs ─────────────────────────
create or replace function tier_create(p_placements jsonb, p_categories text[], p_real_index int)
returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_id uuid; v_n int := array_length(p_categories, 1);
        v_order int[]; v_shuffled jsonb := '[]'; v_new_real int; i int;
begin
  if v_me is null then raise exception 'no_membre'; end if;
  if v_n is null or v_n < 3 or v_n > 5 then raise exception 'cal_3_a_5_categories'; end if;
  if p_real_index < 0 or p_real_index >= v_n then raise exception 'index_invalid'; end if;
  -- server-side shuffle so the creator's input order leaks nothing
  select array_agg(x order by random()) into v_order from generate_series(1, v_n) x;
  for i in 1..v_n loop
    v_shuffled := v_shuffled || to_jsonb(trim(p_categories[v_order[i]]));
    if v_order[i] = p_real_index + 1 then v_new_real := i - 1; end if;
  end loop;
  insert into tier_games(placements, candidates) values (p_placements, v_shuffled) returning id into v_id;
  insert into tier_secrets(game_id, creator_id, real_index) values (v_id, v_me, v_new_real);
  return v_id;
end $fn$;

-- Returns my status for every game: whether I'm the creator / already guessed, plus the answer when allowed.
create or replace function tier_my_games()
returns table(game_id uuid, is_creator boolean, my_category int, my_creator_guess uuid,
              real_index int, creator_id uuid, guesses int, correct int)
language sql stable security definer set search_path = public, extensions as $fn$
  select g.id,
         s.creator_id = current_member(),
         mg.category_index, mg.creator_guess_id,
         case when s.creator_id = current_member() or mg.member_id is not null then s.real_index end,
         case when s.creator_id = current_member() or mg.member_id is not null then s.creator_id end,
         (select count(*)::int from tier_guesses x where x.game_id = g.id),
         (select count(*)::int from tier_guesses x where x.game_id = g.id and x.correct_category)
  from tier_games g
  join tier_secrets s on s.game_id = g.id
  left join tier_guesses mg on mg.game_id = g.id and mg.member_id = current_member()
  where is_member()
$fn$;

create or replace function tier_guess(p_game uuid, p_category int, p_creator uuid)
returns table(real_index int, creator_id uuid, correct_category boolean, correct_creator boolean)
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); s tier_secrets;
begin
  if v_me is null then raise exception 'no_membre'; end if;
  select * into s from tier_secrets where game_id = p_game;
  if not found then raise exception 'joc_desconegut'; end if;
  if s.creator_id = v_me then raise exception 'ets_el_creador'; end if;
  if exists(select 1 from tier_guesses where game_id = p_game and member_id = v_me) then
    raise exception 'ja_has_votat';
  end if;
  insert into tier_guesses(game_id, member_id, category_index, creator_guess_id, correct_category, correct_creator)
  values (p_game, v_me, p_category, p_creator, p_category = s.real_index, p_creator = s.creator_id);
  return query select s.real_index, s.creator_id, p_category = s.real_index, p_creator = s.creator_id;
end $fn$;

-- Leaderboard: +3 right category, +2 right creator; creator +3 if some-but-not-all guessed the category.
create or replace function tier_leaderboard()
returns table(member_id uuid, points int, games_played int, games_created int)
language sql stable security definer set search_path = public, extensions as $fn$
  with guess_pts as (
    select member_id, sum((case when correct_category then 3 else 0 end) + (case when correct_creator then 2 else 0 end))::int pts,
           count(*)::int n
    from tier_guesses group by member_id
  ), creator_pts as (
    select s.creator_id member_id,
           sum(case when c.n > 0 and c.ok > 0 and c.ok < c.n then 3 else 0 end)::int pts,
           count(*)::int n
    from tier_secrets s
    left join lateral (select count(*) n, count(*) filter (where correct_category) ok
                       from tier_guesses g where g.game_id = s.game_id) c on true
    group by s.creator_id
  )
  select m.id, coalesce(g.pts,0) + coalesce(c.pts,0), coalesce(g.n,0), coalesce(c.n,0)
  from members m left join guess_pts g on g.member_id = m.id left join creator_pts c on c.member_id = m.id
  where is_member() and m.active
$fn$;

create or replace function tier_delete(p_game uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not (is_admin() or exists(select 1 from tier_secrets where game_id = p_game and creator_id = current_member())) then
    raise exception 'no_permis';
  end if;
  delete from tier_games where id = p_game;
end $fn$;

-- ───────────────────────── RLS ─────────────────────────
alter table app_config enable row level security;
alter table members enable row level security;
alter table member_secrets enable row level security;
alter table devices enable row level security;
alter table member_kids enable row level security;
alter table audit_log enable row level security;
alter table att_event_types enable row level security;
alter table att_meetups enable row level security;
alter table att_attendance enable row level security;
alter table att_adjustments enable row level security;
alter table tier_games enable row level security;
alter table tier_secrets enable row level security;
alter table tier_guesses enable row level security;
-- app_config, member_secrets, devices, tier_secrets, tier_guesses: no policies → only via RPCs.

do $fn$ declare t text; begin
  foreach t in array array['members','member_kids','audit_log','att_event_types','att_meetups','att_attendance','att_adjustments','tier_games'] loop
    execute format('drop policy if exists "%1$s_read" on %1$s', t);
    execute format('create policy "%1$s_read" on %1$s for select using (is_member())', t);
  end loop;
end $fn$;

-- Admin-only writes
do $fn$ declare t text; begin
  foreach t in array array['members','member_kids','att_event_types'] loop
    execute format('drop policy if exists "%1$s_admin" on %1$s', t);
    execute format('create policy "%1$s_admin" on %1$s for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $fn$;

-- Meetups: any member creates; creator or admin edits/deletes
drop policy if exists att_meetups_ins on att_meetups;
create policy att_meetups_ins on att_meetups for insert with check (is_member() and created_by = current_member());
drop policy if exists att_meetups_upd on att_meetups;
create policy att_meetups_upd on att_meetups for update using (is_admin() or created_by = current_member());
drop policy if exists att_meetups_del on att_meetups;
create policy att_meetups_del on att_meetups for delete using (is_admin() or created_by = current_member());

create or replace function can_edit_meetup(p_meetup uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select is_admin() or exists(select 1 from att_meetups where id = p_meetup and created_by = current_member())
$fn$;
drop policy if exists att_attendance_write on att_attendance;
create policy att_attendance_write on att_attendance for all
  using (can_edit_meetup(meetup_id)) with check (can_edit_meetup(meetup_id));

-- Adjustments: any member adds; creator or admin removes
drop policy if exists att_adj_ins on att_adjustments;
create policy att_adj_ins on att_adjustments for insert with check (is_member() and created_by = current_member());
drop policy if exists att_adj_upd on att_adjustments;
create policy att_adj_upd on att_adjustments for update using (is_admin() or created_by = current_member());
drop policy if exists att_adj_del on att_adjustments;
create policy att_adj_del on att_adjustments for delete using (is_admin() or created_by = current_member());

-- Allow PostgREST roles to call functions / touch tables (RLS still applies)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;
revoke all on app_config, member_secrets, devices, tier_secrets, auth_attempts from anon, authenticated;

-- ───────────────────────── Seeds (event types) ─────────────────────────
insert into att_event_types(name, emoji, rule, sort_order)
select * from (values
  ('Cervesa', '🍺', '{"kind":"fixed","points":1}'::jsonb, 1),
  ('Veure el Barça', '⚽', '{"kind":"fixed","points":1}'::jsonb, 2),
  ('Festa', '🎉', '{"kind":"sleep_hours","per_hour":1}'::jsonb, 3),
  ('Pàdel', '🎾', '{"kind":"win","points":1}'::jsonb, 4),
  ('Bicicleta', '🚴', '{"kind":"meet_time","cutoff":"09:00","early":-3,"late":-1}'::jsonb, 5),
  ('Pla de cap de setmana', '🏕️', '{"kind":"fixed","points":10}'::jsonb, 6)
) v(name, emoji, rule, sort_order)
where not exists (select 1 from att_event_types);

-- ───────────────────────── No diguis el mateix (nm_) ─────────────────────────
-- A creator answers 5 random questions (4 options each). Each other member then answers the same
-- questions one by one; the moment they pick the same option as the creator, they lose.
create table if not exists nm_matches (
  id uuid primary key default gen_random_uuid(),
  items jsonb not null,               -- [{"q":"q07","options":["a","b","c","d"]}, ...] (member ids for face questions)
  created_at timestamptz not null default now()
);
create table if not exists nm_secrets (
  match_id uuid primary key references nm_matches(id) on delete cascade,
  creator_id uuid not null references members(id),
  answers int[] not null
);
create table if not exists nm_plays (
  match_id uuid not null references nm_matches(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  answers int[] not null default '{}',
  lost_at int,                        -- question index where they matched the creator
  finished boolean not null default false,
  at timestamptz not null default now(),
  primary key (match_id, member_id)
);
alter table nm_matches enable row level security;
alter table nm_secrets enable row level security;
alter table nm_plays enable row level security;
drop policy if exists "nm_matches_read" on nm_matches;
create policy "nm_matches_read" on nm_matches for select using (is_member());
grant select, insert, update, delete on nm_matches, nm_secrets, nm_plays to authenticated;
revoke all on nm_secrets, nm_plays from anon, authenticated;

create or replace function nm_create(p_items jsonb, p_answers int[]) returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_id uuid; n int := jsonb_array_length(p_items);
begin
  if v_me is null then raise exception 'no_membre'; end if;
  if n < 1 or n > 10 or array_length(p_answers, 1) is distinct from n then raise exception 'respostes_incompletes'; end if;
  insert into nm_matches(items) values (p_items) returning id into v_id;
  insert into nm_secrets(match_id, creator_id, answers) values (v_id, v_me, p_answers);
  return v_id;
end $fn$;

-- Answer the next question. Returns whether it matched the creator (=> lost) and the creator's pick.
create or replace function nm_answer(p_match uuid, p_q int, p_option int)
returns table(same boolean, creator_option int, done boolean, won boolean)
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); s nm_secrets; p nm_plays; n int; v_same boolean;
begin
  if v_me is null then raise exception 'no_membre'; end if;
  select * into s from nm_secrets where match_id = p_match;
  if not found then raise exception 'joc_desconegut'; end if;
  if s.creator_id = v_me then raise exception 'ets_el_creador'; end if;
  n := array_length(s.answers, 1);
  insert into nm_plays(match_id, member_id) values (p_match, v_me) on conflict do nothing;
  select * into p from nm_plays where match_id = p_match and member_id = v_me for update;
  if p.finished then raise exception 'ja_has_votat'; end if;
  if p_q <> coalesce(array_length(p.answers, 1), 0) then raise exception 'ordre_incorrecte'; end if;
  v_same := s.answers[p_q + 1] = p_option;
  update nm_plays set answers = answers || p_option,
         lost_at = case when v_same then p_q end,
         finished = v_same or p_q + 1 = n, at = now()
   where match_id = p_match and member_id = v_me;
  return query select v_same, s.answers[p_q + 1], v_same or p_q + 1 = n, (not v_same) and p_q + 1 = n;
end $fn$;

-- My view of every match: role, creator, progress, counts. Creator answers only when I'm the creator or I've finished.
create or replace function nm_my_matches()
returns table(match_id uuid, is_creator boolean, creator_id uuid, my_answers int[], my_finished boolean, my_lost_at int,
              creator_answers int[], players int, winners int)
language sql stable security definer set search_path = public, extensions as $fn$
  select m.id, s.creator_id = current_member(),
         s.creator_id,                       -- everyone sees who made the match
         p.answers, coalesce(p.finished, false), p.lost_at,
         case when s.creator_id = current_member() or coalesce(p.finished, false) then s.answers end,
         (select count(*)::int from nm_plays x where x.match_id = m.id and x.finished),
         (select count(*)::int from nm_plays x where x.match_id = m.id and x.finished and x.lost_at is null)
  from nm_matches m join nm_secrets s on s.match_id = m.id
  left join nm_plays p on p.match_id = m.id and p.member_id = current_member()
  where is_member()
$fn$;

-- Everyone's results for a match, only once I'm allowed to see the answers.
create or replace function nm_results(p_match uuid)
returns table(member_id uuid, answers int[], lost_at int, finished boolean)
language sql stable security definer set search_path = public, extensions as $fn$
  select p.member_id, p.answers, p.lost_at, p.finished from nm_plays p
  where p.match_id = p_match and p.finished and is_member()
    and exists(select 1 from nm_secrets s left join nm_plays me on me.match_id = s.match_id and me.member_id = current_member()
               where s.match_id = p_match and (s.creator_id = current_member() or coalesce(me.finished, false)))
$fn$;

-- Leaderboard: +3 per win as player; creator +1 for every player who fell in their trap.
create or replace function nm_leaderboard()
returns table(member_id uuid, points int, wins int, played int, trapped int)
language sql stable security definer set search_path = public, extensions as $fn$
  with pl as (select member_id, count(*) filter (where lost_at is null)::int wins, count(*)::int played
              from nm_plays where finished group by member_id),
       cr as (select s.creator_id member_id, count(p.*) filter (where p.lost_at is not null)::int trapped
              from nm_secrets s join nm_plays p on p.match_id = s.match_id and p.finished group by s.creator_id)
  select m.id, coalesce(pl.wins,0)*3 + coalesce(cr.trapped,0), coalesce(pl.wins,0), coalesce(pl.played,0), coalesce(cr.trapped,0)
  from members m left join pl on pl.member_id = m.id left join cr on cr.member_id = m.id
  where is_member() and m.active
$fn$;

create or replace function nm_delete(p_match uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not (is_admin() or exists(select 1 from nm_secrets where match_id = p_match and creator_id = current_member())) then
    raise exception 'no_permis';
  end if;
  delete from nm_matches where id = p_match;
end $fn$;

grant execute on all functions in schema public to anon, authenticated;

-- ───────────────────────── Fill de puta o Subnormal (fs_) ─────────────────────────
-- Once per day (Europe/Madrid), each member rates every other member on one 0–10 scale:
-- 10 = fill de puta, 0 = subnormal (sub = 10 − fdp). One vote per target per day, never yourself. Votes are public.
-- A member's fdp % = average fdp received / 10; subnormal % = 100 − fdp %.
create table if not exists fs_votes (
  id uuid primary key default gen_random_uuid(),
  day date not null default ((now() at time zone 'Europe/Madrid')::date),
  voter_id uuid not null references members(id) on delete cascade,
  target_id uuid not null references members(id) on delete cascade,
  fdp smallint not null check (fdp between 0 and 10),
  sub smallint not null check (sub between 0 and 10),
  created_at timestamptz not null default now(),
  unique (day, voter_id, target_id),
  check (voter_id <> target_id)
);
create index if not exists fs_votes_target on fs_votes(target_id, day);
alter table fs_votes enable row level security;
drop policy if exists "fs_votes_read" on fs_votes;
create policy "fs_votes_read" on fs_votes for select using (is_member());
grant select on fs_votes to authenticated;
revoke insert, update, delete on fs_votes from anon, authenticated;

-- Cast today's votes: p_votes = [{"target": uuid, "fdp": 0..10}, ...] (sub is derived as 10 − fdp)
create or replace function fs_vote(p_votes jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_day date := (now() at time zone 'Europe/Madrid')::date; v jsonb; n int := 0;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  if jsonb_typeof(p_votes) <> 'array' or jsonb_array_length(p_votes) = 0 then raise exception 'vot_invalid'; end if;
  for v in select * from jsonb_array_elements(p_votes) loop
    if (v->>'target')::uuid = v_me then raise exception 'vot_a_tu_mateix'; end if;
    if not exists(select 1 from members where id = (v->>'target')::uuid and active) then raise exception 'membre_desconegut'; end if;
    if (v->>'fdp')::int not between 0 and 10 then raise exception 'vot_invalid'; end if;
    if exists(select 1 from fs_votes where day = v_day and voter_id = v_me and target_id = (v->>'target')::uuid) then
      raise exception 'ja_votat_avui';
    end if;
    insert into fs_votes(day, voter_id, target_id, fdp, sub)
    values (v_day, v_me, (v->>'target')::uuid, (v->>'fdp')::int, 10 - (v->>'fdp')::int);
    n := n + 1;
  end loop;
  return n;
end $fn$;

-- Ranking since p_from (null = always): average received points as %, and number of votes.
create or replace function fs_ranking(p_from date default null)
returns table(member_id uuid, fdp_pct numeric, sub_pct numeric, votes int)
language sql stable security definer set search_path = public, extensions as $fn$
  select m.id, round(avg(v.fdp) * 10, 1), round(avg(v.sub) * 10, 1), count(v.id)::int
  from members m left join fs_votes v on v.target_id = m.id and (p_from is null or v.day >= p_from)
  where is_member() and m.active
  group by m.id
$fn$;

-- Admin can delete a vote (e.g. a mistake).
create or replace function fs_delete(p_vote uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not is_admin() then raise exception 'nomes_admin'; end if;
  delete from fs_votes where id = p_vote;
end $fn$;

grant execute on function fs_vote(jsonb), fs_ranking(date), fs_delete(uuid) to authenticated;

-- ============ Keepalive ============
-- Pinged by .github/workflows/keepalive.yml every 3 days so the free-tier project doesn't pause.
-- Harmless: reads nothing, returns 1.
create or replace function keepalive() returns int
language sql stable as $fn$ select 1 $fn$;

grant execute on function keepalive() to anon, authenticated;

-- ───────────────────────── Enquesta del dia (eq_) ─────────────────────────
-- One question per day (Europe/Madrid), the same for everyone, 4 options, one answer per member.
-- The day's question is fixed the first time anyone asks for it: oldest question in the members' queue,
-- otherwise one from the house bank (the least recently used, random among ties).
-- Answers are public, but you only see them once you've answered (or the day is over).
create table if not exists eq_bank (
  id int primary key,
  question text not null,
  options text[] not null check (array_length(options, 1) = 4)
);
create table if not exists eq_queue (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references members(id) on delete cascade,
  question text not null check (length(question) between 3 and 200),
  options text[] not null check (array_length(options, 1) = 4),
  created_at timestamptz not null default now(),
  used_on date unique                 -- null = still waiting in the queue
);
create table if not exists eq_days (
  day date primary key,
  question text not null,
  options text[] not null,
  author_id uuid references members(id) on delete set null,   -- null = house question
  queue_id uuid references eq_queue(id) on delete set null,
  bank_id int references eq_bank(id),
  created_at timestamptz not null default now()
);
create table if not exists eq_votes (
  day date not null references eq_days(day) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  option smallint not null check (option between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (day, member_id)
);
alter table eq_bank enable row level security;
alter table eq_queue enable row level security;
alter table eq_days enable row level security;
alter table eq_votes enable row level security;
-- No direct table access: everything goes through the functions below.
revoke all on eq_bank, eq_queue, eq_days, eq_votes from anon, authenticated;

insert into eq_bank(id, question, options) values
  (1, 'Si demà et toquen 100.000 €, què fas primer?', array['Deixo la feina', 'Viatge amb el grup', 'Amortitzo hipoteca', 'No ho dic a ningú']),
  (2, 'Quin superpoder triaries?', array['Volar', 'Llegir ments', 'Dormir 2 h i estar com nou', 'Teletransport al bar']),
  (3, 'Quin és el millor moment per a una cervesa?', array['Esmorzar', 'Vermut', 'Sortint de la feina', 'Sempre']),
  (4, 'Truita de patates:', array['Amb ceba', 'Sense ceba', 'Poc feta, que regalimi', 'Ben cuita i seca']),
  (5, 'Què és pitjor?', array['Ressaca de dissabte', 'Nen despert a les 6', 'Reunió a les 8', 'Dilluns sense cafè']),
  (6, 'Si haguessis de viure dins d''una sèrie…', array['Els Simpsons', 'Joc de Trons', 'Plats Bruts', 'The Office']),
  (7, 'A quina hora vas a dormir un dissabte normal?', array['Abans de les 12', 'Cap a les 2', 'Quan surt el sol', 'A les 10 al sofà']),
  (8, 'Qui és el pitjor company de viatge?', array['El que ronca', 'El que mai paga', 'El que vol fer turisme a les 8', 'El que es perd']),
  (9, 'On hauria de ser la propera escapada del grup?', array['Muntanya', 'Platja', 'Ciutat europea', 'Casa rural amb barbacoa']),
  (10, 'Què et fa més ràbia?', array['Àudios de 5 minuts', 'Gent que parla al cine', 'Que et diguin "relaxa''t"', 'Cues al súper']),
  (11, 'Millor esmorzar de forquilla?', array['Cap i pota', 'Botifarra amb mongetes', 'Fricandó', 'Peus de porc']),
  (12, 'Quant tardes a contestar un WhatsApp?', array['Al moment', 'Una hora', 'Un dia', 'El deixo en vist']),
  (13, 'Vacances ideals:', array['Tot inclòs sense moure''m', 'Ruta d''aventura', 'Festival de música', 'A casa i sense nens']),
  (14, 'Si tornessis a tenir 18 anys…', array['Estudiaria una altra cosa', 'Sortiria encara més', 'Estalviaria', 'Faria exactament el mateix']),
  (15, 'El teu plat estrella a la cuina:', array['Pasta', 'Barbacoa', 'Ous ferrats', 'Trucar al Glovo']),
  (16, 'Què prefereixes?', array['Mai més cervesa', 'Mai més futbol', 'Mai més formatge', 'Mai més vacances']),
  (17, 'Com arribes a les quedades?', array['10 minuts abans', 'Puntual', '15 minuts tard', '"Ja surto" i encara a la dutxa']),
  (18, 'Un dissabte a la nit perfecte:', array['Sopar i a dormir', 'Copes fins tard', 'Sofà i peli', 'Jocs de taula']),
  (19, 'Quin invent és el més important de la història?', array['La roda', 'Internet', 'La cervesa', 'El rentaplats']),
  (20, 'A quina edat es deixa de ser jove?', array['30', '40', '50', 'Mai: som joves (però no tant)']),
  (21, 'Arriba el compte del sopar. Què fas?', array['Pago jo', 'A parts iguals', 'Cadascú el seu', 'Me''n vaig al lavabo']),
  (22, 'La pitjor feina de casa:', array['Planxar', 'Netejar el lavabo', 'Estendre la roba', 'Buidar el rentaplats']),
  (23, 'El teu superpoder en una festa:', array['Ballar', 'Fer de DJ', 'Aguantar fins al final', 'Marxar sense dir adéu']),
  (24, 'El millor moment de la setmana:', array['Divendres a la tarda', 'Dissabte al matí', 'Diumenge al vespre', 'Dilluns (mentida)']),
  (25, 'Si poguessis sopar amb algú famós…', array['Messi', 'Pep Guardiola', 'Rosalía', 'Andreu Buenafuente']),
  (26, 'Quin animal series?', array['Gos fidel', 'Gat independent', 'Mandrós', 'Porc senglar de nit']),
  (27, 'La teva relació amb el gimnàs:', array['Hi vaig cada dia', 'Pago però no hi vaig', 'El meu gimnàs és el pàdel', 'Què és un gimnàs?']),
  (28, 'Pa amb tomàquet:', array['Sol, amb oli i sal', 'Amb pernil', 'Amb fuet', 'No en menjo (monstre)']),
  (29, 'Qui creus que guanyarà la lliga?', array['Barça', 'Madrid', 'Atlètic', 'M''és igual, jo vull cervesa']),
  (30, 'Si el grup fes un viatge sense parelles ni nens…', array['Hi vaig de cap', 'Ho he de consultar', 'Només un cap de setmana', 'No em deixaran mai'])
on conflict (id) do update set question = excluded.question, options = excluded.options;

create or replace function eq_today_date() returns date
language sql stable as $fn$ select (now() at time zone 'Europe/Madrid')::date $fn$;

-- Internal: make sure p_day has its question (not callable from the app).
create or replace function eq_ensure_day(p_day date) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare q eq_queue; b eq_bank;
begin
  if exists(select 1 from eq_days where day = p_day) then return; end if;
  perform pg_advisory_xact_lock(hashtext('eq_ensure_day'));
  if exists(select 1 from eq_days where day = p_day) then return; end if;
  select * into q from eq_queue where used_on is null order by created_at limit 1;
  if found then
    update eq_queue set used_on = p_day where id = q.id;
    insert into eq_days(day, question, options, author_id, queue_id) values (p_day, q.question, q.options, q.author_id, q.id);
  else
    select k.* into b from eq_bank k
      left join (select bank_id, max(day) last from eq_days where bank_id is not null group by bank_id) u on u.bank_id = k.id
      order by u.last nulls first, random() limit 1;
    insert into eq_days(day, question, options, bank_id) values (p_day, b.question, b.options, b.id);
  end if;
end $fn$;
revoke execute on function eq_ensure_day(date) from public, anon, authenticated;

-- Today's question + my answer + how many answered + queue length.
create or replace function eq_state() returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare d eq_days; v_day date := eq_today_date();
begin
  if not is_member() then raise exception 'no_membre'; end if;
  perform eq_ensure_day(v_day);
  select * into d from eq_days where day = v_day;
  return jsonb_build_object(
    'day', d.day, 'question', d.question, 'options', to_jsonb(d.options), 'author_id', d.author_id,
    'my_vote', (select option from eq_votes where day = v_day and member_id = current_member()),
    'answers', (select count(*) from eq_votes where day = v_day),
    'pending', (select count(*) from eq_queue where used_on is null));
end $fn$;

create or replace function eq_vote(p_option int) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_day date := eq_today_date();
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  if p_option not between 0 and 3 then raise exception 'vot_invalid'; end if;
  perform eq_ensure_day(v_day);
  if exists(select 1 from eq_votes where day = v_day and member_id = v_me) then raise exception 'ja_respost_avui'; end if;
  insert into eq_votes(day, member_id, option) values (v_day, v_me, p_option);
end $fn$;

-- Who answered what on p_day: only once I've answered it, or the day is over.
create or replace function eq_results(p_day date) returns table(member_id uuid, option int)
language sql stable security definer set search_path = public, extensions as $fn$
  select v.member_id, v.option::int from eq_votes v
  where v.day = p_day and is_member()
    and (p_day < eq_today_date() or exists(select 1 from eq_votes x where x.day = p_day and x.member_id = current_member()))
  order by v.created_at
$fn$;

-- Past days (newest first) with vote counts per option.
create or replace function eq_history(p_limit int default 30)
returns table(day date, question text, options text[], author_id uuid, counts int[], my_vote int)
language sql stable security definer set search_path = public, extensions as $fn$
  select d.day, d.question, d.options, d.author_id,
         array(select (select count(*)::int from eq_votes v where v.day = d.day and v.option = i) from generate_series(0, 3) i),
         (select option::int from eq_votes v where v.day = d.day and v.member_id = current_member())
  from eq_days d
  where d.day < eq_today_date() and is_member()
  order by d.day desc limit least(greatest(p_limit, 1), 200)
$fn$;

-- Queued questions I can see (mine; all of them if admin), with their place in the queue (1 = next).
create or replace function eq_queue_list()
returns table(id uuid, author_id uuid, question text, options text[], created_at timestamptz, queue_pos int)
language sql stable security definer set search_path = public, extensions as $fn$
  select * from (
    select q.id, q.author_id, q.question, q.options, q.created_at, (row_number() over (order by q.created_at))::int
    from eq_queue q where q.used_on is null
  ) t where is_member() and (t.author_id = current_member() or is_admin())
  order by 6
$fn$;

create or replace function eq_add(p_question text, p_options text[]) returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_id uuid; v_opts text[];
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  select array_agg(btrim(o) order by n) into v_opts from unnest(p_options) with ordinality as t(o, n);
  if length(btrim(coalesce(p_question, ''))) not between 3 and 200
     or coalesce(array_length(v_opts, 1), 0) <> 4
     or exists(select 1 from unnest(v_opts) o where length(o) not between 1 and 80)
     or (select count(distinct lower(o)) from unnest(v_opts) o) <> 4 then
    raise exception 'pregunta_invalida';
  end if;
  if (select count(*) from eq_queue where author_id = v_me and used_on is null) >= 10 then raise exception 'massa_preguntes'; end if;
  insert into eq_queue(author_id, question, options) values (v_me, btrim(p_question), v_opts) returning id into v_id;
  return v_id;
end $fn$;

-- Remove a question still waiting in the queue (author or admin).
create or replace function eq_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not exists(select 1 from eq_queue where id = p_id and used_on is null and (author_id = current_member() or is_admin())) then
    raise exception 'no_permis';
  end if;
  delete from eq_queue where id = p_id;
end $fn$;

grant execute on function eq_state(), eq_vote(int), eq_results(date), eq_history(int), eq_queue_list(),
  eq_add(text, text[]), eq_delete(uuid) to authenticated;

-- ───────────────────────── Push notifications (push_) ─────────────────────────
-- Each device that turns notifications on stores its Web Push subscription here.
-- The sender (.github/workflows/push.yml) authenticates with a secret token whose sha256 lives in push_config
-- (set by hand with psql, never committed).
create table if not exists push_subs (
  endpoint text primary key,
  member_id uuid not null references members(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists push_config (
  id int primary key default 1 check (id = 1),
  token_hash text not null
);
create table if not exists push_log (
  day date not null,
  slot text not null,
  sent_at timestamptz not null default now(),
  primary key (day, slot)
);
alter table push_subs enable row level security;
alter table push_config enable row level security;
alter table push_log enable row level security;
revoke all on push_subs, push_config, push_log from anon, authenticated;

create or replace function push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member();
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'subscripcio_invalida';
  end if;
  insert into push_subs(endpoint, member_id, p256dh, auth) values (p_endpoint, v_me, p_p256dh, p_auth)
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $fn$;

create or replace function push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = public, extensions as $fn$
  delete from push_subs where endpoint = p_endpoint and member_id = current_member()
$fn$;

create or replace function push_token_ok(p_token text) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select exists(select 1 from push_config where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex'))
$fn$;
revoke execute on function push_token_ok(text) from public, anon, authenticated;

-- For the sender: today's notification for p_slot ('mati' | 'vespre' | 'prova') and who gets it.
-- Returns null if that slot was already sent today. 'vespre' skips members who already answered; 'prova' only goes to admins.
create or replace function push_job(p_token text, p_slot text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_day date := eq_today_date(); d eq_days; v_title text; v_body text;
begin
  if not push_token_ok(p_token) then raise exception 'no_permis'; end if;
  if p_slot not in ('mati', 'vespre', 'prova') then raise exception 'slot_invalid'; end if;
  if p_slot <> 'prova' and exists(select 1 from push_log where day = v_day and slot = p_slot) then return null; end if;
  perform eq_ensure_day(v_day);
  select * into d from eq_days where day = v_day;
  v_title := case p_slot when 'mati' then '🗳️ Enquesta del dia'
                         when 'vespre' then '⏰ Encara no has respost l''enquesta!'
                         else '🔔 Prova de notificació' end;
  v_body := d.question || E'\n' || array_to_string(d.options, ' · ');
  return jsonb_build_object('title', v_title, 'body', v_body, 'url', './#/enquesta', 'tag', 'eq-' || v_day,
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                      from push_subs s join members m on m.id = s.member_id and m.active
                      where (p_slot <> 'vespre' or not exists(select 1 from eq_votes v where v.day = v_day and v.member_id = s.member_id))
                        and (p_slot <> 'prova' or m.role = 'admin')),
                     '[]'::jsonb));
end $fn$;

create or replace function push_done(p_token text, p_slot text) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not push_token_ok(p_token) then raise exception 'no_permis'; end if;
  if p_slot = 'prova' then return; end if;
  insert into push_log(day, slot) values (eq_today_date(), p_slot) on conflict do nothing;
end $fn$;

-- Sender reports a dead subscription (HTTP 404/410 from the push service).
create or replace function push_gone(p_token text, p_endpoint text) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not push_token_ok(p_token) then raise exception 'no_permis'; end if;
  delete from push_subs where endpoint = p_endpoint;
end $fn$;

grant execute on function push_subscribe(text, text, text), push_unsubscribe(text) to authenticated;
grant execute on function push_job(text, text), push_done(text, text), push_gone(text, text) to anon, authenticated;

-- ───────────────────────── Push schedule (pg_cron → GitHub Actions) ─────────────────────────
-- GitHub's own cron runs hours late, so Supabase triggers the sender instead: every hour on the hour,
-- and push_dispatch() only fires at 9:00 and 20:00 Europe/Madrid (DST handled here).
-- Needs a Vault secret 'gh_dispatch_token' (fine-grained PAT: som-joves, Actions read/write), set by hand.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function push_dispatch(p_slot text default null) returns bigint
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_h int := extract(hour from now() at time zone 'Europe/Madrid'); v_slot text; v_tok text;
begin
  v_slot := coalesce(p_slot, case v_h when 9 then 'mati' when 20 then 'vespre' end);
  if v_slot is null then return null; end if;
  select decrypted_secret into v_tok from vault.decrypted_secrets where name = 'gh_dispatch_token';
  if v_tok is null then raise exception 'falta gh_dispatch_token'; end if;
  return net.http_post(
    url := 'https://api.github.com/repos/escapa12/som-joves/actions/workflows/push.yml/dispatches',
    body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('slot', v_slot)),
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_tok, 'Accept', 'application/vnd.github+json',
                                  'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'som-joves-cron'));
end $fn$;
revoke execute on function push_dispatch(text) from public, anon, authenticated;

select cron.schedule('push-enquesta', '0 * * * *', 'select public.push_dispatch()');

-- ───────────────────────── Tier comments ─────────────────────────
-- Comments on a tier list. To avoid spoilers you can only read/write them once you've guessed the list
-- (or if you made it); everyone can see how many there are.
create table if not exists tier_comments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references tier_games(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists tier_comments_game on tier_comments(game_id, created_at);
alter table tier_comments enable row level security;
revoke all on tier_comments from anon, authenticated;

create or replace function tier_can_comment(p_game uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select is_member() and (
    exists(select 1 from tier_secrets where game_id = p_game and creator_id = current_member())
    or exists(select 1 from tier_guesses where game_id = p_game and member_id = current_member()))
$fn$;

create or replace function tier_comments_list(p_game uuid)
returns table(id uuid, member_id uuid, body text, created_at timestamptz)
language sql stable security definer set search_path = public, extensions as $fn$
  select c.id, c.member_id, c.body, c.created_at from tier_comments c
  where c.game_id = p_game and tier_can_comment(p_game)
  order by c.created_at
$fn$;

create or replace function tier_comment_counts() returns table(game_id uuid, n int)
language sql stable security definer set search_path = public, extensions as $fn$
  select c.game_id, count(*)::int from tier_comments c where is_member() group by c.game_id
$fn$;

create or replace function tier_comment_add(p_game uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if current_member() is null or not is_member() then raise exception 'no_membre'; end if;
  if not exists(select 1 from tier_games where id = p_game) then raise exception 'joc_desconegut'; end if;
  if not tier_can_comment(p_game) then raise exception 'respon_primer'; end if;
  if length(v_body) not between 1 and 500 then raise exception 'comentari_invalid'; end if;
  insert into tier_comments(game_id, member_id, body) values (p_game, current_member(), v_body) returning id into v_id;
  return v_id;
end $fn$;

create or replace function tier_comment_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not exists(select 1 from tier_comments where id = p_id and (member_id = current_member() or is_admin())) then
    raise exception 'no_permis';
  end if;
  delete from tier_comments where id = p_id;
end $fn$;

grant execute on function tier_can_comment(uuid), tier_comments_list(uuid), tier_comment_counts(),
  tier_comment_add(uuid, text), tier_comment_delete(uuid) to authenticated;

-- ───────────────────────── Tier del dia (td_) ─────────────────────────
-- One category per day (Europe/Madrid) for everyone. Each member places every other active member in S–E.
-- Results (anonymous: % of each tier per person) are visible once you've voted, or after the day is over.
-- The day's category: oldest in the members' queue, otherwise the house bank in id order (least recently used first).
create table if not exists td_bank (
  id int primary key,
  category text not null
);
create table if not exists td_queue (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references members(id) on delete cascade,
  category text not null check (length(category) between 3 and 120),
  created_at timestamptz not null default now(),
  used_on date unique
);
create table if not exists td_days (
  day date primary key,
  category text not null,
  author_id uuid references members(id) on delete set null,
  queue_id uuid references td_queue(id) on delete set null,
  bank_id int references td_bank(id),
  created_at timestamptz not null default now()
);
create table if not exists td_votes (
  day date not null references td_days(day) on delete cascade,
  voter_id uuid not null references members(id) on delete cascade,
  target_id uuid not null references members(id) on delete cascade,
  tier text not null check (tier in ('S', 'A', 'B', 'C', 'D', 'E')),
  created_at timestamptz not null default now(),
  primary key (day, voter_id, target_id),
  check (voter_id <> target_id)
);
create table if not exists td_comments (
  id uuid primary key default gen_random_uuid(),
  day date not null references td_days(day) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists td_comments_day on td_comments(day, created_at);
alter table td_bank enable row level security;
alter table td_queue enable row level security;
alter table td_days enable row level security;
alter table td_votes enable row level security;
alter table td_comments enable row level security;
revoke all on td_bank, td_queue, td_days, td_votes, td_comments from anon, authenticated;

insert into td_bank(id, category) values
  (1, 'El més guarro / marrà 🐷'),
  (2, 'El més garrepa 💸'),
  (3, 'El que més aguanta de festa 🪩'),
  (4, 'El més calçasses 🩲'),
  (5, 'El pitjor conductor 🚗'),
  (6, 'El més impuntual ⏰'),
  (7, 'El que porta pitjor les ressaques 🤢'),
  (8, 'El més pesat al grup de WhatsApp 📱'),
  (9, 'El millor cuiner 👨‍🍳'),
  (10, 'El més hipocondríac 🤒'),
  (11, 'El que més lligava de jove 😏'),
  (12, 'El que sobreviuria més a un apocalipsi zombi 🧟'),
  (13, 'El més friki 🤓'),
  (14, 'El més competitiu 🏆'),
  (15, 'El més dormilega 😴'),
  (16, 'El que més exagera les batalletes 🎣'),
  (17, 'El que balla pitjor 🕺'),
  (18, 'El més presumit 💅'),
  (19, 'El que té més números d''acabar a la presó 🚔'),
  (20, 'El que menys contesta els missatges 👻'),
  (21, 'El que beu més cervesa 🍺'),
  (22, 'El més vell d''esperit 👴'),
  (23, 'El més queixica 😤'),
  (24, 'El que trucaries a les 4 de la matinada 🆘'),
  (25, 'El més manetes 🔧'),
  (26, 'El més fanàtic del futbol ⚽'),
  (27, 'El pitjor humor al matí ☕'),
  (28, 'El més graciós 😂'),
  (29, 'El que s''arruïnaria primer si li toqués la loteria 🎰'),
  (30, 'El millor amic (sincerament) ❤️')
on conflict (id) do update set category = excluded.category;

create or replace function td_ensure_day(p_day date) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare q td_queue; b td_bank;
begin
  if exists(select 1 from td_days where day = p_day) then return; end if;
  perform pg_advisory_xact_lock(hashtext('td_ensure_day'));
  if exists(select 1 from td_days where day = p_day) then return; end if;
  select * into q from td_queue where used_on is null order by created_at limit 1;
  if found then
    update td_queue set used_on = p_day where id = q.id;
    insert into td_days(day, category, author_id, queue_id) values (p_day, q.category, q.author_id, q.id);
  else
    select k.* into b from td_bank k
      left join (select bank_id, max(day) last from td_days where bank_id is not null group by bank_id) u on u.bank_id = k.id
      order by u.last nulls first, k.id limit 1;
    insert into td_days(day, category, bank_id) values (p_day, b.category, b.id);
  end if;
end $fn$;
revoke execute on function td_ensure_day(date) from public, anon, authenticated;

create or replace function td_voted(p_day date) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select exists(select 1 from td_votes where day = p_day and voter_id = current_member())
$fn$;

create or replace function td_state() returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare d td_days; v_day date := eq_today_date();
begin
  if not is_member() then raise exception 'no_membre'; end if;
  perform td_ensure_day(v_day);
  select * into d from td_days where day = v_day;
  return jsonb_build_object('day', d.day, 'category', d.category, 'author_id', d.author_id,
    'voted', td_voted(v_day),
    'voters', (select count(distinct voter_id) from td_votes where day = v_day),
    'pending', (select count(*) from td_queue where used_on is null));
end $fn$;

-- p_placements = {"S": [member ids], "A": [...], ..., "E": [...]}: every other active member exactly once.
create or replace function td_vote(p_placements jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_day date := eq_today_date(); v_bad boolean;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  if jsonb_typeof(p_placements) <> 'object'
     or exists(select 1 from jsonb_each(p_placements) t where jsonb_typeof(t.value) <> 'array') then
    raise exception 'tria_invalida';
  end if;
  perform td_ensure_day(v_day);
  if td_voted(v_day) then raise exception 'ja_respost_avui'; end if;
  -- No temp tables / unqualified DELETE here: Supabase's safeupdate rejects them for API calls.
  with p as (select t.key as tier, e.value as target from jsonb_each(p_placements) t, jsonb_array_elements_text(t.value) e),
       want as (select id::text as target from members where active and id <> v_me)
  select exists(select 1 from p where tier not in ('S', 'A', 'B', 'C', 'D', 'E'))
      or (select count(*) from p) <> (select count(distinct target) from p)
      or exists(select target from p except select target from want)
      or exists(select target from want except select target from p)
    into v_bad;
  if v_bad then raise exception 'tria_invalida'; end if;
  insert into td_votes(day, voter_id, target_id, tier)
  select v_day, v_me, e.value::uuid, t.key from jsonb_each(p_placements) t, jsonb_array_elements_text(t.value) e;
end $fn$;

-- Aggregated (anonymous) results: how many put each person in each tier.
create or replace function td_results(p_day date) returns table(target_id uuid, tier text, n int)
language sql stable security definer set search_path = public, extensions as $fn$
  select v.target_id, v.tier, count(*)::int from td_votes v
  where v.day = p_day and is_member() and (p_day < eq_today_date() or td_voted(p_day))
  group by v.target_id, v.tier
$fn$;

-- Public votes: who put whom where (same visibility as results: voted today, or a past day).
create or replace function td_votes_list(p_day date) returns table(voter_id uuid, target_id uuid, tier text)
language sql stable security definer set search_path = public, extensions as $fn$
  select v.voter_id, v.target_id, v.tier from td_votes v
  where v.day = p_day and is_member() and (p_day < eq_today_date() or td_voted(p_day))
$fn$;
grant execute on function td_votes_list(date) to authenticated;

-- My own placement for a day (to show "la teva tria").
create or replace function td_my_vote(p_day date) returns table(target_id uuid, tier text)
language sql stable security definer set search_path = public, extensions as $fn$
  select v.target_id, v.tier from td_votes v where v.day = p_day and v.voter_id = current_member()
$fn$;

create or replace function td_history(p_limit int default 30)
returns table(day date, category text, author_id uuid, voters int, voted boolean)
language sql stable security definer set search_path = public, extensions as $fn$
  select d.day, d.category, d.author_id,
         (select count(distinct voter_id)::int from td_votes v where v.day = d.day), td_voted(d.day)
  from td_days d where d.day < eq_today_date() and is_member()
  order by d.day desc limit least(greatest(p_limit, 1), 200)
$fn$;

create or replace function td_queue_list()
returns table(id uuid, author_id uuid, category text, created_at timestamptz, queue_pos int)
language sql stable security definer set search_path = public, extensions as $fn$
  select * from (
    select q.id, q.author_id, q.category, q.created_at, (row_number() over (order by q.created_at))::int
    from td_queue q where q.used_on is null
  ) t where is_member() and (t.author_id = current_member() or is_admin())
  order by 5
$fn$;

create or replace function td_add(p_category text) returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member(); v_id uuid;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  if length(btrim(coalesce(p_category, ''))) not between 3 and 120 then raise exception 'categoria_invalida'; end if;
  if (select count(*) from td_queue where author_id = v_me and used_on is null) >= 10 then raise exception 'massa_preguntes'; end if;
  insert into td_queue(author_id, category) values (v_me, btrim(p_category)) returning id into v_id;
  return v_id;
end $fn$;

create or replace function td_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not exists(select 1 from td_queue where id = p_id and used_on is null and (author_id = current_member() or is_admin())) then
    raise exception 'no_permis';
  end if;
  delete from td_queue where id = p_id;
end $fn$;

-- Comments: readable/writable once you've voted that day, or once the day is over.
create or replace function td_can_comment(p_day date) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select is_member() and exists(select 1 from td_days where day = p_day) and (p_day < eq_today_date() or td_voted(p_day))
$fn$;

create or replace function td_comments_list(p_day date)
returns table(id uuid, member_id uuid, body text, created_at timestamptz)
language sql stable security definer set search_path = public, extensions as $fn$
  select c.id, c.member_id, c.body, c.created_at from td_comments c
  where c.day = p_day and td_can_comment(p_day) order by c.created_at
$fn$;

create or replace function td_comment_count(p_day date) returns int
language sql stable security definer set search_path = public, extensions as $fn$
  select count(*)::int from td_comments where day = p_day and is_member()
$fn$;

create or replace function td_comment_add(p_day date, p_body text) returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if current_member() is null or not is_member() then raise exception 'no_membre'; end if;
  if not td_can_comment(p_day) then raise exception 'respon_primer'; end if;
  if length(v_body) not between 1 and 500 then raise exception 'comentari_invalid'; end if;
  insert into td_comments(day, member_id, body) values (p_day, current_member(), v_body) returning id into v_id;
  return v_id;
end $fn$;

create or replace function td_comment_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not exists(select 1 from td_comments where id = p_id and (member_id = current_member() or is_admin())) then
    raise exception 'no_permis';
  end if;
  delete from td_comments where id = p_id;
end $fn$;

grant execute on function td_voted(date), td_state(), td_vote(jsonb), td_results(date), td_my_vote(date), td_history(int),
  td_queue_list(), td_add(text), td_delete(uuid), td_can_comment(date), td_comments_list(date), td_comment_count(date),
  td_comment_add(date, text), td_comment_delete(uuid) to authenticated;

-- For the sender: every active subscription, for one-off announcements (title/body come from the workflow inputs).
create or replace function push_all_subs(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not push_token_ok(p_token) then raise exception 'no_permis'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                   from push_subs s join members m on m.id = s.member_id and m.active), '[]'::jsonb);
end $fn$;
grant execute on function push_all_subs(text) to anon, authenticated;

-- ───────────────────────── Enquesta del dia: comentaris (eq_comments) ─────────────────────────
-- Same rules as Tier del dia: readable/writable once you've answered that day, or once the day is over.
create table if not exists eq_comments (
  id uuid primary key default gen_random_uuid(),
  day date not null references eq_days(day) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists eq_comments_day on eq_comments(day, created_at);
alter table eq_comments enable row level security;
revoke all on eq_comments from anon, authenticated;

create or replace function eq_can_comment(p_day date) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select is_member() and exists(select 1 from eq_days where day = p_day)
     and (p_day < eq_today_date() or exists(select 1 from eq_votes where day = p_day and member_id = current_member()))
$fn$;

create or replace function eq_comments_list(p_day date)
returns table(id uuid, member_id uuid, body text, created_at timestamptz)
language sql stable security definer set search_path = public, extensions as $fn$
  select c.id, c.member_id, c.body, c.created_at from eq_comments c
  where c.day = p_day and eq_can_comment(p_day) order by c.created_at
$fn$;

create or replace function eq_comment_count(p_day date) returns int
language sql stable security definer set search_path = public, extensions as $fn$
  select count(*)::int from eq_comments where day = p_day and is_member()
$fn$;

create or replace function eq_comment_add(p_day date, p_body text) returns uuid
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if current_member() is null or not is_member() then raise exception 'no_membre'; end if;
  if not eq_can_comment(p_day) then raise exception 'respon_primer'; end if;
  if length(v_body) not between 1 and 500 then raise exception 'comentari_invalid'; end if;
  insert into eq_comments(day, member_id, body) values (p_day, current_member(), v_body) returning id into v_id;
  return v_id;
end $fn$;

create or replace function eq_comment_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
begin
  if not exists(select 1 from eq_comments where id = p_id and (member_id = current_member() or is_admin())) then
    raise exception 'no_permis';
  end if;
  delete from eq_comments where id = p_id;
end $fn$;

grant execute on function eq_can_comment(date), eq_comments_list(date), eq_comment_count(date),
  eq_comment_add(date, text), eq_comment_delete(uuid) to authenticated;

-- ───────────────────────── Formatgets (tv_) ─────────────────────────
-- Daily trivial for the group. Each day (Europe/Madrid) is either 'coneixement' (4 timed questions: lèxic, mates,
-- geografia, cultura general) or 'sensorial' = Sentits (6 rounds, one of each game). Days alternate.
-- The day's winner(s) get a cheese wedge of that category; completing 6 + 6 wins the season.
-- Winners/seasons are computed in the app (src/modules/formatgets/logic.ts) from tv_history().
-- Mirrors logic.ts: dayKind, generators' ranges and score formulas.
create table if not exists tv_lexic (id int primary key, q text not null, a text not null, w text[] not null);
create table if not exists tv_general (id int primary key, q text not null, a text not null, w text[] not null);
create table if not exists tv_esports (id int primary key, q text not null, a text not null, w text[] not null);
create table if not exists tv_cultura (id int primary key, q text not null, a text not null, w text[] not null);
create table if not exists tv_ciencia (id int primary key, q text not null, a text not null, w text[] not null);
-- Actualitat (from 2027-01-04, instead of Geografia). fins: last day it can be asked (who holds a post now).
create table if not exists tv_actualitat (id int primary key, q text not null, a text not null, w text[] not null, fins date);
alter table tv_general add column if not exists easy boolean not null default false; -- too easy: never asked
alter table tv_cultura add column if not exists easy boolean not null default false;
-- Superdiumenge «Banderes»: real and fake flags; the image is public/flags/<id>.svg (scripts/gen-flags.ts).
create table if not exists tv_flags (id text primary key, real boolean not null, label text not null);
alter table tv_flags add column if not exists easy boolean not null default false; -- real flag everybody knows: never asked as real
-- Superdiumenge: where each winner put the wildcard wedge (comodí).
create table if not exists tv_wild (
  day date not null, member_id uuid not null references members(id) on delete cascade,
  kind text not null check (kind in ('coneixement', 'sensorial')), created_at timestamptz not null default now(),
  primary key (day, member_id)
);
-- «Qui vol ser milionari?» (SuperNadal). The general questions are private: they are loaded by hand, never in this file (public repo).
-- slot: 'easy' (questions 1 and 3), 'mid' (6 and 9), '11'…'15', 'spare' (when the app has no data for one of its own questions). o[1] = right answer.
create table if not exists tv_milio_bank (
  id text primary key, slot text not null, q text not null, o text[] not null check (array_length(o, 1) = 4), fact text not null default '', used_on date
);
create table if not exists tv_places (iso text primary key, country text not null, capital text not null, country_acc text[] not null, capital_acc text[] not null);
alter table tv_places add column if not exists de text; -- 'de França', 'del Brasil', "d'Itàlia"…
create table if not exists tv_days (
  day date primary key,
  kind text not null check (kind in ('coneixement', 'sensorial')),
  game text, -- unused (each item has its game)
  created_at timestamptz not null default now()
);
alter table tv_days drop constraint if exists tv_days_kind_check;
alter table tv_days add constraint tv_days_kind_check check (kind in ('coneixement', 'sensorial', 'super'));
-- One game per member and day. state: {i, status, at (epoch ms), hidden, used, pick, timeout, joke, picks, extra}; same rules as milio.ts.
create table if not exists tv_milio_games (
  day date not null references tv_days(day) on delete cascade, member_id uuid not null references members(id) on delete cascade, state jsonb not null, primary key (day, member_id)
);
create table if not exists tv_items (
  day date not null references tv_days(day) on delete cascade,
  idx smallint not null,
  data jsonb not null,               -- what the player sees
  secret jsonb not null default '{}', -- the answer (never sent before answering)
  bank_ref text,                     -- 'lexic:12', 'general:3', 'geo:FR' (to rotate questions)
  primary key (day, idx)
);
create index if not exists tv_items_ref on tv_items(bank_ref);
create table if not exists tv_plays (
  day date not null,
  idx smallint not null,
  member_id uuid not null references members(id) on delete cascade,
  started_at timestamptz not null default clock_timestamp(),
  answered_at timestamptz,
  answer jsonb,
  correct boolean,
  score numeric,
  ms int,
  primary key (day, idx, member_id),
  foreign key (day, idx) references tv_items(day, idx) on delete cascade
);
alter table tv_lexic enable row level security;
alter table tv_general enable row level security;
alter table tv_esports enable row level security;
alter table tv_cultura enable row level security;
alter table tv_ciencia enable row level security;
alter table tv_actualitat enable row level security;
alter table tv_flags enable row level security;
alter table tv_wild enable row level security;
alter table tv_milio_bank enable row level security;
alter table tv_milio_games enable row level security;
alter table tv_places enable row level security;
alter table tv_days enable row level security;
alter table tv_items enable row level security;
alter table tv_plays enable row level security;
revoke all on tv_lexic, tv_general, tv_esports, tv_cultura, tv_ciencia, tv_flags, tv_wild, tv_milio_bank, tv_milio_games, tv_places, tv_days, tv_items, tv_plays from anon, authenticated;

-- >>> tv_bank (generat per scripts/gen-formatgets-sql.ts a partir de src/modules/formatgets/bank/*.json: no editar a mà)
insert into tv_lexic(id, q, a, w) values
  (1, 'Com s''escriu correctament?', 'excepció', array['excepsió', 'exepció', 'eccepció']::text[]),
  (2, 'Com s''escriu correctament?', 'col·lecció', array['colecció', 'col.lecció', 'coll·lecció']::text[]),
  (3, 'Com s''escriu correctament?', 'subtil', array['súbtil', 'subtíl', 'sútil']::text[]),
  (4, 'Com s''escriu correctament?', 'atmosfera', array['atmòsfera', 'atmósfera', 'athmosfera']::text[]),
  (5, 'Com s''escriu correctament?', 'metamorfosi', array['metamòrfosi', 'metamórfosi', 'metamorfossi']::text[]),
  (6, 'Com s''escriu correctament?', 'elèctrode', array['electrode', 'elèctrod', 'eléctrode']::text[]),
  (7, 'Com s''escriu correctament?', 'imbècil', array['imbécil', 'inbècil', 'imbecil']::text[]),
  (8, 'Com s''escriu correctament?', 'veïnat', array['veinat', 'vehinat', 'veïnnat']::text[]),
  (9, 'Com s''escriu correctament?', 'agraïment', array['agrahiment', 'agraiment', 'agraïmen']::text[]),
  (10, 'Com s''escriu correctament?', 'contrasenya', array['contrassenya', 'contraseña', 'contrasenia']::text[]),
  (11, 'Com s''escriu correctament?', 'il·lusió', array['ilusió', 'il·lussió', 'il.lusió']::text[]),
  (12, 'Com s''escriu correctament?', 'cirurgia', array['cirurgía', 'cirúrgia', 'círurgia']::text[]),
  (13, 'Com s''escriu correctament?', 'fluorescent', array['fluoressent', 'florescent', 'fluorecent']::text[]),
  (14, 'Com s''escriu correctament el número 35?', 'trenta-cinc', array['trentaicinc', 'trenta i cinc', 'trenta-i-cinc']::text[]),
  (15, 'Com s''escriu correctament el número 600?', 'sis-cents', array['siscents', 'sis cents', 'sis-centes']::text[]),
  (16, 'Com s''escriu correctament?', 'dissabte', array['disabte', 'dissapte', 'disapte']::text[]),
  (17, 'Com s''escriu correctament?', 'objecció', array['objecsió', 'objeció', 'obgecció']::text[]),
  (18, 'Com s''escriu correctament?', 'període', array['periode', 'periòde', 'pèriode']::text[]),
  (19, 'Com s''escriu correctament?', 'ambició', array['ambissió', 'anbició', 'ambicció']::text[]),
  (20, 'Segons la normativa del 2016, quina d''aquestes paraules ja NO porta accent diacrític?', 'dona (del verb donar)', array['té (del verb tenir)', 'més (quantitat)', 'és (del verb ser)']::text[]),
  (21, 'Completa: «Ells ___ demà a sopar» (verb venir)', 'venen', array['vénen', 'vènen', 'vinen']::text[]),
  (22, 'Quina frase és correcta?', 'Hi ha molts cotxes', array['Hi han molts cotxes', 'N''hi han molts cotxes', 'Han-hi molts cotxes']::text[]),
  (23, 'Quina frase és correcta?', 'Ho dic perquè vinguis', array['Ho dic per a que vinguis', 'Ho dic per què vinguis', 'Ho dic per a què vinguis']::text[]),
  (24, 'Quina frase és correcta?', 'Ens veiem al bar', array['Ens veiem en el bar', 'Ens veiem amb el bar', 'Ens veiem en bar']::text[]),
  (25, 'Com es diu en català «Tengo que irme»?', 'He de marxar', array['Tinc que marxar', 'Tinc que anar-me''n', 'Tinc d''irme']::text[]),
  (26, 'Quina és correcta?', 'Una anàlisi de sang', array['Un anàlisi de sang', 'Un anàlisis de sang', 'Una anàlisis de sang']::text[]),
  (27, 'Quina és correcta?', 'Una olor estranya', array['Un olor estrany', 'Una olor estrany', 'Un olor estranya']::text[]),
  (28, 'Quina és correcta?', 'El costum de sempre', array['La costum de sempre', 'Les costum de sempre', 'La costuma de sempre']::text[]),
  (29, 'Quina és correcta?', 'Tinc un dubte', array['Tinc una dubte', 'Tinc un dupte', 'Tinc una dupta']::text[]),
  (30, 'Quin és el femení de «metge»?', 'metgessa', array['metgesa', 'metjessa', 'metgina']::text[]),
  (31, 'Quin és el plural de «llapis»?', 'llapis', array['llapisos', 'llapissos', 'llapises']::text[]),
  (32, 'Quin és el plural de «braç»?', 'braços', array['braçs', 'brassos', 'braces']::text[]),
  (33, 'Quin és el plural de «peix»?', 'peixos', array['peixs', 'peixes', 'peixus']::text[]),
  (34, 'Com es diu en català «bombilla»?', 'bombeta', array['bombilla', 'bombola', 'llumí']::text[]),
  (35, 'Com es diu en català «grifo»?', 'aixeta', array['grifo', 'manxa', 'rajola']::text[]),
  (36, 'Com es diu en català «enchufe»?', 'endoll', array['enxufe', 'endolla', 'borne']::text[]),
  (37, 'Com es diu en català «estropajo»?', 'fregall', array['estropall', 'espàtula', 'fregona']::text[]),
  (38, 'Com es diu en català «chupete»?', 'xumet', array['xupete', 'xupa', 'biberó']::text[]),
  (39, 'Com es diu en català «lentejas»?', 'llenties', array['llantilles', 'llentes', 'lentejes']::text[]),
  (40, 'Com es diu en català «garbanzos»?', 'cigrons', array['garbanços', 'fesols', 'cigrots']::text[]),
  (41, 'Com es diu en català «berenjena»?', 'albergínia', array['berenjena', 'albergínea', 'alberginya']::text[]),
  (42, 'Com es diu en català «calabacín»?', 'carbassó', array['calabassí', 'calabací', 'cogombre']::text[]),
  (43, 'Com es diu en català «cumpleaños»?', 'aniversari', array['cumpleanys', 'complianys', 'santoral']::text[]),
  (44, 'Com es diu en català «buzón»?', 'bústia', array['buzó', 'bussó', 'calaix']::text[]),
  (45, 'Com es diu en català «apellido»?', 'cognom', array['apellit', 'sobrenom', 'prenom']::text[]),
  (46, 'Com es diu en català «tirita»?', 'tireta', array['tirita', 'tiretta', 'tiritet']::text[]),
  (47, 'Pronominalitza: «He donat el llibre a la Maria»', 'L''hi he donat', array['N''hi he donat', 'Se l''he donat', 'La hi he donat']::text[]),
  (48, 'Pronominalitza: «Porta les claus al teu germà»', 'Porta-les-hi', array['Porta-n''hi', 'Porta-se-les', 'Porta''ls-hi']::text[]),
  (49, 'Pronominalitza: «Parlarem de política»', 'En parlarem', array['Hi parlarem', 'La parlarem', 'Ho parlarem']::text[]),
  (50, 'Pronominalitza: «Penso en les vacances»', 'Hi penso', array['En penso', 'Les penso', 'Les hi penso']::text[]),
  (51, 'Pronominalitza: «Dona tres pomes al nen»', 'Dona-li''n tres', array['Dona-li tres', 'Dona-les-hi tres', 'Dona''n-li tres']::text[]),
  (52, 'Pronominalitza: «Ha posat el cotxe al garatge»', 'L''hi ha posat', array['Hi l''ha posat', 'Li ha posat', 'El hi ha posat']::text[]),
  (53, 'Pronominalitza: «Va dir que vindria»', 'Ho va dir', array['El va dir', 'Li va dir', 'En va dir']::text[]),
  (54, 'Pronominalitza: «Està cansada»', 'Ho està', array['L''està', 'Hi està', 'La està']::text[]),
  (55, 'Pronominalitza: «Semblen contents»', 'Ho semblen', array['Els semblen', 'Hi semblen', 'En semblen']::text[]),
  (56, 'Pronominalitza: «Vam portar els nens a Girona»', 'Els hi vam portar', array['Hi els vam portar', 'Li''ls vam portar', 'Els vam portar-hi']::text[]),
  (57, 'Pronominalitza: «Compra quatre cerveses»', 'Compra''n quatre', array['Compra-les quatre', 'Compra-hi quatre', 'Compren quatre']::text[]),
  (58, 'Pronominalitza: «Tinc ganes de cervesa»', 'En tinc ganes', array['Hi tinc ganes', 'La tinc ganes', 'Ne tinc ganes']::text[])
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w;
insert into tv_general(id, q, a, w, easy) values
  (1, 'Quin element químic té el símbol «Fe»?', 'Ferro', array['Fluor', 'Fòsfor', 'Fermi']::text[], true),
  (2, 'Quants ossos té el cos humà adult?', '206', array['186', '256', '306']::text[], true),
  (3, 'Qui va escriure «Tirant lo Blanc»?', 'Joanot Martorell', array['Ramon Llull', 'Ausiàs March', 'Jacint Verdaguer']::text[], false),
  (4, 'Qui va escriure «Canigó»?', 'Jacint Verdaguer', array['Àngel Guimerà', 'Joan Maragall', 'Mercè Rodoreda']::text[], false),
  (5, 'Qui va escriure «La plaça del Diamant»?', 'Mercè Rodoreda', array['Caterina Albert', 'Montserrat Roig', 'Maria Aurèlia Capmany']::text[], false),
  (6, 'En quin any va caure el mur de Berlín?', '1989', array['1987', '1991', '1985']::text[], false),
  (7, 'Quin és el planeta més gran del sistema solar?', 'Júpiter', array['Saturn', 'Neptú', 'Urà']::text[], true),
  (8, 'Quin és el planeta més proper al Sol?', 'Mercuri', array['Venus', 'Mart', 'la Terra']::text[], true),
  (9, 'Quants jugadors té un equip de bàsquet a la pista?', '5', array['6', '7', '4']::text[], true),
  (10, 'Quantes Copes d''Europa / Champions té el Barça?', '5', array['4', '6', '3']::text[], true),
  (11, 'Qui va pintar el «Guernica»?', 'Pablo Picasso', array['Salvador Dalí', 'Joan Miró', 'Antoni Tàpies']::text[], true),
  (12, 'Qui va dissenyar el Park Güell?', 'Antoni Gaudí', array['Lluís Domènech i Montaner', 'Josep Puig i Cadafalch', 'Ildefons Cerdà']::text[], true),
  (13, 'Quina és, aproximadament, la velocitat de la llum?', '300.000 km/s', array['30.000 km/s', '3.000.000 km/s', '150.000 km/s']::text[], false),
  (14, 'Quin gas absorbeixen les plantes per fer la fotosíntesi?', 'Diòxid de carboni', array['Oxigen', 'Nitrogen', 'Metà']::text[], true),
  (15, 'Quin és l''òrgan més gran del cos humà?', 'La pell', array['El fetge', 'El cervell', 'L''intestí']::text[], false),
  (16, 'En quin any va arribar Colom a Amèrica?', '1492', array['1500', '1488', '1512']::text[], true),
  (17, 'En quin any es van fer els Jocs Olímpics de Barcelona?', '1992', array['1988', '1996', '1990']::text[], true),
  (18, 'Qui va formular la teoria de la relativitat?', 'Albert Einstein', array['Isaac Newton', 'Niels Bohr', 'Max Planck']::text[], true),
  (19, 'Quantes cordes té una guitarra clàssica?', '6', array['5', '7', '8']::text[], true),
  (20, 'Quin és el cim més alt de Catalunya?', 'Pica d''Estats', array['Puigmal', 'Aneto', 'Turó de l''Home']::text[], false),
  (21, 'Quin metall és líquid a temperatura ambient?', 'Mercuri', array['Plom', 'Estany', 'Alumini']::text[], false),
  (22, 'Quantes potes té una aranya?', '8', array['6', '10', '12']::text[], true),
  (23, 'Qui va guanyar el Mundial de futbol del 2010?', 'Espanya', array['Països Baixos', 'Alemanya', 'Brasil']::text[], true),
  (24, 'Qui va guanyar el Mundial de futbol del 2022?', 'Argentina', array['França', 'Croàcia', 'Marroc']::text[], true),
  (25, 'En quin esport ha destacat Marc Márquez?', 'Motociclisme', array['Fórmula 1', 'Ciclisme', 'Ral·li']::text[], true),
  (26, 'Quants minuts té un dia?', '1.440', array['1.240', '1.640', '1.400']::text[], true),
  (27, 'Quin és l''animal terrestre més ràpid?', 'El guepard', array['El lleó', 'L''antílop', 'La llebre']::text[], true),
  (28, 'Quina llengua té més parlants nadius al món?', 'Xinès mandarí', array['Anglès', 'Castellà', 'Hindi']::text[], true),
  (29, 'Quin compositor es va quedar sord en els seus darrers anys?', 'Beethoven', array['Mozart', 'Bach', 'Chopin']::text[], false),
  (30, 'Qui va escriure «Cien años de soledad»?', 'Gabriel García Márquez', array['Mario Vargas Llosa', 'Julio Cortázar', 'Isabel Allende']::text[], false),
  (31, 'Qui va escriure «1984»?', 'George Orwell', array['Aldous Huxley', 'Ray Bradbury', 'H. G. Wells']::text[], true),
  (32, 'On són les piràmides de Gizeh?', 'Egipte', array['Mèxic', 'Sudan', 'Líbia']::text[], true),
  (33, 'Quin és el símbol químic de l''or?', 'Au', array['Ag', 'Or', 'Go']::text[], true),
  (34, 'Quina vitamina fabrica la pell quan li toca el sol?', 'Vitamina D', array['Vitamina A', 'Vitamina C', 'Vitamina B12']::text[], true),
  (35, 'Quantes comarques té Catalunya?', '43', array['41', '42', '45']::text[], false),
  (36, 'En quin any es va acabar la Segona Guerra Mundial?', '1945', array['1944', '1946', '1939']::text[], true),
  (37, 'Qui va ser el primer home a trepitjar la Lluna?', 'Neil Armstrong', array['Buzz Aldrin', 'Iuri Gagarin', 'Michael Collins']::text[], true),
  (38, 'Quin és l''oceà més gran?', 'Pacífic', array['Atlàntic', 'Índic', 'Àrtic']::text[], true),
  (39, 'Quantes peces hi ha en total en un tauler d''escacs a l''inici?', '32', array['30', '36', '28']::text[], false),
  (40, 'Quants jugadors té un equip de rugbi XV al camp?', '15', array['13', '11', '12']::text[], true),
  (41, 'Quants Tours de França va guanyar Miguel Induráin?', '5', array['4', '6', '3']::text[], false),
  (42, 'Qui va pintar «La Gioconda»?', 'Leonardo da Vinci', array['Rafael', 'Miquel Àngel', 'Botticelli']::text[], true),
  (43, 'Quin és l''os més llarg del cos humà?', 'El fèmur', array['La tíbia', 'L''húmer', 'El peroné']::text[], false),
  (44, 'Qui va descobrir la penicil·lina?', 'Alexander Fleming', array['Louis Pasteur', 'Marie Curie', 'Robert Koch']::text[], true),
  (45, 'Qui va ser la primera persona a guanyar dos premis Nobel?', 'Marie Curie', array['Linus Pauling', 'Albert Einstein', 'Niels Bohr']::text[], false),
  (46, 'Quin d''aquests instruments és típic de la cobla de sardanes?', 'Tenora', array['Gralla', 'Dolçaina', 'Bandoneó']::text[], false),
  (47, 'Com es diu el nen o nena que corona un castell?', 'Enxaneta', array['Acotxador', 'Baix', 'Crossa']::text[], false),
  (48, 'Quin dia és Sant Jordi?', '23 d''abril', array['24 de juny', '11 de setembre', '23 de juny']::text[], true),
  (49, 'Qui va dirigir «Titanic» (1997)?', 'James Cameron', array['Steven Spielberg', 'Ridley Scott', 'Christopher Nolan']::text[], true),
  (50, 'Quin grup va treure l''àlbum «Abbey Road»?', 'The Beatles', array['The Rolling Stones', 'Queen', 'Pink Floyd']::text[], true),
  (51, 'Quants elements té la taula periòdica?', '118', array['108', '112', '124']::text[], false),
  (52, 'Quin és el mamífer més gran del món?', 'La balena blava', array['L''elefant africà', 'El catxalot', 'L''orca']::text[], false),
  (53, 'Qui va pintar «La persistència de la memòria» (els rellotges tous)?', 'Salvador Dalí', array['René Magritte', 'Joan Miró', 'Pablo Picasso']::text[], false),
  (54, 'Quina ciutat va acollir els Jocs Olímpics del 2024?', 'París', array['Los Angeles', 'Tòquio', 'Londres']::text[], true),
  (55, 'Quants jocs cal guanyar, com a mínim, per endur-se un set de tennis?', '6', array['5', '7', '4']::text[], true),
  (56, 'Quin país té més medalles olímpiques de la història?', 'Estats Units', array['Rússia', 'Xina', 'Alemanya']::text[], false),
  (57, 'Qui va crear Sherlock Holmes?', 'Arthur Conan Doyle', array['Agatha Christie', 'Edgar Allan Poe', 'Charles Dickens']::text[], true),
  (58, 'Qui va fundar Microsoft amb Paul Allen?', 'Bill Gates', array['Steve Jobs', 'Steve Wozniak', 'Larry Page']::text[], true),
  (59, 'Quantes cavitats (cambres) té el cor humà?', '4', array['2', '3', '6']::text[], true),
  (60, 'Quin pH té l''aigua pura a 25 °C?', '7', array['0', '14', '5']::text[], false),
  (61, 'Qui va escriure «Don Quijote de la Mancha»?', 'Miguel de Cervantes', array['Lope de Vega', 'Francisco de Quevedo', 'Calderón de la Barca']::text[], true),
  (62, 'Quin rei va morir a la batalla de Muret (1213)?', 'Pere el Catòlic', array['Jaume I', 'Alfons el Cast', 'Pere el Gran']::text[], false),
  (63, 'En quin any va caure Barcelona en la Guerra de Successió (11 de setembre)?', '1714', array['1713', '1701', '1640']::text[], true),
  (64, 'Quin president de la Generalitat va proclamar l''Estat Català el 6 d''octubre de 1934?', 'Lluís Companys', array['Francesc Macià', 'Josep Tarradellas', 'Josep Irla']::text[], false),
  (65, 'Quina és l''estrella més propera a la Terra?', 'El Sol', array['Pròxima Centauri', 'Sírius', 'Betelgeuse']::text[], true),
  (66, 'Quants satèl·lits naturals té Mart?', '2', array['0', '1', '4']::text[], false),
  (67, 'Qui va compondre «Les quatre estacions»?', 'Antonio Vivaldi', array['Johann Sebastian Bach', 'Georg Friedrich Händel', 'Wolfgang Amadeus Mozart']::text[], false),
  (68, 'Quin és l''únic mamífer capaç de volar (no planar)?', 'El ratpenat', array['L''esquirol volador', 'El colibrí', 'El petaure']::text[], false),
  (69, 'Quantes Copes del Món de futbol ha guanyat el Brasil?', '5', array['4', '6', '3']::text[], false),
  (70, 'En quin any va esclatar la Revolució Francesa?', '1789', array['1776', '1804', '1815']::text[], false),
  (71, 'Qui va pintar «Les senyoretes del carrer d''Avinyó»?', 'Pablo Picasso', array['Joan Miró', 'Ramon Casas', 'Santiago Rusiñol']::text[], false),
  (72, 'Qui va escriure «Així parlà Zaratustra»?', 'Friedrich Nietzsche', array['Arthur Schopenhauer', 'Immanuel Kant', 'G. W. F. Hegel']::text[], false),
  (73, 'Quina guerra va tancar el tractat de Versalles del 1919?', 'La Primera Guerra Mundial', array['La guerra francoprussiana', 'La guerra de Crimea', 'La guerra dels Balcans']::text[], false),
  (74, 'Quina institució va presidir Enric Prat de la Riba des del 1914?', 'La Mancomunitat', array['La Generalitat', 'El Parlament', 'L''Ateneu Barcelonès']::text[], false),
  (75, 'Qui va projectar el Palau de la Música Catalana?', 'Lluís Domènech i Montaner', array['Antoni Gaudí', 'Josep Puig i Cadafalch', 'Josep Maria Jujol']::text[], false),
  (76, 'Qui va projectar la Casa Amatller, al passeig de Gràcia?', 'Josep Puig i Cadafalch', array['Antoni Gaudí', 'Lluís Domènech i Montaner', 'Enric Sagnier']::text[], false),
  (77, 'En quin any va ser la Setmana Tràgica de Barcelona?', '1909', array['1902', '1917', '1923']::text[], false),
  (78, 'Quin imperi va governar Solimà el Magnífic?', 'L''otomà', array['El persa', 'El mogol', 'El bizantí']::text[], false),
  (79, 'En quin any va caure Constantinoble en mans dels otomans?', '1453', array['1204', '1492', '1517']::text[], false),
  (80, 'Qui va escriure «El príncep», el tractat de política del segle XVI?', 'Nicolau Maquiavel', array['Thomas Hobbes', 'Jean-Jacques Rousseau', 'Montesquieu']::text[], false),
  (81, 'Qui va escriure «Guerra i pau»?', 'Lev Tolstoi', array['Fiódor Dostoievski', 'Anton Txékhov', 'Nikolai Gógol']::text[], false),
  (82, 'Qui va escriure «La metamorfosi»?', 'Franz Kafka', array['Albert Camus', 'Thomas Mann', 'Hermann Hesse']::text[], false),
  (83, 'Qui va escriure «Solitud»?', 'Víctor Català', array['Mercè Rodoreda', 'Narcís Oller', 'Montserrat Roig']::text[], false),
  (84, 'Qui va escriure «Pedra de tartera»?', 'Maria Barbal', array['Carme Riera', 'Imma Monsó', 'Mercè Rodoreda']::text[], false),
  (85, 'Qui va escriure «Incerta glòria»?', 'Joan Sales', array['Pere Calders', 'Salvador Espriu', 'Josep Pla']::text[], false),
  (86, 'Qui va escriure «El quadern gris»?', 'Josep Pla', array['Salvador Espriu', 'Josep Maria de Sagarra', 'J. V. Foix']::text[], false),
  (87, 'Qui va pintar «La noia de la perla»?', 'Johannes Vermeer', array['Rembrandt', 'Jan van Eyck', 'Peter Paul Rubens']::text[], false),
  (88, 'Qui va pintar «El jardí de les delícies»?', 'El Bosch', array['Pieter Brueghel el Vell', 'Albrecht Dürer', 'Jan van Eyck']::text[], false),
  (89, 'Qui va esculpir «El pensador»?', 'Auguste Rodin', array['Gian Lorenzo Bernini', 'Constantin Brâncuși', 'Aristides Maillol']::text[], false),
  (90, 'Qui va compondre «La flauta màgica»?', 'Wolfgang Amadeus Mozart', array['Gioachino Rossini', 'Richard Wagner', 'Franz Schubert']::text[], false),
  (91, 'Qui va compondre l''òpera «Aida»?', 'Giuseppe Verdi', array['Giacomo Puccini', 'Gioachino Rossini', 'Georges Bizet']::text[], false),
  (92, 'Qui va compondre l''òpera «Carmen»?', 'Georges Bizet', array['Giuseppe Verdi', 'Charles Gounod', 'Manuel de Falla']::text[], false),
  (93, 'Quin músic va fer famós «El cant dels ocells» arreu del món?', 'Pau Casals', array['Jordi Savall', 'Gaspar Cassadó', 'Isaac Albéniz']::text[], false),
  (94, 'Qui era el déu grec del vi?', 'Dionís', array['Hermes', 'Hefest', 'Apol·lo']::text[], false),
  (95, 'Com es deia Atena a la mitologia romana?', 'Minerva', array['Juno', 'Diana', 'Vesta']::text[], false),
  (96, 'Quant va durar la guerra dels Cent Anys?', '116 anys', array['100 anys', '99 anys', '108 anys']::text[], false),
  (97, 'Qui va ser l''últim tsar de Rússia?', 'Nicolau II', array['Alexandre III', 'Alexandre II', 'Pau I']::text[], false),
  (98, 'Qui va ser el primer emperador romà?', 'August', array['Juli Cèsar', 'Neró', 'Tiberi']::text[], false),
  (99, 'Qui va ser la primera dona del món que va ser primera ministra (Ceilan, 1960)?', 'Sirimavo Bandaranaike', array['Indira Gandhi', 'Golda Meir', 'Benazir Bhutto']::text[], false),
  (100, 'Quina moneda tenia Portugal abans de l''euro?', 'L''escut', array['El real', 'La lira', 'La dracma']::text[], false),
  (101, 'Quina és la tercera lletra de l''alfabet grec?', 'Gamma', array['Delta', 'Beta', 'Èpsilon']::text[], false),
  (102, 'Quin any és MCMLXXXIV?', '1984', array['1974', '1986', '1964']::text[], false),
  (103, 'Què estudia la numismàtica?', 'Les monedes', array['Els segells', 'Els escuts', 'Els nombres']::text[], false),
  (104, 'Qui va fundar la Companyia de Jesús (els jesuïtes)?', 'Ignasi de Loiola', array['Francesc Xavier', 'Domènec de Guzmán', 'Ramon de Penyafort']::text[], false),
  (105, 'Qui era l''esposa de Ramon Berenguer IV, que va unir Catalunya i Aragó?', 'Peronella', array['Maria de Montpeller', 'Violant d''Hongria', 'Elionor de Castella']::text[], false),
  (106, 'A quina illa va morir Napoleó?', 'Santa Helena', array['Elba', 'Còrsega', 'Malta']::text[], false),
  (107, 'Quin país va ser el primer a aprovar el vot de les dones, el 1893?', 'Nova Zelanda', array['Finlàndia', 'Regne Unit', 'Estats Units']::text[], false),
  (108, 'Quin president dels Estats Units va dimitir pel cas Watergate?', 'Richard Nixon', array['Gerald Ford', 'Lyndon B. Johnson', 'Jimmy Carter']::text[], false),
  (109, 'En quin any van assassinar John F. Kennedy?', '1963', array['1961', '1965', '1968']::text[], false),
  (110, 'En quin any va ser la Revolució dels Clavells?', '1974', array['1968', '1976', '1978']::text[], false),
  (111, 'Quin rei va abolir les institucions catalanes amb el decret de Nova Planta?', 'Felip V', array['Felip IV', 'Carles III', 'Ferran VII']::text[], false),
  (112, 'Qui va escriure la lletra actual d''«Els Segadors»?', 'Emili Guanyavents', array['Jacint Verdaguer', 'Joan Maragall', 'Àngel Guimerà']::text[], false),
  (113, 'De quin color és la camisa dels Castellers de Vilafranca?', 'Verda', array['Vermella', 'Blava', 'Rosa']::text[], false),
  (114, 'A quina ciutat se celebra la Patum?', 'Berga', array['Solsona', 'Manresa', 'Vic']::text[], false)
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, easy = excluded.easy;
insert into tv_esports(id, q, a, w) values
  (1, 'On va guanyar el Barça la seva primera Copa d''Europa, el 1992?', 'Wembley', array['Estadi Olímpic de Roma', 'San Siro', 'Parc dels Prínceps']::text[]),
  (2, 'On entrenava Hansi Flick just abans d''arribar al Barça?', 'La selecció alemanya', array['Bayern de Munic', 'Borussia Dortmund', 'Bayer Leverkusen']::text[]),
  (3, 'Qui té el rècord de més punts en un sol partit de l''NBA (100)?', 'Wilt Chamberlain', array['Kobe Bryant', 'Michael Jordan', 'LeBron James']::text[]),
  (4, 'De quin poble és Marc Márquez?', 'Cervera', array['Tàrrega', 'Balaguer', 'Mollerussa']::text[]),
  (5, 'En quin esport es parla d''un «albatros»?', 'Golf', array['Tennis', 'Surf', 'Vela']::text[]),
  (6, 'Qui va marcar el gol de la final de Wembley 1992?', 'Ronald Koeman', array['Hristo Stoichkov', 'Michael Laudrup', 'José Mari Bakero']::text[]),
  (7, 'Contra quin equip va jugar el Barça la final de Wembley 1992?', 'Sampdoria', array['Juventus', 'AC Milan', 'Benfica']::text[]),
  (8, 'En quin any es va fundar el FC Barcelona?', '1899', array['1898', '1902', '1910']::text[]),
  (9, 'Qui va fundar el FC Barcelona?', 'Joan Gamper', array['Josep Sunyol', 'Agustí Montal', 'Josep Lluís Núñez']::text[]),
  (10, 'Contra quin equip va guanyar el Barça la final de la Champions de Roma 2009?', 'Manchester United', array['Arsenal', 'Chelsea', 'Liverpool']::text[]),
  (11, 'Contra quin equip va guanyar el Barça la final de la Champions de París 2006?', 'Arsenal', array['AC Milan', 'Manchester United', 'Liverpool']::text[]),
  (12, 'Contra quin equip va guanyar el Barça la final de la Champions de Berlín 2015?', 'Juventus', array['Bayern de Munic', 'AC Milan', 'Inter de Milà']::text[]),
  (13, 'Qui va entrenar el Barça del primer triplet (2009)?', 'Pep Guardiola', array['Frank Rijkaard', 'Luis Enrique', 'Tito Vilanova']::text[]),
  (14, 'Qui NO va marcar a la final de la Champions de Berlín 2015?', 'Leo Messi', array['Ivan Rakitić', 'Luis Suárez', 'Neymar']::text[]),
  (15, 'Quantes Pilotes d''Or ha guanyat Leo Messi?', '8', array['6', '7', '9']::text[]),
  (16, 'En quin any va debutar Lamine Yamal amb el primer equip del Barça?', '2023', array['2021', '2022', '2024']::text[]),
  (17, 'On va jugar el Barça mentre es feien obres al Camp Nou (2023-2025)?', 'Estadi Olímpic Lluís Companys', array['Montilivi (Girona)', 'Mini Estadi', 'RCDE Stadium']::text[]),
  (18, 'Quina jugadora del Barça va guanyar la Pilota d''Or el 2021 i el 2022?', 'Alexia Putellas', array['Aitana Bonmatí', 'Mapi León', 'Patri Guijarro']::text[]),
  (19, 'En quin any es va inaugurar el Camp Nou?', '1957', array['1922', '1969', '1982']::text[]),
  (20, 'Com es deia l''estadi del Barça abans del Camp Nou?', 'Les Corts', array['Montjuïc', 'Sarrià', 'La Bombonera']::text[]),
  (21, 'Qui entrenava el «Dream Team» del Barça dels anys 90?', 'Johan Cruyff', array['Bobby Robson', 'Louis van Gaal', 'Terry Venables']::text[]),
  (22, 'Quin jugador va marxar del Barça al PSG el 2017 per 222 milions?', 'Neymar', array['Leo Messi', 'Luis Suárez', 'Ousmane Dembélé']::text[]),
  (23, 'A quin club entrenava Xavi Hernández abans de tornar al Barça?', 'Al-Sadd', array['Al-Hilal', 'Al-Nassr', 'Al-Ittihad']::text[]),
  (24, 'Qui va tornar a ser president del Barça el 2021?', 'Joan Laporta', array['Josep Maria Bartomeu', 'Sandro Rosell', 'Víctor Font']::text[]),
  (25, 'Quants anells de l''NBA va guanyar Michael Jordan?', '6', array['4', '5', '7']::text[]),
  (26, 'En quin equip va jugar Kobe Bryant tota la carrera?', 'Los Angeles Lakers', array['Boston Celtics', 'Chicago Bulls', 'Philadelphia 76ers']::text[]),
  (27, 'Amb quin equip va guanyar Pau Gasol els seus anells de l''NBA?', 'Los Angeles Lakers', array['Memphis Grizzlies', 'San Antonio Spurs', 'Chicago Bulls']::text[]),
  (28, 'Quin va ser el primer equip de Pau Gasol a l''NBA?', 'Memphis Grizzlies', array['Los Angeles Lakers', 'Chicago Bulls', 'Toronto Raptors']::text[]),
  (29, 'Amb quin equip va guanyar l''anell de l''NBA Marc Gasol (2019)?', 'Toronto Raptors', array['Memphis Grizzlies', 'Los Angeles Lakers', 'Milwaukee Bucks']::text[]),
  (30, 'Qui és el màxim anotador de la història de l''NBA?', 'LeBron James', array['Kareem Abdul-Jabbar', 'Michael Jordan', 'Kobe Bryant']::text[]),
  (31, 'De quin equip eren els «Splash Brothers» (Curry i Thompson)?', 'Golden State Warriors', array['Houston Rockets', 'Cleveland Cavaliers', 'Boston Celtics']::text[]),
  (32, 'Quant dura un quart en un partit de l''NBA?', '12 minuts', array['10 minuts', '15 minuts', '20 minuts']::text[]),
  (33, 'Contra quina selecció va guanyar el «Dream Team» dels EUA la final de bàsquet de Barcelona 92?', 'Croàcia', array['Lituània', 'Espanya', 'Equip Unificat (ex-URSS)']::text[]),
  (34, 'Qui va encendre el peveter olímpic de Barcelona 92 amb una fletxa?', 'Antonio Rebollo', array['Fermín Cacho', 'Epi', 'Miguel Induráin']::text[]),
  (35, 'En quina prova va guanyar l''or Fermín Cacho a Barcelona 92?', '1.500 metres', array['800 metres', '5.000 metres', 'Marató']::text[]),
  (36, 'En quin esport és una llegenda Toni Bou?', 'Trial', array['Motocròs', 'Ral·lis', 'Enduro']::text[]),
  (37, 'En quin esport és famós Kilian Jornet?', 'Curses de muntanya', array['Escalada', 'Esquí alpí', 'Ciclisme']::text[]),
  (38, 'On és el circuit on es corre el Gran Premi de F1 a Catalunya?', 'Montmeló', array['Castellolí', 'Sitges', 'Granollers']::text[]),
  (39, 'Quin va ser el primer equip de Ricky Rubio a l''NBA?', 'Minnesota Timberwolves', array['Utah Jazz', 'Phoenix Suns', 'Cleveland Cavaliers']::text[]),
  (40, 'Quantes vegades va guanyar Rafa Nadal Roland Garros?', '14', array['11', '12', '13']::text[]),
  (41, 'Quin esport practica Carolina Marín?', 'Bàdminton', array['Tennis', 'Esquaix', 'Pàdel']::text[]),
  (42, 'Quants jugadors té cada equip a la pista en hoquei sobre patins (porter inclòs)?', '5', array['4', '6', '7']::text[]),
  (43, 'Quin mallot porta el millor escalador del Tour de França?', 'Blanc amb punts vermells', array['Groc', 'Verd', 'Blanc']::text[]),
  (44, 'Quina distància té una marató?', '42,195 km', array['40 km', '41,5 km', '45 km']::text[]),
  (45, 'Quin club té més Copes del Rei?', 'FC Barcelona', array['Athletic Club', 'València', 'Sevilla']::text[]),
  (46, 'Qui entrenava el Barça quan va guanyar la Champions del 2015?', 'Luis Enrique', array['Pep Guardiola', 'Tito Vilanova', 'Gerardo Martino']::text[]),
  (47, 'Contra quin equip va marcar Messi el seu primer gol oficial amb el Barça (2005)?', 'Albacete', array['Espanyol', 'Osasuna', 'Getafe']::text[]),
  (48, 'Quin jugador ha jugat més partits oficials amb el Barça?', 'Leo Messi', array['Xavi Hernández', 'Andrés Iniesta', 'Sergio Busquets']::text[]),
  (49, 'Qui entrenava el Barça quan va guanyar la Lliga 2024-25?', 'Hansi Flick', array['Xavi Hernández', 'Ronald Koeman', 'Ernesto Valverde']::text[]),
  (50, 'Quin jugador va ser el número 1 del draft de l''NBA del 2003?', 'LeBron James', array['Carmelo Anthony', 'Dwyane Wade', 'Chris Bosh']::text[]),
  (51, 'Quants anells de l''NBA va guanyar Shaquille O''Neal?', '4', array['2', '3', '5']::text[]),
  (52, 'Quin jugador de l''NBA era conegut com «The Black Mamba»?', 'Kobe Bryant', array['Michael Jordan', 'Allen Iverson', 'Kevin Durant']::text[]),
  (53, 'Quina selecció va guanyar el primer Mundial de futbol (1930)?', 'Uruguai', array['Brasil', 'Argentina', 'Itàlia']::text[])
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w;
insert into tv_cultura(id, q, a, w, easy) values
  (1, 'Quin grup canta «Bohemian Rhapsody»?', 'Queen', array['The Beatles', 'Pink Floyd', 'The Rolling Stones']::text[], true),
  (2, 'Qui va dirigir «Pulp Fiction»?', 'Quentin Tarantino', array['Martin Scorsese', 'Steven Spielberg', 'Guy Ritchie']::text[], true),
  (3, 'Quin grup canta «Boig per tu»?', 'Sau', array['Els Pets', 'Txarango', 'Manel']::text[], true),
  (4, 'Com es diu la cançó d''Adele per a James Bond que va guanyar l''Oscar?', 'Skyfall', array['Spectre', 'No Time to Die', 'Casino Royale']::text[], false),
  (5, 'Qui va escriure «El petit príncep»?', 'Antoine de Saint-Exupéry', array['Jules Verne', 'Victor Hugo', 'Albert Camus']::text[], true),
  (6, 'Qui canta «Thriller»?', 'Michael Jackson', array['Prince', 'Stevie Wonder', 'Lionel Richie']::text[], true),
  (7, 'Qui va dirigir «Titanic»?', 'James Cameron', array['Steven Spielberg', 'Ridley Scott', 'Christopher Nolan']::text[], true),
  (8, 'Quin grup canta «Smells Like Teen Spirit»?', 'Nirvana', array['Pearl Jam', 'Soundgarden', 'Foo Fighters']::text[], true),
  (9, 'De quina ciutat eren els Beatles?', 'Liverpool', array['Manchester', 'Londres', 'Birmingham']::text[], true),
  (10, 'Qui canta «Like a Prayer»?', 'Madonna', array['Cyndi Lauper', 'Whitney Houston', 'Kylie Minogue']::text[], true),
  (11, 'Quin actor fa de Jack Sparrow a «Pirates del Carib»?', 'Johnny Depp', array['Orlando Bloom', 'Brad Pitt', 'Javier Bardem']::text[], true),
  (12, 'Qui va escriure la saga de «Harry Potter»?', 'J. K. Rowling', array['J. R. R. Tolkien', 'Roald Dahl', 'C. S. Lewis']::text[], true),
  (13, 'Qui va escriure «Romeu i Julieta»?', 'William Shakespeare', array['Charles Dickens', 'Oscar Wilde', 'Christopher Marlowe']::text[], true),
  (14, 'Quin grup canta «Bon dia»?', 'Els Pets', array['Sopa de Cabra', 'Lax''n''Busto', 'Obrint Pas']::text[], false),
  (15, 'Quin grup canta «L''Empordà»?', 'Sopa de Cabra', array['Els Pets', 'Sau', 'Lax''n''Busto']::text[], false),
  (16, 'Qui va compondre «L''Estaca»?', 'Lluís Llach', array['Raimon', 'Joan Manuel Serrat', 'Pau Riba']::text[], false),
  (17, 'Qui canta «Al vent»?', 'Raimon', array['Lluís Llach', 'Joan Manuel Serrat', 'Maria del Mar Bonet']::text[], false),
  (18, 'De quin poble és Rosalía?', 'Sant Esteve Sesrovires', array['Sabadell', 'Terrassa', 'Martorell']::text[], false),
  (19, 'En quin disc de Rosalía hi ha «Malamente»?', 'El mal querer', array['Motomami', 'Los Ángeles', 'Lux']::text[], false),
  (20, 'Quin grup canta «Pa amb oli i sal»?', 'Blaumut', array['Manel', 'Txarango', 'Els Catarres']::text[], false),
  (21, 'Quin grup canta «Benvolgut»?', 'Manel', array['Els Amics de les Arts', 'Blaumut', 'Mishima']::text[], false),
  (22, 'Qui va dirigir «Pa negre»?', 'Agustí Villaronga', array['Isabel Coixet', 'Carla Simón', 'Bigas Luna']::text[], false),
  (23, 'Amb quina pel·lícula va guanyar Carla Simón l''Os d''Or de Berlín (2022)?', 'Alcarràs', array['Estiu 1993', 'Romería', 'Pa negre']::text[], false),
  (24, 'De quina pel·lícula és la frase «I''ll be back»?', 'Terminator', array['Rambo', 'Robocop', 'Predator']::text[], true),
  (25, 'De quina saga és la frase «Que la Força t''acompanyi»?', 'Star Wars', array['Star Trek', 'Dune', 'Matrix']::text[], true),
  (26, 'Quin estudi va fer «Toy Story»?', 'Pixar', array['DreamWorks', 'Illumination', 'Blue Sky']::text[], true),
  (27, 'Qui va dirigir «El Padrí»?', 'Francis Ford Coppola', array['Martin Scorsese', 'Brian De Palma', 'Sergio Leone']::text[], true),
  (28, 'Quina pel·lícula coreana va guanyar l''Oscar a la millor pel·lícula?', 'Paràsits', array['Old Boy', 'Burning', 'Train to Busan']::text[], false),
  (29, 'Amb quina pel·lícula va guanyar Leonardo DiCaprio el seu primer Oscar?', 'The Revenant', array['Titanic', 'El llop de Wall Street', 'Origen']::text[], false),
  (30, 'Quin grup canta «Hey Jude»?', 'The Beatles', array['The Rolling Stones', 'The Who', 'The Kinks']::text[], true),
  (31, 'Quin grup canta «Wonderwall»?', 'Oasis', array['Blur', 'Radiohead', 'Coldplay']::text[], true),
  (32, 'Qui canta «Shape of You»?', 'Ed Sheeran', array['Justin Bieber', 'Sam Smith', 'Harry Styles']::text[], true),
  (33, 'Qui canta «Shake It Off»?', 'Taylor Swift', array['Katy Perry', 'Lady Gaga', 'Ariana Grande']::text[], true),
  (34, 'On va néixer Freddie Mercury?', 'Zanzíbar', array['Índia', 'Londres', 'Egipte']::text[], false),
  (35, 'De quin país era Bob Marley?', 'Jamaica', array['Cuba', 'Trinitat i Tobago', 'Barbados']::text[], true),
  (36, 'Qui canta «Despacito» amb Daddy Yankee?', 'Luis Fonsi', array['Enrique Iglesias', 'J Balvin', 'Ricky Martin']::text[], true),
  (37, 'Qui canta «Macarena»?', 'Los del Río', array['Los Chunguitos', 'Camela', 'King África']::text[], true),
  (38, 'Quin actor fa de Màxim a «Gladiator» (2000)?', 'Russell Crowe', array['Mel Gibson', 'Brad Pitt', 'Gerard Butler']::text[], false),
  (39, 'Quin actor fa de Forrest Gump?', 'Tom Hanks', array['Kevin Costner', 'Robin Williams', 'Jim Carrey']::text[], true),
  (40, 'Qui va escriure «El Senyor dels Anells»?', 'J. R. R. Tolkien', array['C. S. Lewis', 'George R. R. Martin', 'J. K. Rowling']::text[], true),
  (41, 'Com es diu el pare de Simba a «El rei lleó»?', 'Mufasa', array['Scar', 'Rafiki', 'Zazu']::text[], true),
  (42, 'Qui va dirigir «Jurassic Park»?', 'Steven Spielberg', array['George Lucas', 'James Cameron', 'Robert Zemeckis']::text[], true),
  (43, 'Quin cotxe fa servir el Doc a «Retorn al futur»?', 'DeLorean', array['Ford Mustang', 'Cadillac', 'Chevrolet Camaro']::text[], false),
  (44, 'De quin país són els Daft Punk?', 'França', array['Alemanya', 'Bèlgica', 'Països Baixos']::text[], false),
  (45, 'De quin país és el grup ABBA?', 'Suècia', array['Noruega', 'Dinamarca', 'Finlàndia']::text[], true),
  (46, 'De quin país és el grup U2?', 'Irlanda', array['Escòcia', 'Anglaterra', 'Gal·les']::text[], true),
  (47, 'A qui anomenaven «el Rei del rock and roll»?', 'Elvis Presley', array['Chuck Berry', 'Little Richard', 'Jerry Lee Lewis']::text[], true),
  (48, 'Qui canta «Mediterráneo»?', 'Joan Manuel Serrat', array['Joaquín Sabina', 'Lluís Llach', 'Miguel Ríos']::text[], false),
  (49, 'De quina ciutat són els Estopa?', 'Cornellà de Llobregat', array['L''Hospitalet de Llobregat', 'Badalona', 'Sabadell']::text[], false),
  (50, 'Quina pel·lícula d''Almodóvar va guanyar l''Oscar a la millor pel·lícula estrangera (2000)?', 'Todo sobre mi madre', array['Volver', 'Hable con ella', 'Mujeres al borde de un ataque de nervios']::text[], false),
  (51, 'Amb quina pel·lícula va guanyar Javier Bardem l''Oscar?', 'No és país per a vells', array['Mar adentro', 'Biutiful', 'Skyfall']::text[], false),
  (52, 'Qui canta «Rolling in the Deep»?', 'Adele', array['Amy Winehouse', 'Duffy', 'Florence + The Machine']::text[], true),
  (53, 'Quina pel·lícula va guanyar l''Oscar a la millor pel·lícula el 2026?', 'One Battle After Another', array['Sinners', 'Hamnet', 'Frankenstein']::text[], false),
  (54, 'Qui va guanyar l''Oscar al millor actor el 2026?', 'Michael B. Jordan', array['Leonardo DiCaprio', 'Timothée Chalamet', 'Ethan Hawke']::text[], false),
  (55, 'Qui va guanyar l''Oscar a la millor direcció el 2026?', 'Paul Thomas Anderson', array['Ryan Coogler', 'Chloé Zhao', 'Joachim Trier']::text[], false),
  (56, 'Qui va guanyar el 2026 el primer Grammy a l''àlbum de l''any per a un disc en castellà?', 'Bad Bunny', array['Rosalía', 'Karol G', 'Shakira']::text[], false),
  (57, 'Quin grup va fer quatre concerts seguits a l''Estadi Olímpic l''octubre del 2026?', 'Oques Grasses', array['Els Catarres', 'The Tyets', 'Mishima']::text[], false),
  (58, 'Quin actor va plegar de «Polònia» el 2026, després de més de vint anys?', 'Queco Novell', array['Pep Plaza', 'Cesc Casanova', 'Ivan Labanda']::text[], false),
  (59, 'Quina va guanyar l''Oscar a la millor pel·lícula d''animació el 2026?', 'KPop Demon Hunters', array['Zootròpolis 2', 'Elio', 'Arco']::text[], false),
  (60, 'Qui va dirigir «Vertigen»?', 'Alfred Hitchcock', array['Orson Welles', 'Billy Wilder', 'Fritz Lang']::text[], false),
  (61, 'Qui va dirigir «2001: Una odissea de l''espai»?', 'Stanley Kubrick', array['Ridley Scott', 'Andrei Tarkovski', 'George Lucas']::text[], false),
  (62, 'Qui va dirigir «Blade Runner» (1982)?', 'Ridley Scott', array['James Cameron', 'Paul Verhoeven', 'John Carpenter']::text[], false),
  (63, 'Qui va dirigir «El viatge de Chihiro»?', 'Hayao Miyazaki', array['Isao Takahata', 'Mamoru Hosoda', 'Satoshi Kon']::text[], false),
  (64, 'Qui va dirigir «Anora»?', 'Sean Baker', array['Yorgos Lanthimos', 'Greta Gerwig', 'Ari Aster']::text[], false),
  (65, 'Qui va dirigir «Paràsits»?', 'Bong Joon-ho', array['Park Chan-wook', 'Lee Chang-dong', 'Kim Ki-duk']::text[], false),
  (66, 'Quin actor feia de Tony Soprano?', 'James Gandolfini', array['Steve Buscemi', 'Joe Pesci', 'Ray Liotta']::text[], false),
  (67, 'A quina ciutat passa «Breaking Bad»?', 'Albuquerque', array['Phoenix', 'El Paso', 'Tucson']::text[], false),
  (68, 'A quina ciutat passa «The Wire»?', 'Baltimore', array['Detroit', 'Chicago', 'Filadèlfia']::text[], false),
  (69, 'Quin grup va treure «OK Computer»?', 'Radiohead', array['Blur', 'Muse', 'The Verve']::text[], false),
  (70, 'Quin grup va treure «Rumours»?', 'Fleetwood Mac', array['Eagles', 'Bee Gees', 'Supertramp']::text[], false),
  (71, 'Quin grup va treure «The Dark Side of the Moon»?', 'Pink Floyd', array['Led Zeppelin', 'Genesis', 'Deep Purple']::text[], false),
  (72, 'Qui canta «Purple Rain»?', 'Prince', array['David Bowie', 'Stevie Wonder', 'George Michael']::text[], false),
  (73, 'Quin grup va treure «London Calling»?', 'The Clash', array['Sex Pistols', 'Ramones', 'The Jam']::text[], false),
  (74, 'Qui és el cantant de The Cure?', 'Robert Smith', array['Morrissey', 'Ian Curtis', 'Dave Gahan']::text[], false),
  (75, 'Quin grup canta «Blue Monday»?', 'New Order', array['Depeche Mode', 'The Cure', 'Pet Shop Boys']::text[], false),
  (76, 'Quin grup va treure el disc «Batiscafo Katiuscas»?', 'Antònia Font', array['Manel', 'Mishima', 'Els Pets']::text[], false),
  (77, 'Quin grup canta «Llença''t»?', 'Lax''n''Busto', array['Sopa de Cabra', 'Gossos', 'Els Pets']::text[], false),
  (78, 'Quin grup canta «Corren», amb Macaco?', 'Gossos', array['Lax''n''Busto', 'Sau', 'Txarango']::text[], false),
  (79, 'Quin grup canta «La flama»?', 'Obrint Pas', array['La Gossa Sorda', 'Txarango', 'Zoo']::text[], false),
  (80, 'Quin grup canta «Jean-Luc»?', 'Els Amics de les Arts', array['Manel', 'Antònia Font', 'Blaumut']::text[], false),
  (81, 'Quin grup canta «Coti x Coti»?', 'The Tyets', array['Figa Flawas', 'Stay Homas', '31 FAM']::text[], false),
  (82, 'Com es diu el disc que Rosalía va treure el 2025?', 'Lux', array['Motomami', 'El mal querer', 'Los Ángeles']::text[], false),
  (83, 'Qui va dirigir «Estiu 1993»?', 'Carla Simón', array['Neus Ballús', 'Isabel Coixet', 'Elena Martín']::text[], false),
  (84, 'Quin actor fa de conductor d''autobús a «El 47»?', 'Eduard Fernández', array['Sergi López', 'David Verdaguer', 'Francesc Orella']::text[], false),
  (85, 'Qui va dirigir «La societat de la neu»?', 'J. A. Bayona', array['Alejandro Amenábar', 'Rodrigo Sorogoyen', 'Cesc Gay']::text[], false),
  (86, 'Qui va dirigir «Mar adentro»?', 'Alejandro Amenábar', array['Fernando León de Aranoa', 'Julio Medem', 'Pedro Almodóvar']::text[], false),
  (87, 'Qui va dirigir la pel·lícula «Fargo»?', 'Els germans Coen', array['David Fincher', 'Quentin Tarantino', 'David Lynch']::text[], false),
  (88, 'Qui va crear «Twin Peaks» amb Mark Frost?', 'David Lynch', array['David Fincher', 'Tim Burton', 'Chris Carter']::text[], false),
  (89, 'Qui va escriure «Crim i càstig»?', 'Fiódor Dostoievski', array['Lev Tolstoi', 'Ivan Turguénev', 'Mikhaïl Bulgàkov']::text[], false),
  (90, 'Qui va escriure «El vigilant en el camp de sègol»?', 'J. D. Salinger', array['Jack Kerouac', 'John Steinbeck', 'Ernest Hemingway']::text[], false),
  (91, 'Qui va escriure «Un món feliç»?', 'Aldous Huxley', array['George Orwell', 'Ray Bradbury', 'Isaac Asimov']::text[], false),
  (92, 'Qui va escriure «Canto jo i la muntanya balla»?', 'Irene Solà', array['Eva Baltasar', 'Marta Orriols', 'Maria Barbal']::text[], false),
  (93, 'Qui va escriure «El nom de la rosa»?', 'Umberto Eco', array['Italo Calvino', 'Ken Follett', 'Primo Levi']::text[], false),
  (94, 'Qui era el bateria de Nirvana?', 'Dave Grohl', array['Krist Novoselic', 'Chad Smith', 'Lars Ulrich']::text[], false),
  (95, 'Qui és el guitarrista de Queen?', 'Brian May', array['Jimmy Page', 'David Gilmour', 'Keith Richards']::text[], false),
  (96, 'Qui va compondre la música d''«El bo, el lleig i el dolent»?', 'Ennio Morricone', array['Nino Rota', 'John Williams', 'Bernard Herrmann']::text[], false),
  (97, 'Qui va compondre la música d''«Interstellar»?', 'Hans Zimmer', array['John Williams', 'Howard Shore', 'Ludwig Göransson']::text[], false)
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, easy = excluded.easy;
insert into tv_ciencia(id, q, a, w) values
  (1, 'Quin gas respirem per viure?', 'Oxigen', array['Nitrogen', 'Heli', 'Hidrogen']::text[]),
  (2, 'A quina temperatura bull l''aigua a nivell del mar?', '100 °C', array['90 °C', '110 °C', '120 °C']::text[]),
  (3, 'Quina és la fórmula de l''aigua?', 'H₂O', array['HO₂', 'H₂O₂', 'CO₂']::text[]),
  (4, 'Quin planeta es coneix com el planeta vermell?', 'Mart', array['Venus', 'Júpiter', 'Mercuri']::text[]),
  (5, 'Quina força ens manté enganxats a terra?', 'La gravetat', array['La fricció', 'El magnetisme', 'La inèrcia']::text[]),
  (6, 'Què mesura un termòmetre?', 'La temperatura', array['La pressió', 'La humitat', 'El pes']::text[]),
  (7, 'Quants costats té un hexàgon?', '6', array['5', '7', '8']::text[]),
  (8, 'Quants graus sumen els angles d''un triangle?', '180°', array['90°', '270°', '360°']::text[]),
  (9, 'Quin òrgan bombeja la sang?', 'El cor', array['El fetge', 'Els pulmons', 'El ronyó']::text[]),
  (10, 'Què neix d''un capgròs?', 'Una granota', array['Un peix', 'Una sargantana', 'Una libèl·lula']::text[]),
  (11, 'Què fa un gas quan s''escalfa, si el deixes?', 'S''expandeix', array['Es contrau', 'Es congela', 'S''oxida']::text[]),
  (12, 'Quin metall atrau un imant?', 'El ferro', array['L''alumini', 'El coure', 'L''or']::text[]),
  (13, 'Com es diu el pas de líquid a gas?', 'Evaporació', array['Condensació', 'Fusió', 'Solidificació']::text[]),
  (14, 'Com es diu el pas de sòlid a líquid?', 'Fusió', array['Sublimació', 'Condensació', 'Ebullició']::text[]),
  (15, 'Quina part de la planta absorbeix l''aigua del sòl?', 'L''arrel', array['La fulla', 'La flor', 'El fruit']::text[]),
  (16, 'Quin planeta té els anells més visibles?', 'Saturn', array['Mart', 'Venus', 'Neptú']::text[]),
  (17, 'Quant triga la Terra a fer la volta al Sol?', 'Un any', array['Un dia', 'Un mes', 'Deu anys']::text[]),
  (18, 'Què provoca les marees, sobretot?', 'La Lluna', array['El vent', 'Els volcans', 'La rotació de Mart']::text[]),
  (19, 'Quina és la fórmula de la sal de cuina?', 'NaCl', array['KCl', 'CaCO₃', 'NaOH']::text[]),
  (20, 'Amb quina unitat es mesura la força?', 'Newton', array['Watt', 'Volt', 'Pascal']::text[]),
  (21, 'Amb quina unitat es mesura el corrent elèctric?', 'Ampere', array['Volt', 'Ohm', 'Joule']::text[]),
  (22, 'Què és més petit?', 'Un àtom', array['Una cèl·lula', 'Un bacteri', 'Un gra de sorra']::text[]),
  (23, 'Quin d''aquests animals és un mamífer?', 'El dofí', array['El tauró', 'El pingüí', 'La tortuga']::text[]),
  (24, 'On és la molècula d''ADN, sobretot, en una cèl·lula humana?', 'Al nucli', array['A la membrana', 'Als ribosomes', 'Al citoplasma']::text[]),
  (25, 'Quin sentit perds si se''t fa malbé la retina?', 'La vista', array['L''oïda', 'L''olfacte', 'El gust']::text[]),
  (26, 'Quin d''aquests nombres és primer?', '17', array['15', '21', '27']::text[]),
  (27, 'Quant val el nombre pi, aproximadament?', '3,14', array['2,72', '1,62', '3,41']::text[]),
  (28, 'Quin científic s''associa amb una poma que cau?', 'Newton', array['Galileu', 'Darwin', 'Einstein']::text[]),
  (29, 'Qui va proposar l''evolució per selecció natural?', 'Charles Darwin', array['Gregor Mendel', 'Louis Pasteur', 'Isaac Newton']::text[]),
  (30, 'De què està fet, sobretot, el Sol?', 'Hidrogen', array['Oxigen', 'Ferro', 'Carboni']::text[]),
  (31, 'Quin gas fa que les begudes tinguin bombolles?', 'Diòxid de carboni', array['Oxigen', 'Monòxid de carboni', 'Nitrogen']::text[]),
  (32, 'Quin gas fa que els globus de fira pugin?', 'Heli', array['Oxigen', 'Argó', 'Diòxid de carboni']::text[]),
  (33, 'Quants grams té un quilo i mig?', '1.500', array['150', '1.050', '15.000']::text[]),
  (34, 'Per què sura el gel a l''aigua?', 'És menys dens', array['És més fred', 'És més dens', 'Té sal a dins']::text[]),
  (35, 'Què arriba abans en una tempesta?', 'El llamp', array['El tro', 'Arriben alhora', 'Depèn del vent']::text[]),
  (36, 'Quina estructura separa una cèl·lula de l''exterior?', 'La membrana', array['El nucli', 'El mitocondri', 'El cromosoma']::text[]),
  (37, 'Quin gas és el més abundant a l''aire?', 'Nitrogen', array['Oxigen', 'Argó', 'Diòxid de carboni']::text[]),
  (38, 'Quin element té el símbol «K»?', 'Potassi', array['Criptó', 'Calci', 'Cobalt']::text[]),
  (39, 'Quin element té el símbol «Na»?', 'Sodi', array['Nitrogen', 'Neó', 'Níquel']::text[]),
  (40, 'Quin element té el símbol «Ag»?', 'Plata', array['Or', 'Argó', 'Alumini']::text[]),
  (41, 'Quin element té el símbol «Pb»?', 'Plom', array['Fòsfor', 'Platí', 'Pal·ladi']::text[]),
  (42, 'Quin és l''element número 1 de la taula periòdica?', 'Hidrogen', array['Heli', 'Carboni', 'Oxigen']::text[]),
  (43, 'De què són fets tant el diamant com el grafit?', 'Carboni', array['Silici', 'Quars', 'Plom']::text[]),
  (44, 'Quina partícula de l''àtom té càrrega negativa?', 'L''electró', array['El protó', 'El neutró', 'El fotó']::text[]),
  (45, 'Quina partícula de l''àtom no té càrrega?', 'El neutró', array['El protó', 'L''electró', 'L''ió']::text[]),
  (46, 'Quina cèl·lula de la sang transporta l''oxigen?', 'El glòbul vermell', array['El glòbul blanc', 'La plaqueta', 'El limfòcit']::text[]),
  (47, 'Quants cromosomes té una cèl·lula humana normal?', '46', array['23', '44', '48']::text[]),
  (48, 'Quin òrgan produeix la insulina?', 'El pàncrees', array['El fetge', 'La melsa', 'El ronyó']::text[]),
  (49, 'Quina part de la cèl·lula produeix l''energia?', 'El mitocondri', array['El nucli', 'El ribosoma', 'El vacúol']::text[]),
  (50, 'Quina molècula dona el color verd a les plantes?', 'Clorofil·la', array['Carotè', 'Melanina', 'Hemoglobina']::text[]),
  (51, 'Amb quina unitat es mesura la potència?', 'Watt', array['Joule', 'Newton', 'Ampere']::text[]),
  (52, 'Amb quina unitat es mesura la resistència elèctrica?', 'Ohm', array['Volt', 'Farad', 'Tesla']::text[]),
  (53, 'Amb quina unitat es mesura la freqüència?', 'Hertz', array['Decibel', 'Joule', 'Lux']::text[]),
  (54, 'Quina és la temperatura del zero absolut?', '−273 °C', array['−100 °C', '−459 °C', '−200 °C']::text[]),
  (55, 'A quina velocitat va el so a l''aire, més o menys?', '340 m/s', array['34 m/s', '1.500 m/s', '3.400 m/s']::text[]),
  (56, 'Quant triga la llum del Sol a arribar a la Terra?', '8 minuts', array['8 segons', '1 hora', '1 dia']::text[]),
  (57, 'Quin és el planeta més calent del sistema solar?', 'Venus', array['Mercuri', 'Mart', 'Júpiter']::text[]),
  (58, 'Al voltant de quin planeta gira Tità?', 'Saturn', array['Júpiter', 'Neptú', 'Urà']::text[]),
  (59, 'Al voltant de quin planeta gira Europa?', 'Júpiter', array['Saturn', 'Mart', 'Urà']::text[]),
  (60, 'En quina galàxia som?', 'La Via Làctia', array['Andròmeda', 'Orió', 'Magallanes']::text[]),
  (61, 'Què mesura l''escala de Richter?', 'Els terratrèmols', array['Els huracans', 'Els volcans', 'Els tsunamis']::text[]),
  (62, 'Quin instrument mesura la pressió atmosfèrica?', 'El baròmetre', array['L''higròmetre', 'L''anemòmetre', 'El sismògraf']::text[]),
  (63, 'En quina capa de l''atmosfera vivim?', 'Troposfera', array['Estratosfera', 'Mesosfera', 'Termosfera']::text[]),
  (64, 'Quina capa de la Terra és líquida?', 'El nucli extern', array['El nucli intern', 'L''escorça', 'La litosfera']::text[]),
  (65, 'Si el pH d''un líquid és 2, com és?', 'Àcid', array['Bàsic', 'Neutre', 'Salat']::text[]),
  (66, 'Quin àcid tens a l''estómac?', 'Clorhídric', array['Sulfúric', 'Cítric', 'Acètic']::text[]),
  (67, 'Quin àcid té el vinagre?', 'Acètic', array['Cítric', 'Làctic', 'Clorhídric']::text[]),
  (68, 'Què es forma quan el ferro s''oxida?', 'Rovell', array['Acer', 'Sutge', 'Calç']::text[]),
  (69, 'De quins metalls és l''aliatge del bronze?', 'Coure i estany', array['Coure i zinc', 'Ferro i carboni', 'Plom i estany']::text[]),
  (70, 'Amb què es fa l''acer, a més de ferro?', 'Carboni', array['Coure', 'Plom', 'Sofre']::text[]),
  (71, 'Quin planeta és el més lluny del Sol?', 'Neptú', array['Urà', 'Saturn', 'Júpiter']::text[]),
  (72, 'Quina vitamina prevé l''escorbut?', 'Vitamina C', array['Vitamina D', 'Vitamina A', 'Vitamina K']::text[]),
  (73, 'Quin grup sanguini és el donant universal?', 'O negatiu', array['AB positiu', 'A positiu', 'B negatiu']::text[]),
  (74, 'Per què veiem el cel blau?', 'L''aire dispersa la llum', array['Reflecteix el mar', 'L''ozó és blau', 'El Sol fa llum blava']::text[]),
  (75, 'Llences dues monedes: quina probabilitat hi ha de dues cares?', '1/4', array['1/2', '1/3', '1/8']::text[]),
  (76, 'Quina és l''arrel quadrada de 169?', '13', array['12', '14', '17']::text[]),
  (77, 'Quant fa 2 elevat a 10?', '1.024', array['512', '1.000', '2.048']::text[]),
  (78, 'Quina és la hipotenusa si els catets fan 3 i 4?', '5', array['6', '7', '12']::text[]),
  (79, 'Quants litres té un metre cúbic?', '1.000', array['100', '10', '10.000']::text[]),
  (80, 'Quina àrea té un triangle de base 10 i altura 6?', '30', array['60', '16', '36']::text[]),
  (81, 'Quins raigs s''usen en una radiografia?', 'Raigs X', array['Ultraviolats', 'Infrarojos', 'Raigs gamma']::text[]),
  (82, 'A la Lluna, què cau més de pressa?', 'Cauen igual', array['Un martell', 'Una ploma', 'Depèn de la mida']::text[]),
  (83, 'Quina llei diu que tota acció té una reacció igual i oposada?', 'La 3a de Newton', array['La 1a de Newton', 'La d''Ohm', 'La de Hooke']::text[]),
  (84, 'Quin animal té tres cors?', 'El pop', array['El cavall', 'La balena', 'El cocodril']::text[]),
  (85, 'Quin d''aquests mamífers pon ous?', 'L''ornitorinc', array['El koala', 'L''ós formiguer', 'El castor']::text[]),
  (86, 'Quants parells de costelles té normalment una persona?', '12', array['10', '11', '14']::text[]),
  (87, 'Què causa la grip?', 'Un virus', array['Un bacteri', 'Un fong', 'Un paràsit']::text[]),
  (88, 'Contra què no serveixen els antibiòtics?', 'Els virus', array['Els bacteris', 'La salmonel·la', 'La tuberculosi']::text[]),
  (89, 'Quin satèl·lit va ser el primer a orbitar la Terra?', 'Sputnik 1', array['Apollo 11', 'Hubble', 'Explorer 1']::text[]),
  (90, 'Quants anys té la Terra, més o menys?', '4.500 milions', array['450 milions', '45 milions', '13.800 milions']::text[]),
  (91, 'Quants anys té l''univers, més o menys?', '13.800 milions', array['4.500 milions', '8.200 milions', '20.000 milions']::text[]),
  (92, 'Quin element té el símbol «W»?', 'Tungstè', array['Vanadi', 'Wolfeni', 'Zirconi']::text[]),
  (93, 'Quin element té el símbol «Sn»?', 'Estany', array['Antimoni', 'Sofre', 'Seleni']::text[]),
  (94, 'Quin element té el símbol «Hg»?', 'Mercuri', array['Hafni', 'Heli', 'Holmi']::text[]),
  (95, 'Quin element té el símbol «Sb»?', 'Antimoni', array['Estany', 'Estronci', 'Escandi']::text[]),
  (96, 'Quants protons té un àtom de carboni?', '6', array['4', '8', '12']::text[]),
  (97, 'Quin d''aquests és un gas noble?', 'Criptó', array['Clor', 'Nitrogen', 'Fluor']::text[]),
  (98, 'Quin element és líquid a temperatura ambient?', 'Brom', array['Clor', 'Iode', 'Sofre']::text[]),
  (99, 'Quin és l''element més electronegatiu?', 'Fluor', array['Oxigen', 'Clor', 'Cesi']::text[]),
  (100, 'Quant val el nombre d''Avogadro?', '6,022 × 10²³', array['3 × 10⁸', '6,626 × 10⁻³⁴', '1,602 × 10⁻¹⁹']::text[]),
  (101, 'Què representa la «h» a la fórmula E = h·f?', 'La constant de Planck', array['L''altura', 'L''entalpia', 'La constant de Hubble']::text[]),
  (102, 'Quina fórmula dona l''energia cinètica?', '½·m·v²', array['m·g·h', 'm·v', 'm·a']::text[]),
  (103, 'Quina llei relaciona voltatge, corrent i resistència?', 'La llei d''Ohm', array['La llei de Hooke', 'La llei de Boyle', 'La llei de Snell']::text[]),
  (104, 'Quina llei descriu la refracció de la llum?', 'La llei de Snell', array['La llei de Boyle', 'La llei de Faraday', 'La llei d''Ohm']::text[]),
  (105, 'Quina magnitud mesura el desordre d''un sistema?', 'L''entropia', array['L''entalpia', 'La inèrcia', 'La impedància']::text[]),
  (106, 'Quin principi impedeix saber alhora posició i velocitat exactes?', 'El d''incertesa', array['El d''exclusió', 'El de Pascal', 'El de Bernoulli']::text[]),
  (107, 'Qui va formular el principi d''incertesa?', 'Heisenberg', array['Schrödinger', 'Bohr', 'Dirac']::text[]),
  (108, 'Per què li van donar el Nobel a Einstein?', 'L''efecte fotoelèctric', array['La relativitat', 'La bomba atòmica', 'El bosó de Higgs']::text[]),
  (109, 'Quin científic va posar un gat en una caixa (de pensament)?', 'Schrödinger', array['Heisenberg', 'Pavlov', 'Feynman']::text[]),
  (110, 'Qui va ordenar els elements en la primera taula periòdica d''èxit?', 'Mendeléiev', array['Lavoisier', 'Dalton', 'Rutherford']::text[]),
  (111, 'Qui va descobrir les lleis de l''herència amb pèsols?', 'Gregor Mendel', array['Charles Darwin', 'Louis Pasteur', 'Francis Crick']::text[]),
  (112, 'Quina base de l''ADN s''aparella amb l''adenina?', 'Timina', array['Guanina', 'Citosina', 'Uracil']::text[]),
  (113, 'Quina base té l''ARN que no té l''ADN?', 'Uracil', array['Timina', 'Adenina', 'Guanina']::text[]),
  (114, 'Quin orgànul fabrica les proteïnes?', 'El ribosoma', array['El lisosoma', 'El mitocondri', 'El vacúol']::text[]),
  (115, 'Quin és l''os més petit del cos humà?', 'L''estrep', array['El martell', 'L''enclusa', 'El calcani']::text[]),
  (116, 'Quin metall té l''hemoglobina?', 'Ferro', array['Coure', 'Zinc', 'Magnesi']::text[]),
  (117, 'Quin metall té la clorofil·la al centre?', 'Magnesi', array['Ferro', 'Calci', 'Manganès']::text[]),
  (118, 'Quina hormona regula el son?', 'Melatonina', array['Cortisol', 'Adrenalina', 'Insulina']::text[]),
  (119, 'Quina glàndula fabrica l''adrenalina?', 'La suprarenal', array['La tiroide', 'La hipòfisi', 'El pàncrees']::text[]),
  (120, 'Quin és el mineral més dur de l''escala de Mohs?', 'Diamant', array['Quars', 'Corindó', 'Topazi']::text[]),
  (121, 'Quin és el mineral més tou de l''escala de Mohs?', 'Talc', array['Guix', 'Calcita', 'Fluorita']::text[]),
  (122, 'Quin tipus de roca és el marbre?', 'Metamòrfica', array['Ígnia', 'Sedimentària', 'Volcànica']::text[]),
  (123, 'Quin tipus de roca és el basalt?', 'Volcànica', array['Sedimentària', 'Metamòrfica', 'Orgànica']::text[]),
  (124, 'Quina és l''estrella més propera després del Sol?', 'Pròxima Centauri', array['Sírius', 'Polar', 'Betelgeuse']::text[]),
  (125, 'Quin planeta gira gairebé estirat de costat?', 'Urà', array['Neptú', 'Saturn', 'Mart']::text[]),
  (126, 'En quin planeta un dia dura més que un any?', 'Venus', array['Mercuri', 'Mart', 'Neptú']::text[]),
  (127, 'Què mesura un any llum?', 'Distància', array['Temps', 'Velocitat', 'Brillantor']::text[]),
  (128, 'Quina és la derivada de x³?', '3x²', array['x²', '3x', 'x⁴/4']::text[]),
  (129, 'Quant fa el logaritme en base 10 de 1.000?', '3', array['10', '100', '4']::text[]),
  (130, 'Quina probabilitat hi ha de sumar 7 amb dos daus?', '1/6', array['1/7', '1/12', '1/9']::text[]),
  (131, 'Quin és el següent nombre: 1, 1, 2, 3, 5, 8…?', '13', array['11', '12', '16']::text[]),
  (132, 'Quant sumen tots els nombres de l''1 al 100?', '5.050', array['5.000', '4.950', '10.100']::text[]),
  (133, 'Quin nombre és primer?', '97', array['91', '87', '93']::text[]),
  (134, 'Quantes cares té un dodecàedre?', '12', array['10', '20', '8']::text[]),
  (135, 'Quant fa 5! (factorial de 5)?', '120', array['25', '60', '125']::text[]),
  (136, 'Quina és la fórmula del metà?', 'CH₄', array['C₂H₆', 'NH₃', 'CO']::text[]),
  (137, 'Quina és la fórmula de l''amoníac?', 'NH₃', array['NO₂', 'CH₄', 'HNO₃']::text[]),
  (138, 'Quin gas és el principal del gas natural?', 'Metà', array['Butà', 'Propà', 'Età']::text[]),
  (139, 'Quin gas fa olor d''ou podrit?', 'Sulfur d''hidrogen', array['Monòxid de carboni', 'Metà', 'Amoníac']::text[]),
  (140, 'Quina partícula van confirmar al CERN el 2012?', 'El bosó de Higgs', array['El neutrí', 'El gravitó', 'El quark dalt']::text[]),
  (141, 'Quin telescopi espacial es va llançar el Nadal del 2021?', 'James Webb', array['Hubble', 'Kepler', 'Spitzer']::text[]),
  (142, 'Quant pesa a la Lluna qui aquí pesa 60 kg?', 'Com 10 kg aquí', array['Com 30 kg aquí', 'Com 20 kg aquí', 'Com 6 kg aquí']::text[])
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w;
insert into tv_actualitat(id, q, a, w, fins) values
  (1, 'Qui és el primer ministre del Regne Unit?', 'Andy Burnham', array['Keir Starmer', 'Rishi Sunak', 'Wes Streeting']::text[], date '2027-12-31'),
  (2, 'Qui és el canceller d''Alemanya?', 'Friedrich Merz', array['Olaf Scholz', 'Robert Habeck', 'Markus Söder']::text[], date '2027-12-31'),
  (3, 'Qui és el primer ministre del Canadà?', 'Mark Carney', array['Justin Trudeau', 'Pierre Poilievre', 'Jagmeet Singh']::text[], date '2027-12-31'),
  (4, 'Qui està al capdavant del govern del Japó?', 'Sanae Takaichi', array['Shigeru Ishiba', 'Fumio Kishida', 'Shinjirō Koizumi']::text[], date '2027-12-31'),
  (5, 'Qui és el primer ministre d''Israel?', 'Gadi Eisenkot', array['Benjamin Netanyahu', 'Yair Lapid', 'Benny Gantz']::text[], date '2027-12-31'),
  (6, 'Qui és el primer ministre d''Hongria?', 'Péter Magyar', array['Viktor Orbán', 'Péter Szijjártó', 'Robert Fico']::text[], date '2027-12-31'),
  (7, 'Qui presideix Mèxic?', 'Claudia Sheinbaum', array['Andrés Manuel López Obrador', 'Xóchitl Gálvez', 'Marcelo Ebrard']::text[], date '2027-12-31'),
  (8, 'Qui està al capdavant del govern d''Itàlia?', 'Giorgia Meloni', array['Matteo Salvini', 'Elly Schlein', 'Mario Draghi']::text[], date '2027-12-31'),
  (9, 'Qui presideix el Brasil?', 'Lula da Silva', array['Jair Bolsonaro', 'Flávio Bolsonaro', 'Dilma Rousseff']::text[], date '2027-12-31'),
  (10, 'Qui és el president de Xile?', 'José Antonio Kast', array['Gabriel Boric', 'Jeannette Jara', 'Evelyn Matthei']::text[], date '2027-12-31'),
  (11, 'Qui és el president de Colòmbia?', 'Abelardo de la Espriella', array['Gustavo Petro', 'Iván Cepeda', 'Iván Duque']::text[], date '2027-12-31'),
  (12, 'Qui presideix el Perú?', 'Keiko Fujimori', array['Dina Boluarte', 'Pedro Castillo', 'Roberto Sánchez']::text[], date '2027-12-31'),
  (13, 'Qui és el primer ministre dels Països Baixos?', 'Rob Jetten', array['Mark Rutte', 'Geert Wilders', 'Dick Schoof']::text[], date '2027-12-31'),
  (14, 'Qui és el primer ministre de França?', 'Sébastien Lecornu', array['François Bayrou', 'Michel Barnier', 'Gabriel Attal']::text[], date '2027-04-15'),
  (15, 'Qui és el president de Polònia?', 'Karol Nawrocki', array['Andrzej Duda', 'Rafał Trzaskowski', 'Lech Wałęsa']::text[], date '2027-12-31'),
  (16, 'Qui és el president de Portugal?', 'António José Seguro', array['Marcelo Rebelo de Sousa', 'André Ventura', 'António Costa']::text[], date '2027-12-31'),
  (17, 'Qui és el primer ministre de Portugal?', 'Luís Montenegro', array['António Costa', 'André Ventura', 'Pedro Nuno Santos']::text[], date '2027-12-31'),
  (18, 'Qui és el primer ministre de Txèquia?', 'Andrej Babiš', array['Petr Fiala', 'Petr Pavel', 'Robert Fico']::text[], date '2027-12-31'),
  (19, 'Qui presideix Irlanda?', 'Catherine Connolly', array['Michael D. Higgins', 'Heather Humphreys', 'Micheál Martin']::text[], date '2027-12-31'),
  (20, 'Qui és el president de Corea del Sud?', 'Lee Jae-myung', array['Yoon Suk-yeol', 'Moon Jae-in', 'Han Duck-soo']::text[], date '2027-12-31'),
  (21, 'Qui és el president de Bolívia?', 'Rodrigo Paz', array['Luis Arce', 'Evo Morales', 'Jorge Quiroga']::text[], date '2027-12-31'),
  (22, 'Qui presideix Veneçuela des de la captura de Nicolás Maduro?', 'Delcy Rodríguez', array['María Corina Machado', 'Edmundo González', 'Diosdado Cabello']::text[], date '2027-04-30'),
  (23, 'Qui és el president de Síria?', 'Ahmed al-Sharaa', array['Baixar al-Assad', 'Mazloum Abdi', 'Riad Hijab']::text[], date '2027-12-31'),
  (24, 'Qui és el rei de Noruega?', 'Haakon VIII', array['Harald V', 'Olav V', 'Frederic X']::text[], date '2027-12-31'),
  (25, 'Qui és el rei de Dinamarca?', 'Frederic X', array['Cristià XI', 'Haakon VIII', 'Carles XVI Gustau']::text[], date '2027-12-31'),
  (26, 'Qui és el líder suprem de l''Iran?', 'Mojtaba Khamenei', array['Ali Khamenei', 'Masoud Pezeshkian', 'Hassan Rouhani']::text[], date '2027-12-31'),
  (27, 'Qui és el president de l''Argentina?', 'Javier Milei', array['Alberto Fernández', 'Sergio Massa', 'Mauricio Macri']::text[], date '2027-10-20'),
  (28, 'Qui és el president de l''Uruguai?', 'Yamandú Orsi', array['Luis Lacalle Pou', 'Álvaro Delgado', 'Tabaré Vázquez']::text[], date '2027-12-31'),
  (29, 'Qui és el cap de govern d''Andorra?', 'Xavier Espot', array['Antoni Martí', 'Jaume Bartumeu', 'Albert Pintat']::text[], date '2027-02-28'),
  (30, 'Qui presideix el Parlament de Catalunya?', 'Josep Rull', array['Anna Erra', 'Laura Borràs', 'Roger Torrent']::text[], date '2027-12-31'),
  (31, 'Qui presideix el Congrés dels Diputats?', 'Cayetana Álvarez de Toledo', array['Francina Armengol', 'Meritxell Batet', 'Cuca Gamarra']::text[], date '2027-12-31'),
  (32, 'Qui és l''alcalde de Barcelona?', 'Jaume Collboni', array['Xavier Trias', 'Ada Colau', 'Ernest Maragall']::text[], date '2027-05-15'),
  (33, 'Qui és el president de Romania?', 'Nicușor Dan', array['Klaus Iohannis', 'George Simion', 'Călin Georgescu']::text[], date '2027-12-31'),
  (34, 'Qui és el primer ministre d''Austràlia?', 'Anthony Albanese', array['Scott Morrison', 'Peter Dutton', 'Malcolm Turnbull']::text[], date '2027-12-31'),
  (35, 'Qui és el president d''Indonèsia?', 'Prabowo Subianto', array['Joko Widodo', 'Ferdinand Marcos Jr.', 'Anwar Ibrahim']::text[], date '2027-12-31'),
  (36, 'Qui és el primer ministre de Grècia?', 'Kyriakos Mitsotakis', array['Alexis Tsipras', 'Iannis Varufakis', 'Andonis Samaràs']::text[], date '2027-04-30'),
  (37, 'Qui és el president de Finlàndia?', 'Alexander Stubb', array['Sauli Niinistö', 'Petteri Orpo', 'Sanna Marin']::text[], date '2027-12-31'),
  (38, 'Qui és el secretari general de l''OTAN?', 'Mark Rutte', array['Jens Stoltenberg', 'Ben Wallace', 'Kaja Kallas']::text[], date '2027-12-31'),
  (39, 'Qui presideix el Consell Europeu?', 'António Costa', array['Charles Michel', 'Ursula von der Leyen', 'Roberta Metsola']::text[], date '2027-05-15'),
  (40, 'Qui és el gran duc de Luxemburg?', 'Guillem V', array['Enric', 'Joan', 'Lluís']::text[], date '2027-12-31'),
  (101, 'Com es deia el papa Lleó XIV abans de ser papa?', 'Robert Prevost', array['Pietro Parolin', 'Matteo Zuppi', 'Luis Antonio Tagle']::text[], null::date),
  (102, 'Qui va ser secretari general de l''ONU fins al desembre del 2026?', 'António Guterres', array['Ban Ki-moon', 'Kofi Annan', 'Rafael Grossi']::text[], null::date),
  (103, 'Quin país va adoptar l''euro l''1 de gener del 2026?', 'Bulgària', array['Romania', 'Croàcia', 'Polònia']::text[], null::date),
  (104, 'Qui va guanyar el Nobel de la Pau del 2026?', 'Navi Pillay', array['María Corina Machado', 'Greta Thunberg', 'Volodímir Zelenski']::text[], null::date),
  (105, 'Qui va guanyar el Nobel de Literatura del 2026?', 'Anne Carson', array['Margaret Atwood', 'László Krasznahorkai', 'Haruki Murakami']::text[], null::date),
  (106, 'Quin partit va ser primera força a Catalunya a les generals del 29 de novembre del 2026?', 'PSC', array['ERC', 'Junts', 'PP']::text[], null::date),
  (107, 'En quin parc va parlar Carles Puigdemont el dia que va tornar a Catalunya, el desembre del 2026?', 'Parc de la Ciutadella', array['Parc del Fòrum', 'Parc de Montjuïc', 'Parc de Joan Miró']::text[], null::date),
  (108, 'Quants anys va passar Carles Puigdemont a l''exili?', '9', array['7', '8', '11']::text[], null::date),
  (109, 'Quant fa d''alçada la torre de Jesús de la Sagrada Família?', '172,5 m', array['162,5 m', '182,5 m', '152,5 m']::text[], null::date),
  (110, 'Quin país va guanyar Eurovisió 2026?', 'Bulgària', array['Finlàndia', 'Israel', 'Suècia']::text[], null::date),
  (111, 'Quina missió va fer volar astronautes al voltant de la Lluna l''abril del 2026?', 'Artemis II', array['Artemis I', 'Gateway I', 'Apollo 18']::text[], null::date),
  (112, 'Qui va ser la primera persona del món amb una fortuna d''un bilió de dòlars?', 'Elon Musk', array['Jeff Bezos', 'Larry Ellison', 'Jensen Huang']::text[], null::date),
  (113, 'Quina empresa d''Elon Musk va sortir a borsa el juny del 2026?', 'SpaceX', array['Neuralink', 'The Boring Company', 'xAI']::text[], null::date),
  (114, 'Quin pas marítim va bloquejar l''Iran el 2026?', 'Estret d''Ormuz', array['Canal de Suez', 'Bab al-Mandeb', 'Estret del Bòsfor']::text[], null::date),
  (115, 'Quin país va deixar l''OPEP el maig del 2026?', 'Emirats Àrabs Units', array['Kuwait', 'Aràbia Saudita', 'Iraq']::text[], null::date),
  (116, 'Què va passar a les eleccions de mig mandat dels Estats Units del 2026?', 'Els demòcrates van guanyar les dues cambres', array['Els republicans van guanyar les dues cambres', 'Els demòcrates només van guanyar el Senat', 'Els republicans només van guanyar el Senat']::text[], null::date),
  (117, 'Quin mes del 2026 va sortir a la venda «GTA VI»?', 'Novembre', array['Maig', 'Setembre', 'Desembre']::text[], null::date),
  (118, 'Quina ciutat va acollir els Jocs d''hivern del 2026 amb Cortina d''Ampezzo?', 'Milà', array['Torí', 'Innsbruck', 'Bolzano']::text[], null::date),
  (119, 'Quin dia va ser l''eclipsi total de Sol del 2026?', '12 d''agost', array['2 d''agost', '21 d''agost', '12 de juliol']::text[], null::date),
  (120, 'A quina línia de Rodalies va ser l''accident de Gelida del gener del 2026?', 'R4', array['R1', 'R2', 'R3']::text[], null::date),
  (121, 'Quin problema va centrar la vaga general de l''11 de novembre del 2026 a Catalunya?', 'L''habitatge', array['Les pensions', 'La sanitat', 'L''educació']::text[], null::date),
  (122, 'Quina va ser la paraula de l''any 2026 del diccionari d''Oxford?', 'Slopaganda', array['Rage bait', 'Brain rot', 'Maxxing']::text[], null::date),
  (123, 'Quina malaltia dels animals va fer tancar Collserola el març del 2026?', 'Pesta porcina africana', array['Grip aviària', 'Llengua blava', 'Dermatosi nodular']::text[], null::date),
  (124, 'Contra qui va guanyar Lula les eleccions brasileres del 2026?', 'Flávio Bolsonaro', array['Jair Bolsonaro', 'Tarcísio de Freitas', 'Fernando Haddad']::text[], null::date),
  (125, 'Quants anys seguits havia governat Viktor Orbán quan va perdre, l''abril del 2026?', '16', array['8', '12', '20']::text[], null::date),
  (126, 'Quina proposta van rebutjar els islandesos en referèndum l''agost del 2026?', 'Reprendre les negociacions amb la UE', array['Sortir de l''OTAN', 'Abolir la caça de balenes', 'Adoptar la corona danesa']::text[], null::date),
  (127, 'Quin expresident de la Generalitat va morir el desembre del 2026?', 'Pasqual Maragall', array['Jordi Pujol', 'José Montilla', 'Artur Mas']::text[], null::date),
  (128, 'Amb quin país va signar la UE un acord de lliure comerç el desembre del 2026?', 'Índia', array['Indonèsia', 'Austràlia', 'Tailàndia']::text[], null::date),
  (129, 'Quin telescopi espacial va llançar la NASA l''agost del 2026?', 'Nancy Grace Roman', array['James Webb', 'Euclid', 'Vera C. Rubin']::text[], null::date),
  (130, 'Quina sonda va arribar el 2026 a un dia llum de la Terra?', 'Voyager 1', array['Voyager 2', 'New Horizons', 'Pioneer 10']::text[], null::date),
  (131, 'Quin altre microestat va signar l''acord d''associació amb la UE alhora que Andorra?', 'San Marino', array['Mònaco', 'Liechtenstein', 'El Vaticà']::text[], null::date),
  (132, 'Quin país va acollir la COP31, el 2026?', 'Turquia', array['Austràlia', 'Brasil', 'Egipte']::text[], null::date),
  (133, 'Quin càrrec ocupa una dona per primer cop des del gener del 2026?', 'Arquebisbe de Canterbury', array['Secretària general de l''ONU', 'Presidenta del BCE', 'Presidenta d''Islàndia']::text[], null::date),
  (134, 'Quants diputats calen per tenir majoria absoluta al Congrés espanyol?', '176', array['175', '180', '186']::text[], null::date),
  (135, 'Qui va dimitir com a primer ministre britànic el juny del 2026?', 'Keir Starmer', array['Rishi Sunak', 'Boris Johnson', 'Liz Truss']::text[], null::date),
  (136, 'Quina eina va anunciar OpenAI que tancava el març del 2026?', 'Sora', array['Codex', 'Whisper', 'ChatGPT']::text[], null::date),
  (137, 'Quants anys feia de la mort de Gaudí el 2026?', '100', array['75', '125', '150']::text[], null::date),
  (138, 'Quin dictador derrocat va ser condemnat a mort en absència l''agost del 2026?', 'Baixar al-Assad', array['Omar al-Baixir', 'Ben Ali', 'Iahya Jammeh']::text[], null::date)
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, fins = excluded.fins;
insert into tv_places(iso, country, capital, de, country_acc, capital_acc) values
  ('ES', 'Espanya', 'Madrid', 'd''Espanya', array['espanya']::text[], array['madrid']::text[]),
  ('FR', 'França', 'París', 'de França', array['franca']::text[], array['paris']::text[]),
  ('PT', 'Portugal', 'Lisboa', 'de Portugal', array['portugal']::text[], array['lisboa']::text[]),
  ('IT', 'Itàlia', 'Roma', 'd''Itàlia', array['italia']::text[], array['roma']::text[]),
  ('DE', 'Alemanya', 'Berlín', 'd''Alemanya', array['alemanya']::text[], array['berlin']::text[]),
  ('GB', 'Regne Unit', 'Londres', 'del Regne Unit', array['regne unit', 'anglaterra', 'gran bretanya']::text[], array['londres']::text[]),
  ('IE', 'Irlanda', 'Dublín', 'd''Irlanda', array['irlanda']::text[], array['dublin']::text[]),
  ('NL', 'Països Baixos', 'Amsterdam', 'dels Països Baixos', array['paisos baixos', 'holanda']::text[], array['amsterdam']::text[]),
  ('BE', 'Bèlgica', 'Brussel·les', 'de Bèlgica', array['belgica']::text[], array['brussel les', 'brusseles', 'bruselas']::text[]),
  ('LU', 'Luxemburg', 'Luxemburg', 'de Luxemburg', array['luxemburg']::text[], array['luxemburg']::text[]),
  ('CH', 'Suïssa', 'Berna', 'de Suïssa', array['suissa']::text[], array['berna']::text[]),
  ('AT', 'Àustria', 'Viena', 'd''Àustria', array['austria']::text[], array['viena']::text[]),
  ('AD', 'Andorra', 'Andorra la Vella', 'd''Andorra', array['andorra']::text[], array['andorra la vella']::text[]),
  ('MC', 'Mònaco', 'Mònaco', 'de Mònaco', array['monaco', 'indonesia']::text[], array['monaco']::text[]),
  ('MT', 'Malta', 'la Valletta', 'de Malta', array['malta']::text[], array['valletta']::text[]),
  ('DK', 'Dinamarca', 'Copenhaguen', 'de Dinamarca', array['dinamarca']::text[], array['copenhaguen', 'copenhague', 'copenhagen']::text[]),
  ('NO', 'Noruega', 'Oslo', 'de Noruega', array['noruega']::text[], array['oslo']::text[]),
  ('SE', 'Suècia', 'Estocolm', 'de Suècia', array['suecia']::text[], array['estocolm', 'estocolmo']::text[]),
  ('FI', 'Finlàndia', 'Hèlsinki', 'de Finlàndia', array['finlandia']::text[], array['helsinki']::text[]),
  ('IS', 'Islàndia', 'Reykjavík', 'd''Islàndia', array['islandia']::text[], array['reykjavik']::text[]),
  ('EE', 'Estònia', 'Tallinn', 'd''Estònia', array['estonia']::text[], array['tallinn', 'talin']::text[]),
  ('LV', 'Letònia', 'Riga', 'de Letònia', array['letonia']::text[], array['riga']::text[]),
  ('LT', 'Lituània', 'Vílnius', 'de Lituània', array['lituania']::text[], array['vilnius']::text[]),
  ('PL', 'Polònia', 'Varsòvia', 'de Polònia', array['polonia']::text[], array['varsovia']::text[]),
  ('CZ', 'Txèquia', 'Praga', 'de Txèquia', array['txequia', 'republica txeca']::text[], array['praga']::text[]),
  ('SK', 'Eslovàquia', 'Bratislava', 'd''Eslovàquia', array['eslovaquia']::text[], array['bratislava']::text[]),
  ('HU', 'Hongria', 'Budapest', 'd''Hongria', array['hongria']::text[], array['budapest']::text[]),
  ('SI', 'Eslovènia', 'Ljubljana', 'd''Eslovènia', array['eslovenia']::text[], array['ljubljana']::text[]),
  ('HR', 'Croàcia', 'Zagreb', 'de Croàcia', array['croacia']::text[], array['zagreb']::text[]),
  ('BA', 'Bòsnia i Hercegovina', 'Sarajevo', 'de Bòsnia i Hercegovina', array['bosnia i hercegovina', 'bosnia']::text[], array['sarajevo']::text[]),
  ('RS', 'Sèrbia', 'Belgrad', 'de Sèrbia', array['serbia']::text[], array['belgrad', 'belgrado']::text[]),
  ('ME', 'Montenegro', 'Podgorica', 'de Montenegro', array['montenegro']::text[], array['podgorica']::text[]),
  ('AL', 'Albània', 'Tirana', 'd''Albània', array['albania']::text[], array['tirana']::text[]),
  ('MK', 'Macedònia del Nord', 'Skopje', 'de Macedònia del Nord', array['macedonia del nord', 'macedonia']::text[], array['skopje']::text[]),
  ('GR', 'Grècia', 'Atenes', 'de Grècia', array['grecia']::text[], array['atenes']::text[]),
  ('BG', 'Bulgària', 'Sofia', 'de Bulgària', array['bulgaria']::text[], array['sofia']::text[]),
  ('RO', 'Romania', 'Bucarest', 'de Romania', array['romania']::text[], array['bucarest']::text[]),
  ('MD', 'Moldàvia', 'Chişinău', 'de Moldàvia', array['moldavia']::text[], array['chisinau']::text[]),
  ('UA', 'Ucraïna', 'Kíiv', 'd''Ucraïna', array['ucraina']::text[], array['kiiv', 'kiev', 'kyiv']::text[]),
  ('BY', 'Bielorússia', 'Minsk', 'de Bielorússia', array['bielorussia']::text[], array['minsk']::text[]),
  ('RU', 'Rússia', 'Moscou', 'de Rússia', array['russia']::text[], array['moscou', 'moscu']::text[]),
  ('TR', 'Turquia', 'Ankara', 'de Turquia', array['turquia']::text[], array['ankara']::text[]),
  ('CY', 'Xipre', 'Nicòsia', 'de Xipre', array['xipre']::text[], array['nicosia']::text[]),
  ('GE', 'Geòrgia', 'Tbilisi', 'de Geòrgia', array['georgia']::text[], array['tbilisi']::text[]),
  ('AM', 'Armènia', 'Erevan', 'd''Armènia', array['armenia']::text[], array['erevan', 'yerevan']::text[]),
  ('AZ', 'Azerbaidjan', 'Bakú', 'de l''Azerbaidjan', array['azerbaidjan']::text[], array['baku']::text[]),
  ('KZ', 'Kazakhstan', 'Astanà', 'del Kazakhstan', array['kazakhstan']::text[], array['astana']::text[]),
  ('UZ', 'Uzbekistan', 'Taixkent', 'de l''Uzbekistan', array['uzbekistan']::text[], array['taixkent', 'tashkent']::text[]),
  ('LB', 'Líban', 'Beirut', 'del Líban', array['liban']::text[], array['beirut']::text[]),
  ('SY', 'Síria', 'Damasc', 'de Síria', array['siria']::text[], array['damasc', 'damasco']::text[]),
  ('JO', 'Jordània', 'Amman', 'de Jordània', array['jordania']::text[], array['amman']::text[]),
  ('IQ', 'Iraq', 'Bagdad', 'de l''Iraq', array['iraq']::text[], array['bagdad']::text[]),
  ('IR', 'Iran', 'Teheran', 'de l''Iran', array['iran']::text[], array['teheran']::text[]),
  ('SA', 'Aràbia Saudita', 'Riad', 'de l''Aràbia Saudita', array['arabia saudita']::text[], array['riad', 'riyadh']::text[]),
  ('AE', 'Emirats Àrabs Units', 'Abu Dhabi', 'dels Emirats Àrabs Units', array['emirats arabs units']::text[], array['abu dhabi']::text[]),
  ('QA', 'Qatar', 'Doha', 'de Qatar', array['qatar']::text[], array['doha']::text[]),
  ('KW', 'Kuwait', 'Kuwait', 'de Kuwait', array['kuwait']::text[], array['kuwait', 'ciutat de kuwait']::text[]),
  ('OM', 'Oman', 'Masqat', 'd''Oman', array['oman']::text[], array['masqat', 'mascat', 'muscat']::text[]),
  ('YE', 'Iemen', 'Sanà', 'del Iemen', array['iemen']::text[], array['sana']::text[]),
  ('AF', 'Afganistan', 'Kabul', 'de l''Afganistan', array['afganistan']::text[], array['kabul']::text[]),
  ('PK', 'Pakistan', 'Islamabad', 'del Pakistan', array['pakistan']::text[], array['islamabad']::text[]),
  ('IN', 'Índia', 'Nova Delhi', 'de l''Índia', array['india']::text[], array['nova delhi', 'delhi']::text[]),
  ('NP', 'Nepal', 'Katmandú', 'del Nepal', array['nepal']::text[], array['katmandu']::text[]),
  ('BD', 'Bangladesh', 'Dacca', 'de Bangladesh', array['bangladesh']::text[], array['dacca', 'dhaka']::text[]),
  ('CN', 'Xina', 'Pequín', 'de la Xina', array['xina']::text[], array['pequin', 'beijing']::text[]),
  ('MN', 'Mongòlia', 'Ulan Bator', 'de Mongòlia', array['mongolia']::text[], array['ulan bator', 'ulaanbaatar']::text[]),
  ('KP', 'Corea del Nord', 'Pyongyang', 'de Corea del Nord', array['corea del nord']::text[], array['pyongyang']::text[]),
  ('KR', 'Corea del Sud', 'Seül', 'de Corea del Sud', array['corea del sud']::text[], array['seul']::text[]),
  ('JP', 'Japó', 'Tòquio', 'del Japó', array['japo']::text[], array['toquio', 'tokio']::text[]),
  ('VN', 'Vietnam', 'Hanoi', 'del Vietnam', array['vietnam']::text[], array['hanoi']::text[]),
  ('TH', 'Tailàndia', 'Bangkok', 'de Tailàndia', array['tailandia']::text[], array['bangkok']::text[]),
  ('KH', 'Cambodja', 'Phnom Penh', 'de Cambodja', array['cambodja']::text[], array['phnom penh']::text[]),
  ('LA', 'Laos', 'Vientiane', 'de Laos', array['laos']::text[], array['vientiane']::text[]),
  ('MY', 'Malàisia', 'Kuala Lumpur', 'de Malàisia', array['malaisia']::text[], array['kuala lumpur']::text[]),
  ('SG', 'Singapur', 'Singapur', 'de Singapur', array['singapur']::text[], array['singapur']::text[]),
  ('ID', 'Indonèsia', 'Jakarta', 'd''Indonèsia', array['indonesia', 'monaco']::text[], array['jakarta']::text[]),
  ('PH', 'Filipines', 'Manila', 'de les Filipines', array['filipines']::text[], array['manila']::text[]),
  ('AU', 'Austràlia', 'Canberra', 'd''Austràlia', array['australia']::text[], array['canberra']::text[]),
  ('NZ', 'Nova Zelanda', 'Wellington', 'de Nova Zelanda', array['nova zelanda']::text[], array['wellington']::text[]),
  ('CA', 'Canadà', 'Ottawa', 'del Canadà', array['canada']::text[], array['ottawa']::text[]),
  ('US', 'Estats Units', 'Washington', 'dels Estats Units', array['estats units', 'eua', 'usa']::text[], array['washington', 'washington dc']::text[]),
  ('MX', 'Mèxic', 'Ciutat de Mèxic', 'de Mèxic', array['mexic']::text[], array['ciutat de mexic', 'mexic df']::text[]),
  ('GT', 'Guatemala', 'Ciutat de Guatemala', 'de Guatemala', array['guatemala']::text[], array['ciutat de guatemala', 'guatemala']::text[]),
  ('HN', 'Hondures', 'Tegucigalpa', 'd''Hondures', array['hondures']::text[], array['tegucigalpa']::text[]),
  ('SV', 'El Salvador', 'San Salvador', 'd''El Salvador', array['salvador']::text[], array['san salvador']::text[]),
  ('NI', 'Nicaragua', 'Managua', 'de Nicaragua', array['nicaragua']::text[], array['managua']::text[]),
  ('CR', 'Costa Rica', 'San José', 'de Costa Rica', array['costa rica']::text[], array['san jose']::text[]),
  ('PA', 'Panamà', 'Ciutat de Panamà', 'de Panamà', array['panama']::text[], array['ciutat de panama', 'panama']::text[]),
  ('CU', 'Cuba', 'l''Havana', 'de Cuba', array['cuba']::text[], array['havana', 'habana']::text[]),
  ('DO', 'República Dominicana', 'Santo Domingo', 'de la República Dominicana', array['republica dominicana']::text[], array['santo domingo']::text[]),
  ('JM', 'Jamaica', 'Kingston', 'de Jamaica', array['jamaica']::text[], array['kingston']::text[]),
  ('HT', 'Haití', 'Port-au-Prince', 'd''Haití', array['haiti']::text[], array['port au prince', 'port de prince']::text[]),
  ('CO', 'Colòmbia', 'Bogotà', 'de Colòmbia', array['colombia']::text[], array['bogota']::text[]),
  ('VE', 'Veneçuela', 'Caracas', 'de Veneçuela', array['venecuela']::text[], array['caracas']::text[]),
  ('EC', 'Equador', 'Quito', 'de l''Equador', array['equador']::text[], array['quito']::text[]),
  ('PE', 'Perú', 'Lima', 'del Perú', array['peru']::text[], array['lima']::text[]),
  ('BO', 'Bolívia', 'Sucre', 'de Bolívia', array['bolivia']::text[], array['sucre', 'paz']::text[]),
  ('CL', 'Xile', 'Santiago de Xile', 'de Xile', array['xile']::text[], array['santiago de xile', 'santiago']::text[]),
  ('AR', 'Argentina', 'Buenos Aires', 'de l''Argentina', array['argentina']::text[], array['buenos aires']::text[]),
  ('UY', 'Uruguai', 'Montevideo', 'de l''Uruguai', array['uruguai']::text[], array['montevideo']::text[]),
  ('PY', 'Paraguai', 'Asunción', 'del Paraguai', array['paraguai']::text[], array['asuncion', 'asuncio']::text[]),
  ('BR', 'Brasil', 'Brasília', 'del Brasil', array['brasil']::text[], array['brasilia']::text[]),
  ('MA', 'Marroc', 'Rabat', 'del Marroc', array['marroc']::text[], array['rabat']::text[]),
  ('DZ', 'Algèria', 'Alger', 'd''Algèria', array['algeria']::text[], array['alger', 'argel']::text[]),
  ('TN', 'Tunísia', 'Tunis', 'de Tunísia', array['tunisia']::text[], array['tunis', 'tunez']::text[]),
  ('LY', 'Líbia', 'Trípoli', 'de Líbia', array['libia']::text[], array['tripoli']::text[]),
  ('EG', 'Egipte', 'el Caire', 'd''Egipte', array['egipte']::text[], array['caire']::text[]),
  ('SN', 'Senegal', 'Dakar', 'del Senegal', array['senegal']::text[], array['dakar']::text[]),
  ('ML', 'Mali', 'Bamako', 'de Mali', array['mali']::text[], array['bamako']::text[]),
  ('NG', 'Nigèria', 'Abuja', 'de Nigèria', array['nigeria']::text[], array['abuja']::text[]),
  ('GH', 'Ghana', 'Accra', 'de Ghana', array['ghana']::text[], array['accra']::text[]),
  ('ET', 'Etiòpia', 'Addis Abeba', 'd''Etiòpia', array['etiopia']::text[], array['addis abeba']::text[]),
  ('KE', 'Kenya', 'Nairobi', 'de Kenya', array['kenya']::text[], array['nairobi']::text[]),
  ('TZ', 'Tanzània', 'Dodoma', 'de Tanzània', array['tanzania']::text[], array['dodoma']::text[]),
  ('UG', 'Uganda', 'Kampala', 'd''Uganda', array['uganda']::text[], array['kampala']::text[]),
  ('RW', 'Ruanda', 'Kigali', 'de Ruanda', array['ruanda']::text[], array['kigali']::text[]),
  ('CD', 'República Democràtica del Congo', 'Kinshasa', 'de la República Democràtica del Congo', array['republica democratica del congo', 'congo']::text[], array['kinshasa']::text[]),
  ('AO', 'Angola', 'Luanda', 'd''Angola', array['angola']::text[], array['luanda']::text[]),
  ('ZA', 'Sud-àfrica', 'Pretòria', 'de Sud-àfrica', array['sud africa']::text[], array['pretoria', 'ciutat del cap', 'bloemfontein']::text[]),
  ('MZ', 'Moçambic', 'Maputo', 'de Moçambic', array['mocambic']::text[], array['maputo']::text[]),
  ('ZW', 'Zimbàbue', 'Harare', 'de Zimbàbue', array['zimbabue']::text[], array['harare']::text[]),
  ('MG', 'Madagascar', 'Antananarivo', 'de Madagascar', array['madagascar']::text[], array['antananarivo']::text[]),
  ('SD', 'Sudan', 'Khartum', 'del Sudan', array['sudan']::text[], array['khartum']::text[]),
  ('CM', 'Camerun', 'Yaoundé', 'del Camerun', array['camerun']::text[], array['yaounde', 'iaunde']::text[])
on conflict (iso) do update set country = excluded.country, capital = excluded.capital, de = excluded.de, country_acc = excluded.country_acc, capital_acc = excluded.capital_acc;
insert into tv_flags(id, real, label, easy) values
  ('e2100bcbd5', true, 'Portugal', true),
  ('d0dda01228', true, 'Itàlia', true),
  ('b4e5f0918d', true, 'Alemanya', true),
  ('b09461a5e4', true, 'Regne Unit', true),
  ('33861c5806', true, 'Irlanda', true),
  ('8001caa160', true, 'Països Baixos', true),
  ('7bd3193570', true, 'Bèlgica', true),
  ('ec0836f906', true, 'Luxemburg', false),
  ('07a4bc9521', true, 'Suïssa', true),
  ('56132b108a', true, 'Àustria', true),
  ('ce98d247ae', true, 'Polònia', true),
  ('d79b92bae0', true, 'Txèquia', false),
  ('545bf478ad', true, 'Eslovàquia', false),
  ('771172b738', true, 'Hongria', false),
  ('341622381c', true, 'Romania', false),
  ('c5d1313923', true, 'Bulgària', false),
  ('497df92fdd', true, 'Grècia', true),
  ('e9806b0d6f', true, 'Croàcia', false),
  ('c204fd9eb8', true, 'Eslovènia', false),
  ('d343186e94', true, 'Bòsnia i Hercegovina', false),
  ('9033cbe1af', true, 'Albània', false),
  ('6702fde5aa', true, 'Suècia', true),
  ('fbe50556a2', true, 'Noruega', true),
  ('7527d89e12', true, 'Finlàndia', true),
  ('ead4a56eac', true, 'Dinamarca', true),
  ('7a96d9ce7f', true, 'Islàndia', false),
  ('0a4ac87ccc', true, 'Estònia', false),
  ('5f6654d096', true, 'Letònia', false),
  ('04824e85c1', true, 'Lituània', false),
  ('4b2c679184', true, 'Ucraïna', true),
  ('b013751079', true, 'Rússia', true),
  ('fd1c88732e', true, 'Turquia', true),
  ('4856803e60', true, 'Xipre', false),
  ('a7a17c0027', true, 'Malta', false),
  ('3d03cd68d3', true, 'Geòrgia', false),
  ('0f17bd21c2', true, 'Estats Units', true),
  ('8383a58e4d', true, 'Canadà', true),
  ('b4f171913e', true, 'Brasil', true),
  ('57a9da7f1b', true, 'Argentina', true),
  ('9ce6df636e', true, 'Xile', false),
  ('806fd9e8dd', true, 'Perú', false),
  ('8b233ba88a', true, 'Colòmbia', false),
  ('733d105a8d', true, 'Veneçuela', false),
  ('f9106049cd', true, 'Uruguai', false),
  ('4e0c42ccc7', true, 'Paraguai', false),
  ('9fc37bde1b', true, 'Equador', false),
  ('489e2e3b7e', true, 'Cuba', false),
  ('e16a6b2325', true, 'Costa Rica', false),
  ('cc0a398749', true, 'Panamà', false),
  ('76a23a5cbc', true, 'República Dominicana', false),
  ('9ce6c5e381', true, 'Xina', true),
  ('9fc16f24c6', true, 'Japó', true),
  ('d6d11bcc81', true, 'Corea del Sud', true),
  ('eba8b83736', true, 'Índia', true),
  ('8f8c871c7b', true, 'Pakistan', false),
  ('99e8b1daee', true, 'Indonèsia', false),
  ('8e85e0fbde', true, 'Tailàndia', false),
  ('57c81f5b5a', true, 'Vietnam', false),
  ('5807b219e4', true, 'Filipines', false),
  ('9f511612cf', true, 'Aràbia Saudita', false),
  ('d587684cc6', true, 'Iran', false),
  ('35005d2d9d', true, 'Bangladesh', false),
  ('1a1f89b595', true, 'Egipte', false),
  ('0cf61367c3', true, 'Marroc', false),
  ('49ec5bb21e', true, 'Sud-àfrica', false),
  ('6bcbbc0063', true, 'Nigèria', false),
  ('8db5e7c450', true, 'Kenya', false),
  ('d4b7d9141f', true, 'Etiòpia', false),
  ('59cf3c6460', true, 'Ghana', false),
  ('6cc5a0752f', true, 'Senegal', false),
  ('3d200abc22', true, 'Algèria', false),
  ('afa51e7f72', true, 'Tunísia', false),
  ('8c2c8df211', true, 'Austràlia', true),
  ('8896d32e62', true, 'Nova Zelanda', false),
  ('549edfd7e2', true, 'Bhutan', false),
  ('f98d5fc293', true, 'Kiribati', false),
  ('541482a751', true, 'Seychelles', false),
  ('7c2b3a214d', true, 'Nepal', false),
  ('3f5cb0931c', true, 'Kazakhstan', false),
  ('41cda29131', true, 'Sri Lanka', false),
  ('1f1ae84af5', true, 'Jamaica', false),
  ('111ce4fded', true, 'Fiji', false),
  ('a07345aa67', true, 'Maldives', false),
  ('675fb82f10', true, 'Comores', false),
  ('e059a7731b', true, 'Eswatini', false),
  ('32d8e8dc38', true, 'Lesotho', false),
  ('d9e0db045e', true, 'Mongòlia', false),
  ('e250ac703d', true, 'Trinitat i Tobago', false),
  ('074d386067', false, 'França en horitzontal', false),
  ('9f2ec60764', false, 'Països Baixos en vertical', false),
  ('206ba06736', false, 'Itàlia amb els colors en un altre ordre', false),
  ('de0b96536b', false, 'Alemanya en vertical', false),
  ('b575428350', false, 'Alemanya amb el negre i el vermell intercanviats', false),
  ('f5ac0d2dee', false, 'Bèlgica en horitzontal', false),
  ('0dbf883bd5', false, 'Estònia en vertical', false),
  ('93763c9ad5', false, 'Àustria amb els colors invertits', false),
  ('39e3944983', false, 'Nigèria amb els colors invertits', false),
  ('d8a55ffe6e', false, 'Rússia en vertical', false),
  ('ab94018b2a', false, 'Hongria amb el blanc i el verd intercanviats', false),
  ('1da0fdb6e2', false, 'Ucraïna amb els colors invertits', false),
  ('8437687494', false, 'Ucraïna en vertical', false),
  ('c563c63bfd', false, 'Indonèsia en vertical', false),
  ('182f8bd828', false, 'Perú amb els colors invertits', false),
  ('3dae964e5f', false, 'Colòmbia amb la franja blava com a més gran', false),
  ('73bb073a1b', false, 'Suècia amb els colors invertits', false),
  ('974cefaf8a', false, 'Finlàndia amb els colors invertits', false),
  ('d51a46e8dc', false, 'Dinamarca amb els colors invertits', false),
  ('fcee424d1c', false, 'Japó amb els colors invertits', false),
  ('bda7456bef', false, 'Xile amb el vermell a dalt', false),
  ('292a925e58', false, 'Txèquia amb el vermell a dalt', false),
  ('4b3d51109f', false, 'Argentina amb el blau i el blanc intercanviats', false),
  ('8f79b65287', false, 'Grècia amb el blau i el blanc intercanviats', false),
  ('e57ef54006', false, 'Brasil amb el verd i el groc intercanviats', false),
  ('7afddc6edb', false, 'Canadà en blau', false),
  ('6cf8330ef0', false, 'Turquia amb els colors invertits', false),
  ('914c532308', false, 'Bangladesh amb els colors invertits', false),
  ('586fe3e03e', false, 'Vietnam amb els colors invertits', false)
on conflict (id) do update set real = excluded.real, label = excluded.label, easy = excluded.easy;
-- <<< tv_bank

create or replace function tv_norm(p text) returns text
language sql immutable set search_path = public, extensions as $fn$
  select regexp_replace(btrim(regexp_replace(regexp_replace(regexp_replace(lower(translate(coalesce(p, ''),
    'àáâãäåèéêëìíîïòóôõöùúûüçñşșţțăýÿÀÁÂÃÄÅÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜÇÑŞȘŢȚĂÝ',
    'aaaaaaeeeeiiiiooooouuuucnssttayyAAAAAAEEEEIIIIOOOOOUUUUCNSSTTAY')),
    '[·.''’`´-]', ' ', 'g'), '[^a-z0-9 ]', '', 'g'), '\s+', ' ', 'g')), '^(el|la|les|els|l|the) ', '')
$fn$;

-- Superdiumenges: each one has hand-built special tests, so only the listed Sundays are super (same as SUPER_DAYS in logic.ts).
create or replace function tv_super_for(p_day date) returns text
language sql immutable as $fn$
  select case p_day when date '2026-12-20' then 'banderes+paperera'
                    when date '2026-12-25' then 'milionari+mida' -- SuperNadal
                    when date '2027-01-03' then 'signe+noms' end
$fn$;
create or replace function tv_kind_for(p_day date) returns text
language sql immutable as $fn$
  select case when tv_super_for(p_day) is not null then 'super'
              when (((p_day - date '2026-01-01') % 2) + 2) % 2 = 0 then 'coneixement' else 'sensorial' end
$fn$;
create or replace function tv_rounds(p_kind text) returns int
language sql immutable as $fn$ select case when p_kind = 'coneixement' then 4 else 6 end $fn$;
create or replace function tv_gauss(p_err float8, p_tol float8) returns int
language sql immutable as $fn$
  -- beyond 10 tolerances the score is 0 anyway (and exp() would underflow → error).
  -- Only a perfect answer gets 100: any error is at most 99, rounded down (same as gauss() in logic.ts).
  select case when p_err is null or abs(p_err / p_tol) > 10 then 0 when abs(p_err) < 1e-9 then 100
              else greatest(0, least(99, floor(100 * exp(-0.5 * (p_err / p_tol) ^ 2))))::int end
$fn$;
create or replace function tv_rand(lo int, hi int) returns int
language sql volatile as $fn$ select lo + floor(random() * (hi - lo + 1))::int $fn$;

-- ── «Qui vol ser milionari?»: the 15 questions of a day ──
-- Question «who is first?» from a ranking (best first): the right option is ids[1]; the runner-up is always there and nobody
-- tied with the first can be a wrong option. null if there aren't enough people.
create or replace function tv_milio_who(p_id text, p_q text, p_fact text, p_ids uuid[], p_vals numeric[]) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $fn$
declare v_rest uuid[]; v_o uuid[];
begin
  if coalesce(array_length(p_ids, 1), 0) < 4 then return null; end if;
  select array_agg(p_ids[k] order by k) into v_rest from generate_subscripts(p_ids, 1) k where p_vals[k] is distinct from p_vals[1];
  if coalesce(array_length(v_rest, 1), 0) < 3 then return null; end if;
  v_o := array[p_ids[1], v_rest[1]] || array(select x from unnest(v_rest[2:]) x order by random() limit 2);
  return jsonb_build_object('id', p_id, 'app', true, 'q', p_q, 'fact', p_fact, 'o',
    (select jsonb_agg(jsonb_build_object('t', m.nickname, 'm', m.id) order by u.k) from unnest(v_o) with ordinality u(id, k) join members m on m.id = u.id));
end $fn$;
revoke execute on function tv_milio_who(text, text, text, uuid[], numeric[]) from public, anon, authenticated;

-- Everything is computed from closed days, once, when the day is created: the same 15 questions for everybody.
create or replace function tv_milio_build(p_day date) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $fn$
declare
  v_ids uuid[]; v_vals numeric[]; v_app jsonb[] := array[]::jsonb[]; v_raw jsonb[] := array[]::jsonb[]; v_q jsonb; r record; v_s text; v_seen text[] := array[]::text[];
  v_out jsonb := '[]'; v_opts jsonb; v_a int; v_ok int; v_sr int[]; v_res int[]; v_k int; v_is_app boolean;
begin
  -- 1 bici
  v_q := null;
  select (t.rule->>'early')::int early, t.rule->>'cutoff' cutoff into r from att_event_types t where t.rule->>'kind' = 'meet_time' order by t.active desc limit 1;
  if found and r.early is not null and r.early <> -1 and r.early <> 1 and r.early <> 3 then
    v_a := r.early;
    v_q := jsonb_build_object('id', 'bici', 'app', true, 'fact', 'Llevar-se d''hora té càstig.',
      'q', 'Quants punts de rànquing val una sortida en bici si quedeu abans de les ' || split_part(r.cutoff, ':', 1)::int || '?',
      'o', (select jsonb_agg(jsonb_build_object('t', replace(x::text, '-', '−')) order by o) from unnest(array[v_a, v_a + 2, v_a - 2, 1]) with ordinality u(x, o)));
  end if;
  v_app := v_app || coalesce(v_q, 'null'::jsonb);
  -- 2 enquestes proposades
  select array_agg(x.id order by x.n desc, x.id), array_agg(x.n order by x.n desc, x.id) into v_ids, v_vals from (
    select m.id, (select count(*) from eq_days d where d.author_id = m.id and d.day < p_day)::numeric n from members m where m.active) x;
  v_app := v_app || coalesce(case when v_vals[1] > 0 then tv_milio_who('enq', 'Qui ha proposat més enquestes del dia?', 'N''ha proposat ' || v_vals[1]::int || '.', v_ids, v_vals) end, 'null'::jsonb);
  -- 3 tier del dia: a day with just one S (average ≥ 4,5); if there is none, any day with a clear first
  v_q := null;
  for r in
    with av as (select v.day, v.target_id, avg(case v.tier when 'S' then 5 when 'A' then 4 when 'B' then 3 when 'C' then 2 when 'D' then 1 else 0 end) mean
                from td_votes v join members m on m.id = v.target_id and m.active where v.day < p_day group by v.day, v.target_id),
         g as (select day, array_agg(target_id order by mean desc, target_id) ids, array_agg(mean order by mean desc, target_id) vals from av group by day having count(*) >= 4)
    select g.*, d.category, (g.vals[1] >= 4.5 and g.vals[2] < 4.5) s from g join td_days d on d.day = g.day where g.vals[1] > g.vals[2]
    order by (g.vals[1] >= 4.5 and g.vals[2] < 4.5) desc, random()
  loop
    v_q := tv_milio_who('tier', case when r.s then 'Qui va quedar S a la tier «' else 'Qui va quedar més amunt a la tier «' end || r.category || '»?', 'Ho vau votar vosaltres.', r.ids, r.vals);
    exit when v_q is not null;
  end loop;
  v_app := v_app || coalesce(v_q, 'null'::jsonb);
  -- 4 el menys votat a l'enquesta del primer formatget (no question if two options tie for last)
  v_q := null;
  select d.question, array_agg(o.t order by o.n, o.k) t, array_agg(o.n order by o.n, o.k) n into r from eq_days d
    cross join lateral (select u.t, u.k, (select count(*) from eq_votes v where v.day = d.day and v.option = u.k - 1) n from unnest(d.options) with ordinality u(t, k)) o
    where d.day < p_day and d.question ~* '(primer formatge|estrenar.*(seny|rauxa))' group by d.day, d.question order by d.day desc limit 1;
  if found and r.n[1] < r.n[2] then
    v_q := jsonb_build_object('id', 'primer', 'app', true, 'q', 'Qui va ser el menys votat a l''enquesta «' || r.question || '»?',
      'fact', case r.n[1] when 0 then 'No el va votar ningú.' when 1 then 'Només 1 vot.' else 'Només ' || r.n[1] || ' vots.' end,
      'o', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('t', u.t, 'm', (select m.id from members m where lower(m.nickname) = lower(btrim(u.t))))) order by u.k)
            from unnest(r.t) with ordinality u(t, k)));
  end if;
  v_app := v_app || coalesce(v_q, 'null'::jsonb);
  -- 5, 6 pitjor mitjana a Contar polles i a Tempo · 7 rècord d'Esquiva (people with 3+ rounds, if there are at least 4)
  foreach v_s in array array['ovelles', 'tempo', 'esquiva'] loop
    with g as (
      select p.member_id, count(*) n, case when v_s = 'esquiva' then max(least(60000, (p.answer #>> '{}')::numeric)) / 1000 else avg(coalesce(p.score, 0)) end v
      from tv_plays p join tv_days d on d.day = p.day and d.kind = 'sensorial' join tv_items i on i.day = p.day and i.idx = p.idx
        join members m on m.id = p.member_id and m.active
      where p.day < p_day and p.answered_at is not null and i.data->>'game' = v_s group by p.member_id),
    f as (select * from g where v is not null and (n >= 3 or (select count(*) from g where n >= 3) < 4))
    select array_agg(member_id order by case when v_s = 'esquiva' then -v else v end, member_id), array_agg(v order by case when v_s = 'esquiva' then -v else v end, member_id) into v_ids, v_vals from f;
    v_app := v_app || coalesce(tv_milio_who(v_s,
      case v_s when 'ovelles' then 'Qui té la pitjor mitjana a Contar polles?' when 'tempo' then 'Qui té la pitjor mitjana al Tempo?' else 'Qui té el rècord de temps a l''Esquiva?' end,
      case v_s when 'esquiva' then 'Va aguantar ' || replace(round(v_vals[1], 1)::text, '.', ',') || ' segons.'
        else replace(round(v_vals[1], 1)::text, '.', ',') || ' sobre 100 de mitjana.' || case v_s when 'tempo' then ' Al ball, millor que s''assegui.' else ' Li ballen.' end end,
      v_ids, v_vals), 'null'::jsonb);
  end loop;
  -- 8 fill de puta
  select array_agg(x.id order by x.v desc, x.id), array_agg(x.v order by x.v desc, x.id) into v_ids, v_vals from (
    select m.id, avg(f.fdp) * 10 v from fs_votes f join members m on m.id = f.target_id and m.active where f.day < p_day group by m.id) x;
  v_app := v_app || coalesce(tv_milio_who('fdp', 'Qui és el més fill de puta, segons els vots de tothom?', 'Un ' || round(v_vals[1])::int || ' % fill de puta. Enhorabona.', v_ids, v_vals), 'null'::jsonb);

  -- order: easy, app, easy, app, app, mid, app, app, mid, app, then 11–15. The app ones: bike, least voted, tier, two of the three about
  -- Rauxa games (at random) and fdp. An app question without data is replaced by a reserve (surveys, the third game), then by a spare.
  v_sr := array(select x from unnest(array[5, 6, 7]) x order by v_app[x] = 'null'::jsonb, random());
  v_res := array[2, v_sr[3]];
  foreach v_s in array array['easy', 'a1', 'easy', 'a4', 'a3', 'mid', 's1', 's2', 'mid', 'a8', '11', '12', '13', '14', '15'] loop
    v_is_app := left(v_s, 1) in ('a', 's'); v_q := null;
    if v_is_app then
      v_k := right(v_s, 1)::int;
      v_q := nullif(v_app[case when left(v_s, 1) = 's' then v_sr[v_k] else v_k end], 'null'::jsonb);
      while v_q is null and cardinality(v_res) > 0 loop v_q := nullif(v_app[v_res[1]], 'null'::jsonb); v_res := v_res[2:]; end loop;
    end if;
    if v_q is null then
      select b.id, b.q, b.o, b.fact into r from tv_milio_bank b
        where b.slot in ('spare', case when v_is_app then 'spare' else v_s end) and (b.used_on is null or b.used_on = p_day) and not b.id = any(v_seen)
        order by b.slot = 'spare', random() limit 1;
      if not found then
        select 'g' || g.id id, g.q, array[g.a] || g.w o, '' fact into r from tv_general g where not ('g' || g.id) = any(v_seen) and array_length(g.w, 1) = 3 order by random() limit 1;
      end if;
      update tv_milio_bank set used_on = p_day where id = r.id;
      v_q := jsonb_build_object('id', r.id, 'app', false, 'q', r.q, 'fact', r.fact, 'o', (select jsonb_agg(jsonb_build_object('t', t) order by k) from unnest(r.o) with ordinality u(t, k)));
    end if;
    v_seen := v_seen || (v_q->>'id');
    v_raw := v_raw || v_q;
  end loop;
  foreach v_q in array v_raw loop
    select jsonb_agg(x.e order by x.z), min(x.pos) filter (where x.k = 1) into v_opts, v_ok
      from (select e, k, z, row_number() over (order by z) - 1 pos from (select e, k, random() z from jsonb_array_elements(v_q->'o') with ordinality t(e, k)) y) x;
    v_out := v_out || jsonb_build_array((v_q - 'o') || jsonb_build_object('opts', v_opts, 'ok', v_ok));
  end loop;
  return v_out;
end $fn$;
revoke execute on function tv_milio_build(date) from public, anon, authenticated;

-- Internal: create the day's items (not callable from the app).
create or replace function tv_ensure_day(p_day date) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare
  v_kind text := tv_kind_for(p_day); v_game text;
  b record; p tv_places; v_opts text[]; v_t int; a int; c int; k int; v_q text; v_ans int; v_frac float8; v_label text; v_from text;
  v_flight float8; v_x0 int; v_land int; v_y0 int; v_vy int; v_g float8; v_params jsonb; i int; cat text; v_th text[]; v_cnt int[]; v_bag text[]; v_sums jsonb;
begin
  if exists(select 1 from tv_days where day = p_day) then return; end if;
  perform pg_advisory_xact_lock(hashtext('tv_ensure_day'));
  if exists(select 1 from tv_days where day = p_day) then return; end if;
  insert into tv_days(day, kind) values (p_day, v_kind);

  if tv_super_for(p_day) = 'milionari+mida' then
    -- 0 «Qui vol ser milionari?» (15 questions, played through tv_milio) · 1–12 «La mida importa» (same list and order as MIDA_QS in mida.ts)
    insert into tv_items(day, idx, data, secret) values (p_day, 0, jsonb_build_object('game', 'milio', 'params', '{}'::jsonb), jsonb_build_object('qs', tv_milio_build(p_day)));
    insert into tv_items(day, idx, data)
      select p_day, x.k, jsonb_build_object('game', 'mida', 'params', jsonb_build_object('id', x.id, 'cm', x.cm, 'tol', x.tol)) from (values
        -- >>> mida
        (1, 'pere3', 181::float8, 0.2::float8),
        (2, 'karbon', 2::float8, 0.2::float8),
        (3, 'fletxa', 5::float8, 0.2::float8),
        (4, 'aniol', 35::float8, 0.2::float8),
        (5, 'djnovita', 174::float8, 0.2::float8),
        (6, 'monki', 193::float8, 0.2::float8),
        (7, 'hanamichi', 290::float8, 0.2::float8),
        (8, 'escarpa', 193::float8, 0.2::float8),
        (9, 'markina', 196::float8, 0.2::float8),
        (10, 'granate', 1102.5::float8, 0.2::float8),
        (11, 'roc', 290::float8, 0.2::float8),
        (12, 'willy', 15000::float8, 0.35::float8)
        -- <<< mida
      ) x(k, id, cm, tol);
  elsif tv_super_for(p_day) = 'signe+noms' then
    -- 0 «El signe perdut»: 20 operations a ▢ b = r (same ranges as genSums in signe.ts): 4 of each sign + 4 at random, never 3 in a row,
    -- each with just one sign that fits, none repeated. The sign isn't sent. limit_s = time of a lost game (600 s), for the table.
    loop
      v_bag := array(select o from (select o from unnest(array['+', '-', 'x', '/']) o, generate_series(1, 4)
        union all select (array['+', '-', 'x', '/'])[tv_rand(1, 4)] from generate_series(1, 4)) y order by random());
      exit when not exists(select 1 from generate_series(3, 20) j where v_bag[j] = v_bag[j - 1] and v_bag[j] = v_bag[j - 2]);
    end loop;
    v_sums := '[]'::jsonb;
    for i in 1..20 loop
      loop
        if v_bag[i] = '+' then a := case when random() < 0.3 then tv_rand(10, 19) else tv_rand(1, 9) end; c := tv_rand(1, 9); k := a + c;
        elsif v_bag[i] = '-' then a := case when random() < 0.5 then tv_rand(10, 19) else tv_rand(2, 9) end; c := tv_rand(1, least(9, a)); k := a - c;
        elsif v_bag[i] = 'x' then a := tv_rand(2, 9); c := tv_rand(2, 9); k := a * c;
        else c := tv_rand(2, 9); k := tv_rand(1, 9); a := c * k; end if;
        exit when (a + c = k)::int + (a - c = k)::int + (a * c = k)::int + (a = k * c)::int = 1
          and not v_sums @> jsonb_build_array(jsonb_build_object('a', a, 'b', c, 'r', k));
      end loop;
      v_sums := v_sums || jsonb_build_object('a', a, 'b', c, 'r', k);
    end loop;
    insert into tv_items(day, idx, data) values (p_day, 0, jsonb_build_object('game', 'signe', 'limit_s', 600, 'params', jsonb_build_object('sums', v_sums)));
    -- 1–3 «Els noms al ritme»: the three levels; the app builds each round from its seed (NOMS_SEEDS in logic.ts)
    for i in 0..2 loop
      insert into tv_items(day, idx, data) values (p_day, i + 1, jsonb_build_object('game', 'noms', 'params', jsonb_build_object('level', i, 'seed', 270103 + i)));
    end loop;
  elsif v_kind = 'super' then
    -- 0–9 «Banderes»: 4–6 fakes + real ones, least recently used, shuffled; 10 «La paperera» (client-side game).
    -- (The two warm-up flags are not in tv_flags.)
    v_frac := random(); k := case when v_frac < 0.5 then 5 when v_frac < 0.75 then 4 else 6 end; i := 0; -- almost half and half
    for b in
      select * from (
        (select f.id, f.real, f.label from tv_flags f left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = 'flag:' || f.id
          where not f.real order by u.last nulls first, random() limit k)
        union all
        (select f.id, f.real, f.label from tv_flags f left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = 'flag:' || f.id
          where f.real and not f.easy order by u.last nulls first, random() limit 10 - k)
      ) x order by random()
    loop
      insert into tv_items(day, idx, data, secret, bank_ref) values (p_day, i,
        jsonb_build_object('cat', 'banderes', 'input', 'choice', 'q', 'Aquesta bandera existeix?', 'options', jsonb_build_array('Existeix', 'És inventada'),
          'img', b.id, 'limit_s', 8),
        jsonb_build_object('answer', case when b.real then 0 else 1 end, 'label', b.label), 'flag:' || b.id);
      i := i + 1;
    end loop;
    insert into tv_items(day, idx, data) values (p_day, 10, jsonb_build_object('game', 'paperera', 'params', jsonb_build_object('seed', tv_rand(1, 2147483646))));
  elsif v_kind = 'coneixement' then
    -- 0 lèxic, 3 cultura general (+ from 2026-12-17: 4 esports, 5 música i cinema): multiple choice, least recently used question
    foreach cat in array case when p_day >= date '2026-12-17' then array['lexic', 'general', 'esports', 'cultura'] else array['lexic', 'general'] end
      -- 1 ciències (from 2026-12-31, SCI_FROM in logic.ts; before that, maths): one day in four it is a sum, see below
      || case when p_day >= date '2026-12-31' and random() >= 0.25 then array['ciencia'] else array[]::text[] end
      -- 2 actualitat (from 2027-01-04, ACT_FROM in logic.ts; before that, geografia)
      || case when p_day >= date '2027-01-04' then array['actualitat'] else array[]::text[] end loop
      execute format(
        'select x.id, x.q, x.a, x.w from %I x
           left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = %L || '':'' || x.id
           %s order by u.last nulls first, random() limit 1', 'tv_' || cat, cat,
        case when cat in ('general', 'cultura') then 'where not x.easy' when cat = 'actualitat' then format('where x.fins is null or x.fins >= %L', p_day) else '' end) into b;
      v_opts := array(select o from unnest(array[b.a] || b.w) o order by random());
      insert into tv_items(day, idx, data, secret, bank_ref) values (p_day, case cat when 'lexic' then 0 when 'ciencia' then 1 when 'actualitat' then 2 when 'general' then 3 when 'esports' then 4 else 5 end,
        jsonb_build_object('cat', cat, 'input', 'choice', 'q', b.q, 'options', to_jsonb(v_opts), 'limit_s', 10),
        jsonb_build_object('answer', array_position(v_opts, b.a) - 1), cat || ':' || b.id);
    end loop;

    -- 1 mates (or ciències, the days without a multiple-choice question)
    -- mental-arithmetic level, 12 s (too short for a calculator)
    v_t := tv_rand(0, 4);
    if v_t = 0 then a := tv_rand(3, 9); c := tv_rand(6, 19); v_q := a || ' × ' || c; v_ans := a * c;
    elsif v_t = 1 then a := (array[10, 20, 25, 50, 75])[tv_rand(1, 5)]; c := 20 * tv_rand(2, 20); v_q := a || '% de ' || c; v_ans := c * a / 100;
    elsif v_t = 2 then a := tv_rand(11, 15); v_q := a || '²'; v_ans := a * a;
    elsif v_t = 3 then a := tv_rand(20, 99); c := tv_rand(11, 59); k := tv_rand(10, a + c - 1); v_q := a || ' + ' || c || ' − ' || k; v_ans := a + c - k;
    else c := tv_rand(3, 9); k := tv_rand(6, 15); v_q := (c * k) || ' ÷ ' || c; v_ans := k;
    end if;
    if not exists(select 1 from tv_items where day = p_day and idx = 1) then insert into tv_items(day, idx, data, secret) values (p_day, 1,
      jsonb_build_object('cat', case when p_day >= date '2026-12-31' then 'ciencia' else 'mates' end, 'input', 'number', 'q', 'Quant fa ' || v_q || '?', 'limit_s', 10),
      jsonb_build_object('answer', v_ans, 'num', true)); end if;

    -- 2 geografia (until 2027-01-03): least recently used country
    if p_day < date '2027-01-04' then
    select x.* into p from tv_places x
      left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = 'geo:' || x.iso
      order by u.last nulls first, random() limit 1;
    v_t := case when tv_norm(p.capital) = tv_norm(p.country) then 1 else tv_rand(0, 2) end;
    insert into tv_items(day, idx, data, secret, bank_ref) values (p_day, 2,
      case v_t
        when 0 then jsonb_build_object('cat', 'geo', 'input', 'capital', 'q', 'Quina és la capital ' || coalesce(p.de, 'de ' || p.country) || '?', 'limit_s', 10)
        when 1 then jsonb_build_object('cat', 'geo', 'input', 'country', 'q', 'De quin país és aquesta bandera?', 'flag', lower(p.iso), 'limit_s', 10)
        else jsonb_build_object('cat', 'geo', 'input', 'country', 'q', 'De quin país és capital ' || p.capital || '?', 'limit_s', 10) end,
      case when v_t = 0 then jsonb_build_object('accept', to_jsonb(p.capital_acc), 'show', p.capital)
        else jsonb_build_object('accept', to_jsonb(p.country_acc), 'show', p.country) end,
      'geo:' || p.iso);
    end if;
  else
    -- Sentits: one round of each game, always in this order
    for i in 0..5 loop
      v_game := (array['ovelles', 'tempo', 'angle', 'split', 'track', 'esquiva'])[i + 1];
      if v_game = 'esquiva' then v_params := jsonb_build_object('seed', tv_rand(1, 2147483646));
      elsif v_game = 'ovelles' then
        -- from 2026-12-15 (same as genOvelles in logic.ts): 40 % one kind of drawing, 40 % two, 20 % three; the 1st is
        -- counted, the rest are decoys. All counts different, total <= 120.
        v_frac := random(); k := case when v_frac < 0.4 then 1 when v_frac < 0.8 then 2 else 3 end;
        v_th := array(select t from unnest(array['polles', 'pits', 'conys']) t order by random());
        loop
          v_cnt := array(select case k when 1 then tv_rand(40, 120) when 2 then tv_rand(20, 60) else tv_rand(15, 40) end from generate_series(1, k));
          exit when (select count(distinct x) from unnest(v_cnt) x) = k;
        end loop;
        v_params := jsonb_build_object('n', v_cnt[1], 'seed', tv_rand(1, 2147483646), 'theme', v_th[1]);
        if k > 1 then
          v_params := v_params || jsonb_build_object('others', (select jsonb_object_agg(v_th[j], v_cnt[j]) from generate_series(2, k) j));
        end if;
      elsif v_game = 'tempo' then v_params := jsonb_build_object('bpm', tv_rand(80, 130));
      elsif v_game = 'angle' then
        -- half of the rounds need more than one full turn (370°–1040°)
        if random() < 0.5 then
          loop v_t := tv_rand(370, 1040); exit when v_t % 90 between 4 and 86; end loop;
        else
          loop v_t := tv_rand(5, 355); exit when v_t % 90 between 4 and 86; end loop;
        end if;
        v_params := jsonb_build_object('target', v_t);
      elsif v_game = 'split' then
        v_from := case when random() < 0.5 then 'left' else 'right' end;
        -- always a fraction (never a percentage)
        loop c := (array[3, 5, 6, 7, 8, 9, 11, 12])[tv_rand(1, 8)]; a := tv_rand(1, c - 1); exit when gcd(a, c) = 1; end loop;
        v_frac := a::float8 / c; v_label := a || '/' || c;
        v_params := jsonb_build_object('label', v_label, 'from', v_from, 'target', case when v_from = 'left' then v_frac else 1 - v_frac end);
      else -- track
        loop
          -- half of the rounds bounce off the right wall (x = 800): unfolded landing 850–1450, mirrored
          v_flight := 1.5 + random() * 0.8; v_x0 := tv_rand(30, 140); v_y0 := tv_rand(40, 220); v_vy := tv_rand(200, 420);
          v_land := case when random() < 0.5 then tv_rand(850, 1450) else tv_rand(300, 770) end;
          v_g := 2 * (v_y0 + v_vy * v_flight) / (v_flight * v_flight);
          exit when v_y0 + v_vy * v_vy / (2 * v_g) <= 470;
        end loop;
        v_params := jsonb_build_object('x0', v_x0, 'y0', v_y0, 'vx', (v_land - v_x0) / v_flight, 'vy', v_vy, 'g', v_g, 'T', v_flight,
          'hide', v_flight * (0.5 + random() * 0.15), 'land', case when v_land > 800 then 1600 - v_land else v_land end);
      end if;
      insert into tv_items(day, idx, data) values (p_day, i, jsonb_build_object('game', v_game, 'params', v_params));
    end loop;
  end if;
end $fn$;
revoke execute on function tv_ensure_day(date) from public, anon, authenticated;

-- Rounds of a day = its items (Seny went from 4 to 6 questions on 2026-12-17).
create or replace function tv_day_rounds(p_day date) returns int
language sql stable security definer set search_path = public, extensions as $fn$ select count(*)::int from tv_items where day = p_day $fn$;
revoke execute on function tv_day_rounds(date) from public, anon, authenticated;

create or replace function tv_finished(p_day date, p_member uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $fn$
  select exists(select 1 from tv_days d where d.day = p_day
    and (select count(*) from tv_plays p where p.day = p_day and p.member_id = p_member and p.answered_at is not null) >= tv_day_rounds(d.day))
$fn$;

-- Correct answer as text (coneixement only).
create or replace function tv_expected(p_data jsonb, p_secret jsonb) returns text
language sql immutable as $fn$
  select case p_data->>'input'
    when 'choice' then (p_data->'options'->>((p_secret->>'answer')::int)) || coalesce(' (' || (p_secret->>'label') || ')', '')
    when 'number' then p_secret->>'answer'
    else p_secret->>'show' end
$fn$;

create or replace function tv_state() returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_day date := eq_today_date(); d tv_days; v_me uuid := current_member();
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  perform tv_ensure_day(v_day);
  select * into d from tv_days where day = v_day;
  return jsonb_build_object('day', d.day, 'kind', d.kind, 'game', d.game, 'rounds', tv_day_rounds(d.day),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('idx', p.idx, 'answered', p.answered_at is not null, 'score', p.score, 'ms', p.ms) order by p.idx)
                      from tv_plays p where p.day = v_day and p.member_id = v_me), '[]'::jsonb),
    'players', (select count(*) from (select p.member_id from tv_plays p where p.day = v_day and p.answered_at is not null
                group by p.member_id having count(*) >= tv_day_rounds(d.day)) x),
    'finished', tv_finished(v_day, v_me));
end $fn$;

-- Start round p_idx of today. Rounds go in order; the clock starts on the first call.
-- A round that was started and never answered (went back, reloaded, closed the app) is LOST: it is closed with
-- 0 points (and the full time limit) and {lost: true} is returned, so nobody can leave to look the answer up.
create or replace function tv_start(p_idx int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_day date := eq_today_date(); v_me uuid := current_member(); it tv_items; pl tv_plays; d tv_days; v_resumed boolean := true;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  perform tv_ensure_day(v_day);
  select * into d from tv_days where day = v_day;
  select * into it from tv_items where day = v_day and idx = p_idx;
  if not found then raise exception 'ronda_invalida'; end if;
  if p_idx > 0 and not exists(select 1 from tv_plays where day = v_day and idx = p_idx - 1 and member_id = v_me and answered_at is not null) then
    raise exception 'ordre_incorrecte';
  end if;
  select * into pl from tv_plays where day = v_day and idx = p_idx and member_id = v_me;
  if found and pl.answered_at is not null then raise exception 'ronda_jugada'; end if;
  if found and it.data->>'game' = 'milio' then -- the only round you can leave and come back to: it has its own clock (tv_milio)
    return jsonb_build_object('idx', p_idx, 'kind', d.kind, 'resumed', true, 'elapsed_ms', 0, 'data', it.data);
  end if;
  if found then
    update tv_plays set answered_at = clock_timestamp(), answer = null, score = 0,
      correct = case when it.data ? 'input' then false end,
      ms = case when it.data->>'game' = 'paperera' then 20 else
        coalesce((it.data->>'limit_s')::int * 1000, round(extract(epoch from clock_timestamp() - pl.started_at) * 1000)::int) end
      where day = v_day and idx = p_idx and member_id = v_me;
    return jsonb_build_object('idx', p_idx, 'kind', d.kind, 'lost', true);
  end if;
  if not found then
    insert into tv_plays(day, idx, member_id) values (v_day, p_idx, v_me) returning * into pl;
    v_resumed := false;
  end if;
  return jsonb_build_object('idx', p_idx, 'kind', d.kind, 'resumed', v_resumed,
    'elapsed_ms', round(extract(epoch from clock_timestamp() - pl.started_at) * 1000)::int, 'data', it.data);
end $fn$;

create or replace function tv_answer(p_idx int, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare
  v_day date := eq_today_date(); v_me uuid := current_member(); it tv_items; pl tv_plays; d tv_days;
  v_ms int; v_limit int; v_timeout boolean := false; v_correct boolean; v_score float8; v_err float8; v_txt text;
  pr jsonb; v_exp text; v_a float8; v_I float8; v_mean float8; v_sd float8; v_game text;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  select * into d from tv_days where day = v_day;
  select * into it from tv_items where day = v_day and idx = p_idx;
  select * into pl from tv_plays where day = v_day and idx = p_idx and member_id = v_me for update;
  if not found then raise exception 'ronda_no_comencada'; end if;
  if pl.answered_at is not null then raise exception 'ronda_jugada'; end if;
  if it.data->>'game' = 'milio' then raise exception 'ronda_invalida'; end if; -- only tv_milio can close it
  v_ms := round(extract(epoch from clock_timestamp() - pl.started_at) * 1000)::int;

  if it.data ? 'input' then -- a question (Seny, or Superdiumenge flags)
    v_limit := (it.data->>'limit_s')::int * 1000;
    v_timeout := v_ms > v_limit + 2500;
    v_txt := p_answer #>> '{}';
    if v_timeout or v_txt is null then v_correct := false; v_ms := v_limit; -- "No ho sé" / no answer counts the full time
    elsif it.data->>'input' = 'choice' then v_correct := v_txt ~ '^[0-9]+$' and v_txt::int = (it.secret->>'answer')::int;
    elsif it.data->>'input' = 'number' then
      v_txt := replace(replace(btrim(v_txt), '.', ''), ',', '.');
      v_correct := v_txt ~ '^-?[0-9]+(\.[0-9]+)?$' and v_txt::numeric = (it.secret->>'answer')::numeric;
    else v_correct := tv_norm(v_txt) in (select jsonb_array_elements_text(it.secret->'accept'));
    end if;
    v_score := case when v_correct then 1 else 0 end;
    v_ms := least(v_ms, v_limit);
    v_exp := tv_expected(it.data, it.secret);
  else
    pr := it.data->'params'; v_game := it.data->>'game';
    if p_answer is null or jsonb_typeof(p_answer) = 'null' then
      v_score := 0; v_exp := 'Sense resposta';
      if v_game = 'paperera' then v_ms := 20; elsif v_game = 'signe' then v_ms := 600000; end if;
    elsif v_game = 'paperera' then -- answer: one {in, v, n} per throw (client-side game, n = attempts used, 2 max); 1 point per basket;
      -- ms holds the attempts: 2 per throw minus 1 per first-attempt basket (10–20)
      v_score := (select count(*) from jsonb_array_elements(case when jsonb_typeof(p_answer) = 'array' then p_answer else '[]'::jsonb end)
                  with ordinality x(e, k) where x.k <= 10 and jsonb_typeof(x.e) = 'object' and x.e->>'in' = 'true');
      v_ms := 20 - (select count(*) from jsonb_array_elements(case when jsonb_typeof(p_answer) = 'array' then p_answer else '[]'::jsonb end)
                  with ordinality x(e, k) where x.k <= 10 and jsonb_typeof(x.e) = 'object' and x.e->>'in' = 'true' and coalesce(x.e->>'n', '1') = '1');
      v_exp := v_score::int || ' de 10 a la paperera · ' || v_ms || ' intents';
    elsif v_game = 'signe' then -- answer = {ms, given: 20 signs}; same as signeResult() in logic.ts: ms = time + 2 s per mistake, score = hits
      v_mean := (p_answer->>'ms')::float8;
      if v_mean is null or not (v_mean > 0) then v_score := 0; v_ms := 600000; v_exp := 'Sense resposta';
      else
        select count(*) into v_score from jsonb_array_elements(pr->'sums') with ordinality x(e, k)
          where case p_answer->'given'->>(x.k::int - 1) when '+' then (e->>'a')::int + (e->>'b')::int = (e->>'r')::int when '−' then (e->>'a')::int - (e->>'b')::int = (e->>'r')::int
            when '×' then (e->>'a')::int * (e->>'b')::int = (e->>'r')::int when '÷' then (e->>'a')::int = (e->>'r')::int * (e->>'b')::int else false end;
        v_ms := least(600000, round(least(v_mean, v_ms))::int + 2000 * (20 - v_score::int)); -- never more than what the server has seen
        v_exp := replace(round(v_ms / 1000.0, 1)::text, '.', ',') || ' s (' || (20 - v_score::int) || case when v_score = 19 then ' error)' else ' errors)' end;
      end if;
    elsif v_game = 'noms' then -- answer = {good, of, claims}, judged by the phone; same as nomsScore() in logic.ts
      v_limit := (array[40, 48, 56])[(pr->>'level')::int + 1];
      v_a := greatest(0, least(v_limit, round(coalesce((p_answer->>'good')::float8, 0))));
      v_score := floor(100 * v_a / v_limit); v_exp := v_a::int || ' de ' || v_limit || ' noms';
    elsif v_game = 'mida' then -- answer = size given to the object, in cm. Same as scoreMida() in mida.ts: whole-% precision, error on |ln(answer / real)|
      v_a := (p_answer #>> '{}')::float8;
      if v_ms > 22500 then v_score := 0; v_exp := 'Temps esgotat (20 s)';
      elsif v_a is null or not (v_a > 0 and v_a < 1e300) then v_score := 0; v_exp := 'Sense resposta';
      else
        v_err := v_a / (pr->>'cm')::float8;
        v_score := case when floor((v_err - 1) * 100 + 0.5) = 0 then 100 else tv_gauss(abs(ln(v_err)), (pr->>'tol')::float8) end;
        v_exp := (floor((least(v_err, 1e6) - 1) * 100 + 0.5))::int || ' %';
      end if;
    elsif v_game = 'ovelles' then
      v_a := greatest(0, round(coalesce((p_answer #>> '{}')::float8, 0)));
      v_err := abs(v_a - (pr->>'n')::float8) / (pr->>'n')::float8; v_score := tv_gauss(v_err, 0.2);
      v_exp := 'Hi havia ' || (pr->>'n') || ' ' || case coalesce(pr->>'theme', 'polles') when 'pits' then 'parells de pits' when 'conys' then 'conys' else 'polles' end
        || ' · has dit ' || v_a::int;
    elsif v_game = 'angle' then
      -- > 360°: full accumulated angle (extra/missing turns count, tolerance 14°); otherwise circular difference (8°)
      v_a := greatest(0, round(coalesce((p_answer #>> '{}')::float8, 0))); -- whole degrees, as shown
      if (pr->>'target')::float8 > 360 then
        v_err := abs(v_a - (pr->>'target')::float8); v_score := tv_gauss(v_err, 14);
      else
        v_err := mod(abs(mod(v_a::numeric, 360) - (pr->>'target')::numeric), 360); v_err := least(v_err, 360 - v_err); v_score := tv_gauss(v_err, 8);
      end if;
      v_exp := 'Objectiu ' || (pr->>'target') || '° · has fet ' || round(v_a::numeric) || '°';
    elsif v_game = 'split' then
      v_a := least(1.2, greatest(-0.2, coalesce((p_answer #>> '{}')::float8, 0)));
      v_err := round(abs(v_a - (pr->>'target')::float8)::numeric, 3); v_score := tv_gauss(v_err, 0.05); -- to 0.1 %, as shown
      v_exp := 'Objectiu ' || (pr->>'label') || case when pr->>'label' like '%\%%' then '' else
        ' = ' || round((case when pr->>'from' = 'left' then (pr->>'target')::numeric else 1 - (pr->>'target')::numeric end) * 100, 1) || '%' end
        || ' · has marcat ' || round((case when pr->>'from' = 'left' then v_a::numeric else 1 - v_a::numeric end) * 100, 1) || '%';
    elsif v_game = 'esquiva' then -- answer = ms survived (client-measured); 100·(1 − e^(−s/5))
      v_a := least(60000, greatest(0, coalesce((p_answer #>> '{}')::float8, 0)));
      v_err := v_a / 1000; v_score := round(100 * (1 - exp(-v_err / 5)));
      v_exp := 'Has aguantat ' || replace(round(v_err::numeric, 1)::text, '.', ',') || ' s';
    elsif v_game = 'track' then
      v_a := coalesce((p_answer #>> '{}')::float8, 0);
      v_err := round(abs(v_a - (pr->>'land')::float8)); v_score := tv_gauss(v_err, 60); -- whole units, as shown
      v_exp := 'Has marcat ' || round(v_err::numeric) || case when v_a < (pr->>'land')::float8 then ' massa a l''esquerra' else ' massa a la dreta' end || ' (d''un camp de 800)';
    else -- tempo: 8 tap times (ms after the last reference beat). Same as tempoStats() in logic.ts:
         -- rhythm only: mean |interval − beat| over 8 intervals (the 1st from the last reference beat, t = 0), tol 40 ms
      v_I := 60000.0 / (pr->>'bpm')::float8;
      if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) < 8 then
        v_score := 0; v_exp := 'Només ' || coalesce(jsonb_array_length(p_answer), 0) || ' de 8 tocs';
      else
        with t as (select 0::float8 v, 0::bigint k
                   union all select x.v::float8, x.k from jsonb_array_elements_text(p_answer) with ordinality x(v, k) where x.k <= 8),
             i as (select v - lag(v) over (order by k) gap from t)
        select avg(abs(gap - v_I)), avg(gap) into v_err, v_mean from i where gap is not null;
        v_score := tv_gauss(round(v_err), 40); -- to the ms, as shown
        v_exp := 'Objectiu: un toc cada ' || round(v_I::numeric) || ' ms · tu: cada ' || round(v_mean::numeric) || ' ms, error entre tocs ±'
          || round(v_err::numeric) || ' ms';
      end if;
    end if;
    -- angle and fraccions: 20 s to answer (TIME_MS in games.tsx; the app sends what you have at 20 s, + 2.5 s grace for the network)
    if v_game in ('angle', 'split') and v_ms > 22500 then v_score := 0; v_exp := 'Temps esgotat (20 s)'; end if;
  end if;

  update tv_plays set answered_at = clock_timestamp(), answer = p_answer, correct = v_correct, score = v_score, ms = v_ms
    where day = v_day and idx = p_idx and member_id = v_me;
  return jsonb_build_object('score', v_score, 'correct', v_correct, 'ms', v_ms, 'timeout', v_timeout, 'expected', v_exp);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'resposta_invalida';
end $fn$;

-- ── «Qui vol ser milionari?»: the game, all on the server (the right answer only travels once you've answered) ──
-- p_act: get · answer (p_arg = option) · next · walk · fifty · public · expert · extra (once it's over: the questions left, for fun:
-- without p_arg shows the next one, with p_arg answers it; no clock and no points). Same rules as milio.ts: safe levels 5 and 10,
-- walking away keeps the level, 20 s (30 s from question 6) + 2,5 s for the network, no clock on the question where the expert was called.
create or replace function tv_milio(p_act text, p_arg int default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare
  v_day date := eq_today_date(); v_me uuid := current_member(); it tv_items; pl tv_plays; s jsonb; q jsonb; v_now bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  v_i int; v_st text; v_left bigint; v_lv int; v_over boolean; v_k int; v_ans jsonb; v_new boolean := false;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  select * into it from tv_items where day = v_day and data->>'game' = 'milio';
  if not found then raise exception 'ronda_invalida'; end if;
  select * into pl from tv_plays where day = v_day and idx = it.idx and member_id = v_me for update;
  if not found then raise exception 'ronda_no_comencada'; end if;
  select g.state into s from tv_milio_games g where g.day = v_day and g.member_id = v_me;
  if s is null then
    s := jsonb_build_object('i', 0, 'status', 'q', 'at', v_now, 'hidden', '[]'::jsonb, 'used', '{}'::jsonb, 'pick', null, 'timeout', false, 'joke', tv_rand(0, 2), 'picks', '[]'::jsonb, 'extra', '[]'::jsonb);
  end if;
  v_i := (s->>'i')::int; v_st := s->>'status'; q := it.secret->'qs'->v_i;
  v_left := case when (s->'used'->>'expert')::int = v_i then null else (s->>'at')::bigint + 30000 - v_now end;

  if v_st = 'q' and v_left < -2500 then
    s := s || jsonb_build_object('status', 'lost', 'pick', null, 'timeout', true);
  elsif v_st = 'q' and p_act = 'answer' then
    if p_arg is null then -- the app says time is up
      if v_left is not null and v_left <= 1500 then s := s || jsonb_build_object('status', 'lost', 'pick', null, 'timeout', true); end if;
    elsif p_arg not between 0 and 3 or s->'hidden' @> to_jsonb(p_arg) then raise exception 'resposta_invalida';
    else s := s || jsonb_build_object('pick', p_arg, 'picks', (s->'picks') || to_jsonb(p_arg), 'status', case when p_arg <> (q->>'ok')::int then 'lost' when v_i = 14 then 'won' else 'ok' end);
    end if;
  elsif v_st = 'ok' and p_act = 'next' then
    v_i := v_i + 1; q := it.secret->'qs'->v_i;
    s := s || jsonb_build_object('i', v_i, 'status', 'q', 'at', v_now, 'hidden', '[]'::jsonb, 'pick', null);
  elsif p_act = 'walk' and v_st = 'q' then s := s || jsonb_build_object('status', 'left', 'pick', null);
  elsif p_act = 'walk' and v_st = 'ok' then s := s || jsonb_build_object('status', 'left', 'i', v_i + 1);
  elsif v_st = 'q' and p_act in ('fifty', 'public', 'expert') and not s->'used' ? p_act then
    s := jsonb_set(s, array['used', p_act], to_jsonb(v_i));
    if p_act = 'fifty' then
      s := s || jsonb_build_object('hidden', (select jsonb_agg(x) from (select x from generate_series(0, 3) x where x <> (q->>'ok')::int order by random() limit 2) y));
    elsif p_act = 'public' then s := s || jsonb_build_object('at', (s->>'at')::bigint + 12000); -- the clock waits for the vote
    end if;
  end if;

  v_i := (s->>'i')::int; v_st := s->>'status';
  v_lv := case v_st when 'won' then 15 when 'ok' then v_i + 1 when 'lost' then case when v_i >= 10 then 10 when v_i >= 5 then 5 else 0 end else v_i end;
  v_over := v_st in ('lost', 'left', 'won');
  if p_act = 'extra' then
    if v_st not in ('lost', 'left') then raise exception 'ronda_invalida'; end if;
    v_k := case when v_st = 'lost' then v_i + 1 else v_i end + jsonb_array_length(s->'extra');
    if p_arg is not null and v_k <= 14 then
      if p_arg not between 0 and 3 then raise exception 'resposta_invalida'; end if;
      s := s || jsonb_build_object('extra', (s->'extra') || to_jsonb(p_arg)); v_new := true;
    end if;
  end if;
  insert into tv_milio_games(day, member_id, state) values (v_day, v_me, s) on conflict (day, member_id) do update set state = excluded.state;
  -- what everyone sees in the results: options picked, question of each lifeline, and the ones tried afterwards
  v_ans := jsonb_build_object('right', case v_st when 'won' then 15 when 'ok' then v_i + 1 else v_i end, 'status', v_st, 'timeout', s->'timeout', 'picks', s->'picks', 'used', s->'used', 'extra', s->'extra');
  -- the score is kept up to date: a game still open at midnight counts as walking away
  if pl.answered_at is null then
    update tv_plays set score = v_lv, answered_at = case when v_over then clock_timestamp() end,
      ms = round(extract(epoch from clock_timestamp() - pl.started_at) * 1000)::int, answer = v_ans
      where day = v_day and idx = it.idx and member_id = v_me;
  elsif v_new then
    update tv_plays set answer = v_ans where day = v_day and idx = it.idx and member_id = v_me;
  end if;
  if p_act = 'extra' then
    q := it.secret->'qs'->v_k;
    return jsonb_build_object('i', v_k, 'done', v_k > 14, 'q', q - 'ok' - 'fact' - 'id') || case when v_new then jsonb_build_object('pick', p_arg, 'ok', q->'ok', 'fact', q->'fact') else '{}'::jsonb end;
  end if;

  v_k := case when v_st = 'left' and s->>'pick' is not null then v_i - 1 else v_i end; -- walked away right after a hit: show that question
  q := it.secret->'qs'->v_k;
  v_left := case when v_st <> 'q' or (s->'used'->>'expert')::int = v_i then null else greatest(0, (s->>'at')::bigint + 30000 - v_now) end;
  return (s - 'at' - 'picks' - 'extra') || jsonb_build_object('left', v_left, 'level', v_lv, 'q', q - 'ok' - 'fact' - 'id')
    || case when v_st <> 'q' and not (v_st = 'left' and s->>'pick' is null) then jsonb_build_object('ok', q->'ok', 'fact', q->'fact') else '{}'::jsonb end
    || case when v_st = 'q' and (s->'used'->>'public')::int = v_i then jsonb_build_object('hint', q->'ok') else '{}'::jsonb end;
end $fn$;
revoke execute on function tv_milio(text, int) from public, anon;
grant execute on function tv_milio(text, int) to authenticated;

-- Everyone's plays of a day: visible once you've finished that day, or once the day is over.
create or replace function tv_results(p_day date)
returns table(member_id uuid, idx smallint, answered boolean, score numeric, ms int, correct boolean, answer jsonb)
language sql stable security definer set search_path = public, extensions as $fn$
  select p.member_id, p.idx, p.answered_at is not null, p.score, p.ms, p.correct, p.answer from tv_plays p
  where p.day = p_day and is_member() and (p_day < eq_today_date() or tv_finished(p_day, current_member()))
  order by p.member_id, p.idx
$fn$;

-- The day's items with their solution (same visibility).
create or replace function tv_items_reveal(p_day date) returns table(idx smallint, data jsonb, expected text)
language sql stable security definer set search_path = public, extensions as $fn$
  select i.idx, i.data, case when i.data ? 'input' then tv_expected(i.data, i.secret) when i.data->>'game' = 'milio' then (i.secret->'qs')::text end from tv_items i
  where i.day = p_day and is_member() and (p_day < eq_today_date() or tv_finished(p_day, current_member()))
  order by i.idx
$fn$;

-- Past days with their board: per member total score and total time (unanswered questions count the full limit).
drop function if exists tv_history(int);
-- wild: Superdiumenge only, {member_id: kind} where each winner put the wildcard wedge.
create or replace function tv_history(p_limit int default 400) returns table(day date, kind text, game text, board jsonb, wild jsonb)
language sql stable security definer set search_path = public, extensions as $fn$
  select d.day, d.kind, d.game, coalesce((
    select jsonb_agg(jsonb_build_object('member_id', b.member_id, 'score', b.score, 'ms', b.ms, 'answered', b.answered, 'p2', b.p2, 't2', b.t2))
    from (
      select m.member_id, coalesce(sum(p.score), 0) score, coalesce(sum(p.score) filter (where i.data ? 'game' and i.data->>'game' not in ('milio', 'signe')), 0) p2, -- p2: Superdiumenge, points of the Rauxa test
             coalesce(sum(coalesce(p.ms, coalesce((i.data->>'limit_s')::int * 1000, 0))) filter (where coalesce(i.data->>'game', '') not in ('paperera', 'milio', 'mida', 'noms')), 0)::int ms,
             coalesce(sum(coalesce(p.ms, 20)) filter (where i.data->>'game' = 'paperera'), 0)::int t2, -- t2: paper bin attempts
             count(p.answered_at)::int answered
      from (select distinct member_id from tv_plays where day = d.day) m
      cross join tv_items i
      left join tv_plays p on p.day = d.day and p.idx = i.idx and p.member_id = m.member_id
      where i.day = d.day
      group by m.member_id
    ) b), '[]'::jsonb),
    case when d.kind = 'super' then (select jsonb_object_agg(w.member_id, w.kind) from tv_wild w where w.day = d.day) end
  from tv_days d where d.day < eq_today_date() and is_member()
  order by d.day desc limit p_limit
$fn$;

-- Superdiumenge winner puts the wildcard wedge in Seny or Rauxa (once; the app only offers it to the winners).
create or replace function tv_wild_pick(p_day date, p_kind text) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare v_me uuid := current_member();
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  if p_kind not in ('coneixement', 'sensorial') then raise exception 'tipus_invalid'; end if;
  if not exists(select 1 from tv_days where day = p_day and kind = 'super') or p_day >= eq_today_date() then raise exception 'dia_invalid'; end if;
  insert into tv_wild(day, member_id, kind) values (p_day, v_me, p_kind) on conflict (day, member_id) do nothing;
end $fn$;
grant execute on function tv_wild_pick(date, text) to authenticated;

grant execute on function tv_norm(text), tv_super_for(date), tv_kind_for(date), tv_rounds(text), tv_gauss(float8, float8),
  tv_finished(date, uuid), tv_expected(jsonb, jsonb), tv_state(), tv_start(int), tv_answer(int, jsonb),
  tv_results(date), tv_items_reveal(date), tv_history(int) to authenticated;
revoke execute on function tv_rand(int, int) from public, anon, authenticated;

-- Stats page: per member × category (lexic/ciencia/geo/general…; mates until 2026-12-30) or game, closed days only (no spoilers of today).
-- n = rounds played (lost ones count), score = points (1/0 in Seny, 0–100 in Rauxa), correct = Seny hits,
-- ms_correct = total time of the hits, best = best round (Esquiva: seconds survived).
create or replace function tv_stats()
returns table(member_id uuid, kind text, cat text, n int, score numeric, correct int, ms_correct bigint, best numeric)
language sql stable security definer set search_path = public, extensions as $fn$
  select p.member_id, d.kind, coalesce(i.data->>'cat', i.data->>'game'), count(*)::int, sum(coalesce(p.score, 0)),
         (count(*) filter (where p.correct))::int, coalesce(sum(p.ms) filter (where p.correct), 0)::bigint,
         max(case when i.data->>'game' = 'esquiva' then (p.answer #>> '{}')::numeric / 1000 else p.score end)
  from tv_plays p
  join tv_days d on d.day = p.day
  join tv_items i on i.day = p.day and i.idx = p.idx
  where p.day < eq_today_date() and p.answered_at is not null and is_member() and d.kind <> 'super'
  group by p.member_id, d.kind, coalesce(i.data->>'cat', i.data->>'game')
$fn$;
grant execute on function tv_stats() to authenticated;

-- Every answered round of closed days (detailed per-prova stats; computed in the app, src/modules/formatgets/stats.ts).
create or replace function tv_rounds()
returns table(member_id uuid, day date, kind text, cat text, data jsonb, answer jsonb, score numeric, correct boolean, ms int)
language sql stable security definer set search_path = public, extensions as $fn$
  select p.member_id, p.day, d.kind, coalesce(i.data->>'cat', i.data->>'game'), i.data, p.answer, p.score, p.correct, p.ms
  from tv_plays p
  join tv_days d on d.day = p.day
  join tv_items i on i.day = p.day and i.idx = p.idx
  where p.day < eq_today_date() and p.answered_at is not null and is_member() and d.kind <> 'super'
  order by p.day, p.idx
$fn$;
grant execute on function tv_rounds() to authenticated;

-- Board of one day (totals only, no answers), any day up to today: lets everyone see today's table before playing.
create or replace function tv_board(p_day date) returns jsonb
language sql stable security definer set search_path = public, extensions as $fn$
  select coalesce((select coalesce((
    select jsonb_agg(jsonb_build_object('member_id', b.member_id, 'score', b.score, 'ms', b.ms, 'answered', b.answered, 'p2', b.p2, 't2', b.t2))
    from (
      select m.member_id, coalesce(sum(p.score), 0) score, coalesce(sum(p.score) filter (where i.data ? 'game' and i.data->>'game' not in ('milio', 'signe')), 0) p2, -- p2: Superdiumenge, points of the Rauxa test
             coalesce(sum(coalesce(p.ms, coalesce((i.data->>'limit_s')::int * 1000, 0))) filter (where coalesce(i.data->>'game', '') not in ('paperera', 'milio', 'mida', 'noms')), 0)::int ms,
             coalesce(sum(coalesce(p.ms, 20)) filter (where i.data->>'game' = 'paperera'), 0)::int t2, -- t2: paper bin attempts
             count(p.answered_at)::int answered
      from (select distinct member_id from tv_plays where day = p_day) m
      cross join tv_items i
      left join tv_plays p on p.day = p_day and p.idx = i.idx and p.member_id = m.member_id and p.answered_at is not null
      where i.day = p_day
      group by m.member_id
    ) b), '[]'::jsonb)
  where is_member() and (p_day < eq_today_date() or tv_finished(p_day, current_member()))), '[]'::jsonb) -- today's table only once you've played
$fn$;
grant execute on function tv_board(date) to authenticated;
