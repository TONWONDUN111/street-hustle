-- $500K email bonus: one per player and one per email address. Shares its "once" with promo code SHG500K.
create table public.sh_emails(
  email_key text primary key,          -- normalised, blocks +tag / gmail-dot repeats
  email text not null,
  pid uuid not null unique,
  cash bigint not null,
  source text not null default 'game',
  unsubscribed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.sh_emails enable row level security;
revoke all on public.sh_emails from public, anon, authenticated;

-- returns cash paid, 0 = player already got the bonus, -1 = bad request, -2 = bad email, -3 = email already used
create function public.sh_claim_email(p_id uuid, p_secret text, p_email text)
returns bigint language plpgsql security definer set search_path to '' as $$
declare e text := lower(btrim(coalesce(p_email,''))); u text; d text; k text; h text; amt constant bigint := 500000;
begin
  if p_id is null or length(coalesce(p_secret,'')) < 20 then return -1; end if;
  if length(e) > 254 or e !~ '^[a-z0-9._%+-]{1,64}@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$' or e ~ '\.\.' then return -2; end if;
  select secret_hash into h from public.sh_players where id = p_id;
  if found and h <> public.sh_hash(p_secret) then return -1; end if;
  u := split_part(split_part(e,'@',1),'+',1); d := split_part(e,'@',2);
  if d in ('gmail.com','googlemail.com') then u := replace(u,'.',''); d := 'gmail.com'; end if;
  if u = '' then return -2; end if;
  k := u || '@' || d;
  if exists(select 1 from public.sh_emails where pid = p_id)
     or exists(select 1 from public.sh_promo_uses where code = 'SHG500K' and pid = p_id) then return 0; end if;
  if exists(select 1 from public.sh_emails where email_key = k) then return -3; end if;
  begin
    insert into public.sh_emails(email_key,email,pid,cash) values (k,e,p_id,amt);
    insert into public.sh_promo_uses(code,pid) values ('SHG500K',p_id);
  exception when unique_violation then return 0;
  end;
  return amt;
end $$;
revoke all on function public.sh_claim_email(uuid,text,text) from public;
grant execute on function public.sh_claim_email(uuid,text,text) to anon, authenticated;
