create or replace function private.confirm_email_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is null then
    new.email_confirmed_at = now();
  end if;
  return new;
end;
$$;

revoke all on function private.confirm_email_on_signup() from public, anon, authenticated;
grant execute on function private.confirm_email_on_signup() to supabase_auth_admin;

drop trigger if exists confirm_email_on_signup on auth.users;

create trigger confirm_email_on_signup
  before insert on auth.users
  for each row execute function private.confirm_email_on_signup();
