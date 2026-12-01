-- Quote line items carry a free-text note (e.g. "coating only, no flood test") that the comparison relies on.
alter table public.quote_items add column if not exists note text;
