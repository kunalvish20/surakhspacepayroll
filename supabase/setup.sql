-- Surakshape: the ONE database file. Paste into Supabase > SQL Editor and press Run.
-- Works on a new project and on an existing one. Safe to run again; it never deletes payments.
--
-- BEFORE RUNNING: replace the three CHANGE_ME passwords just below.
-- Never commit real passwords. Keep your filled copy as supabase/setup.local.sql (git-ignored).
begin;

-- LOGIN PASSWORDS (8+ characters). To change one later, edit it here and run this file again.
select set_config('setup.principal', 'CHANGE_ME', true),
       set_config('setup.teacher',   'CHANGE_ME', true),
       set_config('setup.student',   'CHANGE_ME', true);

do $$ declare r text; begin
 foreach r in array array['principal','teacher','student'] loop
  if current_setting('setup.'||r)='CHANGE_ME' or length(current_setting('setup.'||r))<8 then
   raise exception 'Set the % password (8+ characters) at the top of this file first.', r;
  end if;
 end loop;
end $$;

create extension if not exists pgcrypto with schema extensions;

-- 1. TABLES -------------------------------------------------------------------
-- All money is integer paise. Commission is basis points (300 = 3%).
create table if not exists public.branches (
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name)) between 1 and 120),
 mobile text not null default '', bank text not null default '',
 account_last4 text not null default '' check(account_last4 ~ '^([0-9]{4})?$'), upi text not null default '',
 commission_bps integer not null default 300 check(commission_bps between 0 and 10000),
 active boolean not null default true, created_at timestamptz not null default now()
);
alter table public.branches add column if not exists account_no text not null default '';
alter table public.branches drop constraint if exists branches_account_no_check;
alter table public.branches add constraint branches_account_no_check check(account_no ~ '^([0-9]{6,18})?$');

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete restrict, role text not null, display_name text not null,
 username text, active boolean not null default true, branch_id uuid references public.branches(id)
);
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists active boolean not null default true;
update public.profiles p set username=lower(split_part(u.email,'@',1)) from auth.users u where u.id=p.id and p.username is null;
alter table public.profiles alter column username set not null;
-- Replace every older check on profiles with the current rules.
do $$ declare c record; begin
 for c in select conname from pg_constraint where conrelid='public.profiles'::regclass and contype='c' loop
  execute format('alter table public.profiles drop constraint %I', c.conname);
 end loop;
end $$;
alter table public.profiles
 add constraint profiles_role_check check(role in ('admin','principal','teacher','student')),
 add constraint profiles_branch_check check(role in ('admin','principal') or branch_id is not null),
 add constraint profiles_username_check check(username ~ '^[a-z][a-z0-9._-]{2,31}$');
create unique index if not exists profiles_username_unique on public.profiles(username);

create table if not exists public.payments (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null references public.branches(id),
 student_id uuid references public.profiles(id), kind text not null check(kind in ('payin','payout')),
 amount_paise bigint not null check(amount_paise between 1 and 999999999999),
 commission_bps integer not null default 0 check(commission_bps between 0 and 10000),
 reference text not null check(length(trim(reference)) between 1 and 120), payer_name text not null default '',
 vpa text not null default '', remark text not null default '', status text not null check(status in ('recorded','pending','void')),
 entry_at timestamptz not null, created_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now(), created_at timestamptz not null default now(),
 check(kind='payout' or commission_bps=0), check(kind='payin' or student_id is null)
);
create table if not exists public.audit_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid not null references public.profiles(id),
 action text not null, entity text not null, before_data jsonb, after_data jsonb, created_at timestamptz not null default now()
);

create unique index if not exists payments_reference_unique on public.payments(branch_id,kind,lower(reference));
create index if not exists payments_recent on public.payments(entry_at desc,id);
create index if not exists payments_branch_date on public.payments(branch_id,entry_at desc,id);
create index if not exists payments_student_date on public.payments(student_id,entry_at desc);
create index if not exists payments_created_by on public.payments(created_by);
create index if not exists profiles_branch on public.profiles(branch_id);
create index if not exists audit_recent on public.audit_logs(created_at desc);
create index if not exists audit_actor on public.audit_logs(actor_id);

