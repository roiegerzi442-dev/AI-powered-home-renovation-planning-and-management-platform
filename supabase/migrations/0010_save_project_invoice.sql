-- Save a confirmed invoice and its lines atomically. Existing RLS remains in force.
create or replace function public.save_project_invoice(
  p_project_id uuid, p_invoice_id uuid, p_vat_included boolean, p_lines jsonb
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  inserted_id uuid;
begin
  if not public.is_project_owner(p_project_id) then
    raise exception 'project access denied' using errcode = '42501';
  end if;

  if p_lines is null or pg_catalog.jsonb_typeof(p_lines) <> 'array' then
    raise exception 'invoice lines must be an array' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_lines) = 0 or exists (
    select 1 from pg_catalog.jsonb_to_recordset(p_lines)
      as line(description text, boq_key text, amount_agorot bigint)
    where line.description is null or pg_catalog.btrim(line.description) = ''
      or line.amount_agorot is null or line.amount_agorot <= 0
  ) then
    raise exception 'invoice requires valid positive lines' using errcode = '22023';
  end if;

  insert into public.invoices (id, project_id, vat_included, confirmed)
  values (p_invoice_id, p_project_id, p_vat_included, true)
  on conflict (id) do nothing returning id into inserted_id;

  if inserted_id is null then
    if not exists (select 1 from public.invoices where id = p_invoice_id and project_id = p_project_id and confirmed) then
      raise exception 'invoice id already in use' using errcode = '23505';
    end if;
    return;
  end if;

  insert into public.invoice_items (invoice_id, description, boq_key, amount_agorot)
  select inserted_id, line.description, line.boq_key, line.amount_agorot
  from pg_catalog.jsonb_to_recordset(p_lines) as line(description text, boq_key text, amount_agorot bigint);
end;
$$;

revoke execute on function public.save_project_invoice(uuid, uuid, boolean, jsonb) from public, anon;
grant execute on function public.save_project_invoice(uuid, uuid, boolean, jsonb) to authenticated;
