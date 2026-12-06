-- v0.5: a real handoff code. Until now every meetup ticket showed 4827 and nobody could enter it, while
-- the ticket says the seller "enters this code to confirm the handoff. Safety logs it". From here on:
--   * booking a meetup (deal_step('confirm')) makes a random 4-digit code for that deal, kept in
--     public.deal_codes, which only the deal's buyer can read (the seller must get it from the buyer's
--     ticket, in person);
--   * deal_step('handoff', p_code) is the seller entering it: the right code records deals.handoff_at
--     (the log), a wrong one uses up one of 5 tries (deals.handoff_tries), after 5 the handoff is locked;
--   * the guard refuses a rating (booked -> done) before the handoff is recorded.
-- On a demo seller's Sample listing the buyer's browser plays the seller here too, as for counters.

-- ---------- columns ----------
alter table public.deals add column handoff_at timestamptz;
alter table public.deals add column handoff_tries smallint not null default 0
  constraint deals_handoff_tries_range check (handoff_tries between 0 and 5);

-- ---------- the codes (read by the buyer only; written only by deal_step) ----------
create table public.deal_codes (
  deal_id uuid primary key references public.deals (id) on delete cascade,
  code text not null constraint deal_codes_four_digits check (code ~ '^[0-9]{4}$'),
  created_at timestamptz not null default now()
);
alter table public.deal_codes enable row level security;
revoke all on public.deal_codes from anon, authenticated;
grant select (deal_id, code) on public.deal_codes to authenticated;

create policy "deal_codes: the buyer can read" on public.deal_codes
  for select to authenticated using (
    exists (
      select 1 from public.deals d
      where d.id = deal_codes.deal_id
        and d.buyer_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))));

-- A random 4-digit code. random() is enough here: 5 tries out of 10,000 codes, and the code only
-- proves the two students met; it guards no money.
create function private.new_handoff_code() returns text
language sql
volatile
set search_path = ''
as $$
  select lpad(floor(random() * 10000)::int::text, 4, '0');
$$;

-- Meetups booked before this migration get their code now, so their buyers can still finish them.
insert into public.deal_codes (deal_id, code)
  select d.id, private.new_handoff_code() from public.deals d where d.stage = 'booked';

-- ---------- the guard: the handoff step, and no rating before it ----------
create or replace function private.deal_guard() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  l record;
  actor uuid;
  is_system boolean;
  who text;
  demo_seller boolean;
  step text;