-- 2. READ SECURITY: browsers can never write to a table directly ----------------
alter table public.profiles enable row level security;
alter table public.branches enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;
revoke all on public.profiles, public.branches, public.payments, public.audit_logs from public, anon, authenticated;
grant select on public.profiles, public.payments to authenticated;
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for select to authenticated using(id=(select auth.uid()));
drop policy if exists payment_read on public.payments;
create policy payment_read on public.payments for select to authenticated using(exists(
 select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and (p.role in ('admin','principal')
  or (p.branch_id=payments.branch_id and (p.role='teacher' or (p.role='student' and payments.student_id=p.id and payments.kind='payin'))))));

-- 3. FUNCTIONS: each one checks the signed-in user's role itself ----------------
drop function if exists public.dashboard_branches();
drop function if exists public.dashboard_students();
drop function if exists public.dashboard_audit();
drop function if exists public.dashboard_entries(uuid,text,bigint,text,timestamptz,timestamptz,integer,integer);
drop function if exists public.save_branch(uuid,text,text,text,text,text,integer,boolean);
drop function if exists public.save_payment(uuid,uuid,text,bigint,text,text,text,text,uuid,text,integer,timestamptz);
drop function if exists public.delete_payment(uuid);
drop function if exists public.delete_branch(uuid);

create function public.dashboard_branches() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.profiles; result jsonb; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active then raise exception 'Access denied'; end if;
 select coalesce(jsonb_agg(case when p.role='student' then jsonb_build_object('id',b.id,'name',b.name,'active',b.active) else to_jsonb(b) end order by b.name),'[]'::jsonb)
  into result from public.branches b where p.role in ('admin','principal') or b.id=p.branch_id;
 return result;
end $$;

create function public.dashboard_students() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.profiles; result jsonb; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active then raise exception 'Access denied'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'display_name',s.display_name,'branch_id',s.branch_id) order by s.display_name),'[]'::jsonb)
  into result from public.profiles s where s.role='student' and s.active and (p.role in ('admin','principal') or (p.role='teacher' and p.branch_id=s.branch_id));
 return result;
end $$;

create function public.dashboard_audit() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.profiles; result jsonb; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active then raise exception 'Access denied'; end if;
 if p.role not in ('admin','principal') then return '[]'::jsonb; end if;
 select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into result
  from (select l.*,u.display_name actor from public.audit_logs l join public.profiles u on u.id=l.actor_id order by l.created_at desc limit 100) a;
 return result;
end $$;

