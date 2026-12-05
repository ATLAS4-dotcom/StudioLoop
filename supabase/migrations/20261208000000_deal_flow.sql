-- B2 (real deals): the database decides how a deal may move, so two real students can trade safely.
-- Until now a participant could write any stage from the browser. From here on:
--   * the browser cannot update deals at all; every step goes through the server (/api/deals/action),
--     which calls public.deal_step() with the signed-in student as the actor;
--   * a trigger (private.deal_guard) checks every insert and update against the stage table below,
--     so even the server cannot skip a step, change a price outside the rules or rate a deal twice;
--   * the first booking on a single item (a used item or a book) reserves the listing and cancels every
--     other open deal on it ("Sold to another student"); a unique index makes that race-safe;
--   * an offer or counter with no answer for 72 h expires (public.expire_deals(), run by the server
--     before it reads or changes deals; the browser also shows a stale offer as expired on read).
--
-- Stage table (who may move a deal; "demo" = the buyer may play the seller on a demo seller's listing,
-- which keeps the judges' simulated replies working):
--   sent    -> counter    seller (or demo)   offer < counter <= listing price
--   sent    -> accepted   seller (or demo)   price = offer
--   counter -> accepted   buyer              price = counter
--   counter -> sent       buyer              "keep my offer": counter stays, counter_seen
--   sent | counter -> declined               seller
--   sent | counter | accepted -> cancelled   buyer or seller (ended = who); the system for expired / sold
--   accepted -> booked    buyer              first booking on a single item wins
--   booked  -> done       buyer              only through deal_step('rate'), which writes the rating

-- ---------- columns ----------
alter type public.listing_status add value if not exists 'reserved';

alter table public.deals drop constraint deals_stage_check;
alter table public.deals add constraint deals_stage_check
  check (stage in ('sent', 'counter', 'accepted', 'booked', 'done', 'declined', 'cancelled'));

alter table public.deals
  add column slot_key text check (slot_key is null or slot_key ~ '^[0-4]-1[0-5]$'),
  add column meet_on date,
  add column expires_at timestamptz,
  add column ended text check (ended is null or ended in ('buyer', 'seller', 'expired', 'sold')),
  -- A used item or a book is one object: one booking reserves it. Handmade (diy) listings sell many times.
  add column single boolean not null default true;

-- Existing rows: open offers get their 72 hours from the last change; single follows the listing's kind.
update public.deals d set
  expires_at = case when d.stage in ('sent', 'counter') then d.updated_at + interval '72 hours' end,
  single = (select l.kind in ('used', 'book') from public.listings l where l.id = d.listing_id);

alter table public.deals add constraint deals_cancel_reason check ((stage = 'cancelled') = (ended is not null));

-- One open deal per buyer per listing (a declined, cancelled or finished deal no longer blocks a new offer),
-- and one booking per single item: the second booking fails here even if two land at the same moment.
alter table public.deals drop constraint deals_one_per_buyer;
create unique index deals_one_open_per_buyer on public.deals (listing_id, buyer_id)
  where stage in ('sent', 'counter', 'accepted', 'booked');
create unique index deals_one_booking_per_item on public.deals (listing_id)
  where single and stage in ('booked', 'done');
create index deals_open_expiry_idx on public.deals (expires_at) where stage in ('sent', 'counter');

-- ---------- the browser no longer writes deals ----------
revoke update on public.deals from authenticated;
drop policy "deals: buyer and seller can update" on public.deals;

-- ---------- the guard ----------
-- Security definer: it reads the listing and both profiles whatever the caller's RLS says. The actor is
-- the student deal_step() names (transaction-local setting, which only the server can set because only
-- service_role may call deal_step), else the signed-in user, else nobody: "the system", which may only
-- expire or close deals. Updates made by this file's own triggers (depth > 1) are the system too.
create function private.deal_guard() returns trigger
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
    if new.rating is null then raise exception 'deal_bad_rating'; end if;
    if new.price is distinct from old.price then raise exception 'deal_bad_price'; end if;
  else
    raise exception 'deal_bad_transition';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger deals_guard
  before insert or update on public.deals
  for each row execute function private.deal_guard();

-- After a booking on a single item: reserve the listing (it leaves Discover) and close every other open
-- deal on it. After the handoff: the item is sold. Runs as the system (trigger depth 2 in the guard).
create function private.deal_after() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.single and new.stage = 'booked' and old.stage <> 'booked' then
    update public.listings set status = 'reserved' where id = new.listing_id and status = 'live';
    update public.deals set stage = 'cancelled', ended = 'sold'
      where listing_id = new.listing_id and id <> new.id and stage in ('sent', 'counter', 'accepted');
  elsif new.single and new.stage = 'done' and old.stage <> 'done' then
    update public.listings set status = 'sold' where id = new.listing_id;
  end if;
  return null;
end;
$$;

create trigger deals_after
  after update of stage on public.deals
  for each row execute function private.deal_after();

-- The Manage screen writes 'live' for an unpaused, unsold listing; it must not lift a reservation.
create function private.listing_keep_reserved() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'reserved' and new.status = 'live' then new.status := 'reserved'; end if;
  return new;
end;
$$;

create trigger listings_keep_reserved
  before update of status on public.listings
  for each row execute function private.listing_keep_reserved();

-- ---------- the server's entry points (service_role only) ----------
/**
 * One step of a deal on behalf of a student (the server has already checked their session). Locks the
 * listing first, so two bookings on the same item queue instead of deadlocking, then lets the guard judge.
 * 'rate' finishes the deal and writes the buyer's rating of the seller in the same transaction.
 */
create function public.deal_step(
  p_deal uuid, p_actor uuid, p_action text, p_price integer default null, p_stars integer default null, p_tags text[] default '{}'
) returns public.deals
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.deals;
  out_row public.deals;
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

/** Closes every offer or counter that waited more than 72 h. Returns how many it closed. */
create function public.expire_deals() returns integer
language sql
security definer
set search_path = ''
as $$
  with closed as (
    update public.deals set stage = 'cancelled', ended = 'expired'
    where stage in ('sent', 'counter') and expires_at <= now()
    returning 1
  )
  select count(*)::integer from closed;
$$;

revoke all on function public.deal_step(uuid, uuid, text, integer, integer, text[]) from public, anon, authenticated;
revoke all on function public.expire_deals() from public, anon, authenticated;
grant execute on function public.deal_step(uuid, uuid, text, integer, integer, text[]) to service_role;
grant execute on function public.expire_deals() to service_role;
revoke all on function private.deal_guard() from public;
revoke all on function private.deal_after() from public;
revoke all on function private.listing_keep_reserved() from public;
