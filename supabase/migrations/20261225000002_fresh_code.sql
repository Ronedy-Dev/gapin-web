-- Supprimer son compte exige un code saisi depuis moins de 10 minutes : la base le lit dans le jeton
-- (revendication « amr » posée par Supabase Auth), même si la fonction est appelée sans passer par le site.
create or replace function private.close_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if exists (select 1 from private.seller_private sp join public.sellers s on s.id = sp.seller_id
      where sp.user_id = uid and s.deleted_at is null) then perform private.fail('shop_open'); end if;
  if exists (select 1 from private.staff where user_id = uid) then perform private.fail('not_allowed'); end if;
  if not exists (select 1 from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]'::jsonb)) a
      where a ->> 'method' = 'otp' and (a ->> 'timestamp')::numeric > extract(epoch from now()) - 600)
    then perform private.fail('code_required'); end if;
  update public.profiles set deleted_at = now() where id = uid and deleted_at is null and status = 'active';
  if not found then perform private.fail('not_allowed'); end if;
  delete from auth.sessions where user_id = uid;
end $$;