begin
  select li.price, li.lo, li.kind, li.status, li.in_review, li.seller_id, p.is_demo
    into l
    from public.listings li join public.profiles p on p.id = li.seller_id
    where li.id = new.listing_id;
  if not found then raise exception 'deal_listing_missing'; end if;

  if tg_op = 'INSERT' then
    -- Offers are created by /api/deals only (no grant), but the rules live here too.
    if l.status <> 'live' or l.in_review then raise exception 'deal_listing_unavailable'; end if;
    new.seller_id := l.seller_id;
    if new.buyer_id = new.seller_id then raise exception 'deal_own_listing'; end if;
    if new.offer < greatest(1, l.lo - 2) or new.offer > l.price then raise exception 'deal_offer_out_of_range'; end if;
    new.single := l.kind in ('used', 'book');
    new.stage := 'sent';
    new.counter := null; new.price := null; new.rating := null; new.ended := null; new.counter_seen := false;
    new.expires_at := now() + interval '72 hours';
    return new;
  end if;

  -- What never changes after the offer.
  if new.listing_id <> old.listing_id or new.buyer_id <> old.buyer_id or new.seller_id <> old.seller_id
     or new.offer <> old.offer or new.single <> old.single or new.created_at <> old.created_at
     or new.msg is distinct from old.msg or new.slots <> old.slots or new.slot <> old.slot
     or new.slot_key is distinct from old.slot_key or new.meet_on is distinct from old.meet_on then
    raise exception 'deal_fixed_field';
  end if;

  actor := nullif(current_setting('studioloop.actor', true), '')::uuid;
  if actor is null and (select auth.uid()) is not null then
    select p.id into actor from public.profiles p where p.user_id = (select auth.uid());
  end if;
  is_system := pg_trigger_depth() > 1 or actor is null;
  who := case when actor = old.buyer_id then 'buyer' when actor = old.seller_id then 'seller' end;
  demo_seller := l.is_demo;

  -- The handoff (deal_step('handoff'), this migration): the seller, or the buyer playing a demo seller,
  -- records one try at the buyer's code on a booked deal. deal_step checks the code; the guard checks
  -- who, when, and that nothing else changes. No other step, and never the system, may touch these.
  if new.handoff_at is distinct from old.handoff_at or new.handoff_tries <> old.handoff_tries then
    if is_system then raise exception 'deal_system_edit'; end if;
    if who is null or not (who = 'seller' or demo_seller) then raise exception 'deal_not_yours'; end if;
    if old.stage <> 'booked' or new.stage <> 'booked' or old.handoff_at is not null then raise exception 'deal_bad_transition'; end if;
    if new.counter is distinct from old.counter or new.price is distinct from old.price or new.rating is distinct from old.rating
       or new.ended is distinct from old.ended or new.counter_seen <> old.counter_seen or new.expires_at is distinct from old.expires_at then
      raise exception 'deal_bad_transition';
    end if;
    if new.handoff_at is not null then
      if new.handoff_tries <> old.handoff_tries then raise exception 'deal_bad_transition'; end if;
      new.handoff_at := now();
    elsif new.handoff_tries <> old.handoff_tries + 1 then
      raise exception 'deal_bad_transition';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if is_system then
    -- The system only closes deals: an expired offer, or a rival deal once the item is booked.
    if new.stage = old.stage then
      -- Maintenance (and the live tests) may move an open deal's expiry; nothing else.
      if new.counter is distinct from old.counter or new.price is distinct from old.price or new.rating is distinct from old.rating
         or new.ended is distinct from old.ended or new.counter_seen <> old.counter_seen then
        raise exception 'deal_system_edit';
      end if;
      return new;
    end if;
    if new.stage = 'cancelled' and old.stage in ('sent', 'counter') and new.ended = 'expired' and old.expires_at <= now()
       and pg_trigger_depth() = 1 then
      return new;
    end if;
    if new.stage = 'cancelled' and old.stage in ('sent', 'counter', 'accepted') and new.ended = 'sold' and pg_trigger_depth() > 1 then
      return new;
    end if;
    raise exception 'deal_bad_transition';
  end if;

  if who is null then raise exception 'deal_not_yours'; end if;
  if new.stage = old.stage then raise exception 'deal_bad_transition'; end if;
  if old.stage in ('sent', 'counter') and old.expires_at <= now() and new.stage <> 'cancelled' then
    raise exception 'deal_expired';
  end if;

  -- Fields that only some steps may set; each step below sets its own.
  if new.rating is distinct from old.rating and not (old.stage = 'booked' and new.stage = 'done') then raise exception 'deal_bad_rating'; end if;
  if new.counter is distinct from old.counter and not (old.stage = 'sent' and new.stage = 'counter') then raise exception 'deal_bad_counter'; end if;
  if new.ended is distinct from old.ended and new.stage <> 'cancelled' then raise exception 'deal_bad_transition'; end if;

  step := old.stage || '>' || new.stage;
  if step = 'sent>counter' then
    if not (who = 'seller' or demo_seller) then raise exception 'deal_not_yours'; end if;
    if new.counter is null or new.counter <= old.offer or new.counter > l.price then raise exception 'deal_counter_out_of_range'; end if;
    new.price := null; new.counter_seen := false;
    new.expires_at := now() + interval '72 hours';
  elsif step = 'sent>accepted' then
    if not (who = 'seller' or demo_seller) then raise exception 'deal_not_yours'; end if;
    if new.price is distinct from old.offer then raise exception 'deal_bad_price'; end if;
  elsif step = 'counter>accepted' then
    if who <> 'buyer' then raise exception 'deal_not_yours'; end if;
    if new.price is distinct from old.counter then raise exception 'deal_bad_price'; end if;
    new.counter_seen := true;
  elsif step = 'counter>sent' then
    if who <> 'buyer' then raise exception 'deal_not_yours'; end if;
    if new.price is not null then raise exception 'deal_bad_price'; end if;
    new.counter_seen := true;
    new.expires_at := now() + interval '72 hours';
  elsif step in ('sent>declined', 'counter>declined') then
    if who <> 'seller' then raise exception 'deal_not_yours'; end if;
    if new.price is distinct from old.price then raise exception 'deal_bad_price'; end if;
  elsif step in ('sent>cancelled', 'counter>cancelled', 'accepted>cancelled') then
    if new.price is distinct from old.price then raise exception 'deal_bad_price'; end if;
    new.ended := who;
  elsif step = 'accepted>booked' then
    if who <> 'buyer' then raise exception 'deal_not_yours'; end if;
    if new.price is distinct from old.price or old.price is null then raise exception 'deal_bad_price'; end if;
    if l.status in ('sold', 'paused') then raise exception 'deal_listing_unavailable'; end if;
    -- First booking wins: wait for anyone booking this listing, then look again (read committed sees
    -- their commit). The unique index deals_one_booking_per_item is the final word.
    perform 1 from public.listings where id = new.listing_id for update;
    if old.single and exists (
      select 1 from public.deals o where o.listing_id = new.listing_id and o.id <> old.id and o.stage in ('booked', 'done')
    ) then
      raise exception 'deal_listing_reserved';
    end if;
  elsif step = 'booked>done' then
    if who <> 'buyer' then raise exception 'deal_not_yours'; end if;
    -- The ticket's promise: the seller enters the buyer's code first, so a rating follows a real handoff.
    if old.handoff_at is null then raise exception 'deal_no_handoff'; end if;
    if new.rating is null then raise exception 'deal_bad_rating'; end if;
    if new.price is distinct from old.price then raise exception 'deal_bad_price'; end if;
  else
    raise exception 'deal_bad_transition';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- ---------- deal_step gains 'handoff' and its code ----------