create function public.dashboard_entries(p_branch uuid default null,p_kind text default null,p_amount bigint default null,p_reference text default null,p_from timestamptz default null,p_to timestamptz default null,p_limit integer default 10,p_offset integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.profiles; result jsonb; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active then raise exception 'Access denied'; end if;
 if p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset<0 then raise exception 'Invalid pagination'; end if;
 with filtered as not materialized (
  select e.* from public.payments e
  where (p.role in ('admin','principal') or (e.branch_id=p.branch_id and (p.role='teacher' or (p.role='student' and e.student_id=p.id and e.kind='payin'))))
   and (p_branch is null or e.branch_id=p_branch) and (p_kind is null or e.kind=p_kind) and (p_amount is null or e.amount_paise=p_amount)
   and (p_reference is null or strpos(lower(e.reference),lower(p_reference))>0)
   and (p_from is null or e.entry_at>=p_from) and (p_to is null or e.entry_at<p_to)),
 totals as (select count(*) n,
   coalesce(sum(amount_paise) filter(where kind='payin' and status='recorded'),0) incoming,
   coalesce(sum(amount_paise) filter(where kind='payout' and status='recorded'),0) outgoing,
   coalesce(sum((amount_paise*commission_bps+5000)/10000) filter(where kind='payout' and status='recorded'),0) commission,
   count(*) filter(where kind='payin' and status='recorded') incount,
   count(*) filter(where kind='payout' and status='recorded') outcount from filtered),
 page as (select * from filtered order by entry_at desc,id limit p_limit offset p_offset)
 select jsonb_build_object('count',t.n,
   'summary',jsonb_build_object('in',t.incoming,'out',t.outgoing,'fee',t.commission,'net',t.outgoing-t.commission,'balance',t.incoming-t.outgoing,'inCount',t.incount,'outCount',t.outcount),
   'rows',coalesce((select jsonb_agg(to_jsonb(page) order by entry_at desc,id) from page),'[]'::jsonb)) into result from totals t;
 return result;
end $$;

-- Principal (and Admin): add or edit a branch and its default commission.
create function public.save_branch(p_id uuid,p_name text,p_mobile text,p_bank text,p_account text,p_upi text,p_commission integer,p_active boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.profiles; oldrow public.branches; newrow public.branches; acc text:=coalesce(trim(p_account),''); l4 text; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active or p.role not in ('admin','principal') then raise exception 'Access denied'; end if;
 if length(coalesce(p_mobile,''))>120 or length(coalesce(p_bank,''))>120 or length(coalesce(p_upi,''))>120 then raise exception 'Branch field too long'; end if;
 if acc !~ '^([0-9]{6,18})?$' then raise exception 'Account number must be 6 to 18 digits'; end if;
 if p_id is null then
  insert into public.branches(name,mobile,bank,account_no,account_last4,upi,commission_bps,active)
   values(trim(p_name),coalesce(p_mobile,''),coalesce(p_bank,''),acc,right(acc,4),coalesce(p_upi,''),p_commission,p_active) returning * into newrow;
 else
  select * into oldrow from public.branches where id=p_id for update;
  if oldrow.id is null then raise exception 'Branch not found'; end if;
  -- Older branches only stored four digits; keep them until a full number is entered.
  l4=case when acc='' and oldrow.account_no='' then oldrow.account_last4 else right(acc,4) end;
  update public.branches set name=trim(p_name),mobile=coalesce(p_mobile,''),bank=coalesce(p_bank,''),account_no=acc,account_last4=l4,upi=coalesce(p_upi,''),commission_bps=p_commission,active=p_active where id=p_id returning * into newrow;
 end if;
 insert into public.audit_logs(actor_id,action,entity,before_data,after_data) values(p.id,case when p_id is null then 'branch.created' else 'branch.updated' end,newrow.name,to_jsonb(oldrow),to_jsonb(newrow));
 return newrow.id;
end $$;

-- Principal (and Admin): add and edit. Teacher: add only, own branch, fixed commission. Student: refused.
create function public.save_payment(p_id uuid,p_branch uuid,p_kind text,p_amount bigint,p_reference text,p_payer text,p_vpa text,p_remark text,p_student uuid,p_status text,p_commission integer,p_entry_at timestamptz) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.profiles; b public.branches; oldrow public.payments; newrow public.payments; c integer; bal numeric; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active or p.role not in ('admin','principal','teacher') then raise exception 'Access denied'; end if;
 if p.role='teacher' and (p_id is not null or p_branch is distinct from p.branch_id or p_status is distinct from 'recorded') then raise exception 'Teacher may only record new pay-ins and payouts for assigned branch'; end if;
 if length(coalesce(p_payer,''))>120 or length(coalesce(p_vpa,''))>120 or length(coalesce(p_remark,''))>1000 then raise exception 'Payment field too long'; end if;
 if p_kind is null or p_kind not in ('payin','payout') or p_status is null or p_status not in ('recorded','pending','void') or p_amount is null or p_amount not between 1 and 999999999999 or p_entry_at is null then raise exception 'Invalid payment data'; end if;
 -- The branch row lock serializes all changes, preventing concurrent overspending.
 select * into b from public.branches where id=p_branch for update;
 if b.id is null or (not b.active and p_id is null) then raise exception 'Branch not available'; end if;
 if p_id is not null then
  select * into oldrow from public.payments where id=p_id for update;
  if oldrow.id is null or oldrow.branch_id<>p_branch or oldrow.kind<>p_kind then raise exception 'Cannot move or change payment type'; end if;
 end if;
 if p_student is not null and (p_kind<>'payin' or not exists(select 1 from public.profiles s where s.id=p_student and s.role='student' and s.active and s.branch_id=p_branch)) then raise exception 'Invalid student assignment'; end if;
 c=case when p_kind='payin' then 0 when p.role='teacher' then b.commission_bps else coalesce(p_commission,b.commission_bps) end;
 if c not between 0 and 10000 then raise exception 'Invalid commission'; end if;
 select coalesce(sum(case when kind='payin' then amount_paise else -amount_paise end),0) into bal from public.payments where branch_id=p_branch and status='recorded' and id is distinct from p_id;
 if p_status='recorded' then bal=bal+case when p_kind='payin' then p_amount else -p_amount end; end if;
 if bal<0 then raise exception 'Insufficient recorded branch balance'; end if;
 if p_id is null then
  insert into public.payments(branch_id,student_id,kind,amount_paise,commission_bps,reference,payer_name,vpa,remark,status,entry_at,created_by)
   values(p_branch,p_student,p_kind,p_amount,c,trim(p_reference),coalesce(p_payer,''),coalesce(p_vpa,''),coalesce(p_remark,''),p_status,p_entry_at,p.id) returning * into newrow;
 else
  update public.payments set student_id=p_student,amount_paise=p_amount,commission_bps=c,reference=trim(p_reference),payer_name=coalesce(p_payer,''),vpa=coalesce(p_vpa,''),remark=coalesce(p_remark,''),status=p_status,entry_at=p_entry_at,updated_at=now() where id=p_id returning * into newrow;
 end if;
 insert into public.audit_logs(actor_id,action,entity,before_data,after_data) values(p.id,case when p_id is null then 'payment.created' else 'payment.updated' end,newrow.reference,to_jsonb(oldrow),to_jsonb(newrow));
 return newrow.id;
end $$;

-- Delete: Principal (and Admin) only. The audit log keeps a copy.
create function public.delete_payment(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.profiles; oldrow public.payments; bal numeric; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active or p.role not in ('admin','principal') then raise exception 'Access denied'; end if;
 select * into oldrow from public.payments where id=p_id;
 if oldrow.id is null then raise exception 'Payment not found'; end if;
 perform 1 from public.branches where id=oldrow.branch_id for update;
 select * into oldrow from public.payments where id=p_id for update;
 if oldrow.id is null then raise exception 'Payment not found'; end if;
 select coalesce(sum(case when kind='payin' then amount_paise else -amount_paise end),0) into bal from public.payments where branch_id=oldrow.branch_id and status='recorded' and id<>p_id;
 if bal<0 then raise exception 'Cannot delete payment: branch balance would be negative'; end if;
 delete from public.payments where id=p_id;
 insert into public.audit_logs(actor_id,action,entity,before_data,after_data) values(p.id,'payment.deleted',oldrow.reference,to_jsonb(oldrow),null);
end $$;

create function public.delete_branch(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.profiles; oldrow public.branches; begin
 select * into p from public.profiles where id=auth.uid();
 if p.id is null or not p.active or p.role not in ('admin','principal') then raise exception 'Access denied'; end if;
 select * into oldrow from public.branches where id=p_id for update;
 if oldrow.id is null then raise exception 'Branch not found'; end if;
 if exists(select 1 from public.payments where branch_id=p_id) or exists(select 1 from public.profiles where branch_id=p_id) then raise exception 'Branch has payments or assigned users; deactivate it instead'; end if;
 delete from public.branches where id=p_id;
 insert into public.audit_logs(actor_id,action,entity,before_data,after_data) values(p.id,'branch.deleted',oldrow.name,to_jsonb(oldrow),null);
end $$;

do $$ declare f text; begin
 foreach f in array array['dashboard_branches()','dashboard_students()','dashboard_audit()',
  'dashboard_entries(uuid,text,bigint,text,timestamptz,timestamptz,integer,integer)',
  'save_branch(uuid,text,text,text,text,text,integer,boolean)',
  'save_payment(uuid,uuid,text,bigint,text,text,text,text,uuid,text,integer,timestamptz)',
  'delete_payment(uuid)','delete_branch(uuid)'] loop
  execute 'revoke all on function public.'||f||' from public, anon, authenticated';
  execute 'grant execute on function public.'||f||' to authenticated';
 end loop;
end $$;

-- 4. LIVE UPDATES --------------------------------------------------------------
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
  and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='payments') then
  alter publication supabase_realtime add table public.payments;
 end if;
end $$;

-- 5. ACCOUNTS: creates the three logins, or resets their password if they exist -
insert into public.branches(name,commission_bps) select 'Main Branch',300 where not exists(select 1 from public.branches);

do $$
declare
 login_domain constant text := 'paydesk.example'; -- must match VITE_LOGIN_DOMAIN
 a record; uid uuid; old_role text; first_branch uuid; mail text;
begin
 select id into first_branch from public.branches order by active desc, created_at, id limit 1;
 for a in select r as username, r as role, initcap(r) as display_name, current_setting('setup.'||r) as password
  from unnest(array['principal','teacher','student']) r loop
  mail := a.username||'@'||login_domain; uid := null; old_role := null;
  select id,role into uid,old_role from public.profiles where username=a.username;
  if uid is null then
   select u.id,p.role into uid,old_role from auth.users u left join public.profiles p on p.id=u.id where lower(u.email)=mail limit 1;
  end if;
  if old_role is not null and old_role<>a.role then
   raise exception 'Account % already exists with role %. Change it by hand first.', a.username, old_role;
  end if;

  if exists(select 1 from auth.users u where lower(u.email)=mail and u.id is distinct from uid) then
   raise exception 'Two sign-in users exist for %. Delete the unused one in Authentication > Users, then run again.', a.username;
  end if;

  if uid is null then
   uid := gen_random_uuid();
   insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',mail,extensions.crypt(a.password,extensions.gen_salt('bf',10)),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
  else
   update auth.users set email=mail,encrypted_password=extensions.crypt(a.password,extensions.gen_salt('bf',10)),
    email_confirmed_at=coalesce(email_confirmed_at,now()),banned_until=null,updated_at=now() where id=uid;
   delete from auth.sessions where user_id=uid; -- old password, old sessions: sign in again
  end if;

  update auth.identities set identity_data=identity_data||jsonb_build_object('email',mail),updated_at=now() where user_id=uid and provider='email';
  if not found then
   insert into auth.identities(id,provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
    values(gen_random_uuid(),uid::text,uid,jsonb_build_object('sub',uid::text,'email',mail,'email_verified',true),'email',now(),now(),now());
  end if;

  insert into public.profiles(id,role,display_name,username,active,branch_id)
   values(uid,a.role,a.display_name,a.username,true,case when a.role='principal' then null else first_branch end)
   on conflict(id) do update set username=excluded.username,active=true,branch_id=coalesce(public.profiles.branch_id,excluded.branch_id);
 end loop;
end $$;

commit;

-- Tell the API about the new functions at once.
notify pgrst, 'reload schema';

-- Success: principal, teacher and student are listed below, each with login_ready = true.
select p.username,p.role,coalesce(b.name,'All branches') as branch,
       (p.active and u.email_confirmed_at is not null and u.encrypted_password<>'') as login_ready
from public.profiles p join auth.users u on u.id=p.id left join public.branches b on b.id=p.branch_id order by p.role,p.username;
