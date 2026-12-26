-- Gapin : les réglages sont réservés au super admin (un changement peut fermer des boutiques ou couper des connexions),
-- et la liste des comptes d'essai devient modifiable depuis le back-office, avec la même trace au journal.
create or replace function private.get_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super() then perform private.fail('not_allowed'); end if;
  return (select jsonb_object_agg(key, value) from private.platform_settings);
end $$;

create or replace function private.update_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare old jsonb;
begin
  if not private.is_super() then perform private.fail('not_allowed'); end if;
  if p_key = 'test_accounts' and jsonb_typeof(p_value) = 'array' then
    if jsonb_array_length(p_value) > 20 or exists (select 1 from jsonb_array_elements(p_value) e
         where jsonb_typeof(e) <> 'string' or (e #>> '{}') <> lower(e #>> '{}') or length(e #>> '{}') > 254
            or (e #>> '{}') !~ '^[^@[:space:]]+@[^@[:space:]]+$') then
      perform private.fail('invalid_data'); end if;
  elsif not coalesce(case
      when p_key = 'maintenance_mode' then jsonb_typeof(p_value) = 'boolean'
      when p_key = 'identity_purge_days' then jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric between 1 and 90
      when p_key in ('verification_delay_hours','cost_alert_monthly') then jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric > 0
      when p_key = 'code_channels' then jsonb_typeof(p_value) = 'array' and jsonb_array_length(p_value) between 1 and 3
        and p_value <@ '["whatsapp","sms","email"]'
      when p_key in ('terms_version','seller_rules_version','identity_consent_version') then
        jsonb_typeof(p_value) = 'string' and length(p_value #>> '{}') between 1 and 30
      when p_key = 'phase2_thresholds' then jsonb_typeof(p_value) = 'object' end, false) then perform private.fail('invalid_data'); end if;
  select value into old from private.platform_settings where key = p_key for update;
  update private.platform_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform private.log_action('setting.update', 'setting', null, null, jsonb_build_object('key', p_key, 'from', old, 'to', p_value));
end $$;
