begin;

create schema post_private;
revoke all on schema post_private from public, anon, authenticated;

create function post_private.reserved_name(raw_name text) returns boolean
language sql immutable strict set search_path = '' as $$
  -- NFKD folds accents, full-width and styled letters. Fold common look-alikes
  -- before ignoring punctuation, separators, combining marks and invisible controls.
  with folded as (
    select translate(lower(normalize(raw_name, NFKD)),
      'аαдԁмιіıӏиηոпн', 'aaddmiiiiinnnn') as n
  ), skeleton as (
    select regexp_replace(translate(n,'4@!', 'aai'),
      U&'[[:space:][:punct:][:cntrl:]\0300-\036F\00AD\200B-\200F\202A-\202E\2060-\206F\FEFF]', '', 'g') as n from folded
  )
  select n ~ '^(argentinapost)?ad(m|rn)[i1l]n(istradora?|istrator)?(argentinapost|cuentaoficial|oficial|official)*[0-9]*$' from skeleton
$$;

create table public.post_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  bio text not null default '' check (length(bio) <= 600),
  avatar text not null default '' check (avatar in ('','Sol','Montaña','Ola','Luna','Hoja') or
    (length(avatar) <= 90000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  is_admin boolean not null default false,
  check (is_admin or not post_private.reserved_name(name))
);
create unique index post_one_admin on public.post_profiles(is_admin) where is_admin;
alter table public.post_profiles enable row level security;
revoke all on public.post_profiles from public, anon, authenticated;
grant select on public.post_profiles to anon, authenticated;
create policy read_profiles on public.post_profiles for select to anon, authenticated using (true);

insert into public.post_profiles(id,name)
select distinct on (author_id) author_id,
  case when post_private.reserved_name(author_name) then 'Autor' else author_name end
from public.post_publications order by author_id, published_at desc, id desc;
update public.post_publications p set author_name = f.name from public.post_profiles f
where p.author_id=f.id and post_private.reserved_name(p.author_name);

create table post_private.creator_keys (
  creator uuid primary key references public.post_profiles on delete cascade,
  digest bytea unique not null
);
create table post_private.creator_sessions (
  session_id uuid primary key references auth.users(id) on delete cascade,
  creator uuid not null references public.post_profiles on delete cascade
);
create function public.post_creator_id() returns uuid language sql stable security definer
set search_path = '' as $$
  select coalesce((select creator from post_private.creator_sessions where session_id=auth.uid()), auth.uid())
$$;

create function public.post_creator_ready() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from post_private.creator_keys where creator=public.post_creator_id())
$$;

create function public.post_save_profile(display_name text, description text, picture text, recovery_key text default null)
returns public.post_profiles language plpgsql security definer set search_path = '' as $$
declare creator uuid := public.post_creator_id(); result public.post_profiles;
begin
  if creator is null then raise exception 'Se necesita una sesión de autor'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  creator := public.post_creator_id();
  if not coalesce((select is_admin from public.post_profiles where id=creator),false)
     and post_private.reserved_name(display_name) then raise exception 'Nombre reservado para el administrador'; end if;
  update public.post_profiles set name=btrim(display_name), bio=description, avatar=picture
    where id=creator returning * into result;
  if not found then
    insert into public.post_profiles(id,name,bio,avatar) values(creator,btrim(display_name),description,picture)
      returning * into result;
  end if;
  if not exists(select from post_private.creator_keys k where k.creator=result.id) then
    if recovery_key is null or recovery_key !~ '^[0-9a-f]{64}$' then raise exception 'Se necesita un código de recuperación'; end if;
    insert into post_private.creator_keys values(creator,sha256(convert_to(recovery_key,'UTF8')));
  end if;
  if recovery_key is not null and not exists(select from post_private.creator_keys k
    where k.creator=result.id and k.digest=sha256(convert_to(recovery_key,'UTF8'))) then
    raise exception 'El perfil ya tiene un código de recuperación'; end if;
  return result;
end $$;

create function public.post_recover_creator(recovery_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Se necesita una sesión'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select creator into target from post_private.creator_keys where digest=sha256(convert_to(recovery_key,'UTF8'));
  if target is null then raise exception 'Código incorrecto'; end if;
  if public.post_creator_id()=target then return target; end if;
  if exists(select from public.post_profiles where id=auth.uid()) or
     exists(select from post_private.creator_sessions where session_id=auth.uid()) then
    raise exception 'Este navegador ya está vinculado a otro creador'; end if;
  insert into post_private.creator_sessions values(auth.uid(),target);
  return target;
end $$;

-- Use only in the project owner's SQL Editor, after checking the profile UUID.
create function post_private.designate_admin(creator_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.post_profiles set is_admin=true, name='Admin' where id=creator_id;
  if not found then raise exception 'El perfil todavía no existe'; end if;
end $$;

alter table public.post_publications alter author_id set default public.post_creator_id();
alter table public.post_publications add foreign key(author_id) references public.post_profiles(id);
alter policy publish_own on public.post_publications with check(author_id=(select public.post_creator_id()));
alter policy edit_own on public.post_publications using(author_id=(select public.post_creator_id()))
  with check(author_id=(select public.post_creator_id()));
alter policy remove_own on public.post_publications using(author_id=(select public.post_creator_id()));
create function post_private.sign_note() returns trigger language plpgsql security definer set search_path='' as $$
begin
  select name into new.author_name from public.post_profiles where id=new.author_id;
  if not found then raise exception 'Primero creá tu perfil de creador'; end if;
  return new;
end $$;
create trigger post_sign_note before insert or update on public.post_publications
for each row execute function post_private.sign_note();

create table post_private.likes (
  article uuid references public.post_publications(id) on delete cascade,
  voter bytea not null, primary key(article,voter)
);
create view public.post_reader as
select p.id,p.title,p.body,p.summary,p.category,p.topic,p.revision,p.published_at,p.author_id,
       f.name as author_name,f.is_admin,
       (select count(*) from post_private.likes l where l.article=p.id) as likes
from public.post_publications p join public.post_profiles f on f.id=p.author_id;
revoke all on public.post_reader from public, anon, authenticated;
grant select on public.post_reader to anon, authenticated;

create function public.post_set_like(article_id uuid, visitor_key text, liked boolean) returns bigint
language plpgsql security definer set search_path='' as $$
declare voter_hash bytea;
begin
  if visitor_key is null or visitor_key !~ '^[0-9a-f]{64}$' or liked is null then
    raise exception 'Voto inválido'; end if;
  perform 1 from public.post_publications where id=article_id for update;
  if not found then raise exception 'La nota fue retirada'; end if;
  voter_hash := sha256(convert_to(visitor_key,'UTF8'));
  if liked then insert into post_private.likes values(article_id,voter_hash) on conflict do nothing;
  else delete from post_private.likes where article=article_id and voter=voter_hash; end if;
  return (select count(*) from post_private.likes where article=article_id);
end $$;
revoke all on all functions in schema post_private from public, anon, authenticated;
revoke all on all tables in schema post_private from public, anon, authenticated;
revoke all on function public.post_creator_id(), public.post_creator_ready(), public.post_save_profile(text,text,text,text),
  public.post_recover_creator(text), public.post_set_like(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.post_creator_id(),public.post_creator_ready(),public.post_save_profile(text,text,text,text),
  public.post_recover_creator(text) to authenticated;
grant execute on function public.post_set_like(uuid,text,boolean) to anon, authenticated;
commit;