drop function public.deal_step(uuid, uuid, text, integer, integer, text[]);

/**
 * One step of a deal on behalf of a student (the server has already checked their session). Locks the
 * listing first, so two bookings on the same item queue instead of deadlocking, then lets the guard judge.
 * 'confirm' books the meetup and makes the buyer's handoff code.
 * 'handoff' is the seller entering that code: right, the handoff is logged; wrong, one try is used up
 * and the row comes back without handoff_at (the server tells the seller); after 5, deal_code_locked.
 * 'rate' finishes the deal and writes the buyer's rating of the seller in the same transaction.
 */
create function public.deal_step(
  p_deal uuid, p_actor uuid, p_action text, p_price integer default null, p_stars integer default null,
  p_tags text[] default '{}', p_code text default null
) returns public.deals
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.deals;
  out_row public.deals;
  expected text;
begin
  select * into d from public.deals where id = p_deal;
  if not found then raise exception 'deal_not_found'; end if;
  perform 1 from public.listings where id = d.listing_id for update;
  select * into d from public.deals where id = p_deal for update;
  perform set_config('studioloop.actor', p_actor::text, true);

  if p_action = 'counter' then
    update public.deals set stage = 'counter', counter = p_price where id = p_deal returning * into out_row;
  elsif p_action = 'accept' then
    update public.deals set stage = 'accepted', price = d.offer where id = p_deal returning * into out_row;
  elsif p_action = 'accept_counter' then
    update public.deals set stage = 'accepted', price = d.counter where id = p_deal returning * into out_row;
  elsif p_action = 'keep_offer' then
    update public.deals set stage = 'sent' where id = p_deal returning * into out_row;
  elsif p_action = 'decline' then
    update public.deals set stage = 'declined' where id = p_deal returning * into out_row;
  elsif p_action = 'cancel' then
    update public.deals set stage = 'cancelled', ended = 'buyer' where id = p_deal returning * into out_row;
  elsif p_action = 'confirm' then
    update public.deals set stage = 'booked' where id = p_deal returning * into out_row;
    insert into public.deal_codes (deal_id, code) values (p_deal, private.new_handoff_code())
      on conflict (deal_id) do nothing;
  elsif p_action = 'handoff' then
    if d.stage <> 'booked' or d.handoff_at is not null then raise exception 'deal_bad_transition'; end if;
    if d.handoff_tries >= 5 then raise exception 'deal_code_locked'; end if;
    select c.code into expected from public.deal_codes c where c.deal_id = p_deal;
    if expected is null then raise exception 'deal_bad_transition'; end if;
    if p_code is not null and p_code = expected then
      update public.deals set handoff_at = now() where id = p_deal returning * into out_row;
    else
      update public.deals set handoff_tries = d.handoff_tries + 1 where id = p_deal returning * into out_row;
    end if;
  elsif p_action = 'rate' then
    if p_actor <> d.buyer_id then raise exception 'deal_not_yours'; end if;
    update public.deals set stage = 'done', rating = p_stars where id = p_deal returning * into out_row;
    insert into public.ratings (deal_id, rater_id, ratee_id, stars, tags)
      values (p_deal, d.buyer_id, d.seller_id, p_stars, coalesce(p_tags, '{}'));
  else
    raise exception 'deal_bad_action';
  end if;

  perform set_config('studioloop.actor', '', true);
  return out_row;
end;
$$;

revoke all on function public.deal_step(uuid, uuid, text, integer, integer, text[], text) from public, anon, authenticated;
grant execute on function public.deal_step(uuid, uuid, text, integer, integer, text[], text) to service_role;
revoke all on function private.new_handoff_code() from public, anon, authenticated;
