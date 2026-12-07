-- Deal chat after booking (v0.5.1): once a meetup is booked, the buyer and seller can write to each
-- other freely. Those messages share public.messages with the Loopy-drafted step messages (offer,
-- counter, reply), and the app shows "Sent with Loopy · approved by you" only under the drafted ones,
-- so each row says which it is. Rows are still written only by the server (/api/deals/action, after
-- Safety); the existing select grant and policy (participants read, held rows only their sender)
-- cover the new column.

alter table public.messages add column chat boolean not null default false;

comment on column public.messages.chat is
  'true for a message the student wrote in the chat after booking; false for a Loopy-drafted deal step message.';
