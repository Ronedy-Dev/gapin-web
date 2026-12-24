-- Gapin : « Mot de passe oublié ? » de l'équipe. Le changement est laissé au journal, au nom du membre.
-- Appelée avec la session de récupération, après le code de l'application (aal2).
create function private.log_my_password_reset() returns void
language plpgsql security definer set search_path = '' as $$
declare me private.staff;
begin
  select * into me from private.staff where user_id = (select auth.uid()) and status = 'active';
  if not found or auth.jwt() ->> 'aal' is distinct from 'aal2' then perform private.fail('not_allowed'); end if;
  perform private.log_action('staff.password_reset', 'staff', me.user_id, null);
end $$;
create function public.log_my_password_reset() returns void
language sql set search_path = '' as $$ select private.log_my_password_reset() $$;

revoke all on function private.log_my_password_reset() from public, anon, authenticated, service_role;
revoke all on function public.log_my_password_reset() from public, anon, authenticated, service_role;
grant execute on function private.log_my_password_reset(), public.log_my_password_reset() to authenticated;
