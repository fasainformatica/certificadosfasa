-- Validity is a fact of the date, not of the renewal follow-up: refresh every certificate,
-- including the ones out of the follow-up (sem_retorno, renovou_externo, nao_renovar, cliente_inativo).
create or replace function public.refresh_certificado_statuses(
  p_dias_aviso int[] default array[30,15,7],
  p_today date default current_date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  warning_days integer;
  affected integer;
begin
  select coalesce(max(day_value), 30)
  into warning_days
  from unnest(coalesce(p_dias_aviso, array[30,15,7])) as day_value
  where day_value > 0;

  warning_days := coalesce(warning_days, 30);

  update public.certificados c
  set status = case
      when c.data_vencimento < p_today then 'vencido'::public.certificado_status
      when c.data_vencimento <= p_today + warning_days then 'vencendo'::public.certificado_status
      else 'ativo'::public.certificado_status
    end
  where c.status <> 'invalido'::public.certificado_status
    and c.status is distinct from case
      when c.data_vencimento < p_today then 'vencido'::public.certificado_status
      when c.data_vencimento <= p_today + warning_days then 'vencendo'::public.certificado_status
      else 'ativo'::public.certificado_status
    end;

  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke all on function public.refresh_certificado_statuses(int[], date) from public, anon, authenticated;
grant execute on function public.refresh_certificado_statuses(int[], date) to service_role;

-- Fix the rows that are already stale, using the configured warning days and timezone.
select public.refresh_certificado_statuses(
  coalesce((select dias_aviso_vencimento from public.notification_settings where id = '00000000-0000-0000-0000-000000000001'::uuid), array[30,15,7]),
  (now() at time zone coalesce((select timezone from public.notification_settings where id = '00000000-0000-0000-0000-000000000001'::uuid), 'America/Sao_Paulo'))::date
);
