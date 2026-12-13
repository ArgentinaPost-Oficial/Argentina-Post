begin;
-- Ejecutar desde el SQL Editor del propietario. El ID se toma de Mi perfil.
create or replace function post_private.designate_admin(creator_id uuid) returns void
language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(395312788);
  if exists(select from public.post_profiles where is_admin) then
    raise exception 'Ya existe una cuenta oficial';
  end if;
  if not exists(select from post_private.creator_keys where creator=creator_id)
    or exists(select from public.post_publications where author_id=creator_id)
    or exists(select from post_private.creator_sessions where creator=creator_id) then
    raise exception 'Usá una cuenta nueva, sin publicaciones ni sesiones recuperadas';
  end if;
  update public.post_profiles set is_admin=true,name='Admin' where id=creator_id;
  if not found then raise exception 'Perfil inexistente'; end if;
end $$;
revoke all on function post_private.designate_admin(uuid) from public,anon,authenticated;
create function post_private.rotate_admin(creator_id uuid, new_digest bytea) returns void
language plpgsql set search_path='' as $$
begin
  if not exists(select from public.post_profiles where id=creator_id and is_admin) then
    raise exception 'Cuenta incorrecta';
  end if;
  delete from post_private.creator_sessions where creator=creator_id;
  if new_digest is null or octet_length(new_digest)<>32 then raise exception 'Hash inválido'; end if;
  update post_private.creator_keys set digest=new_digest where creator=creator_id;
  if not found then raise exception 'Sin clave'; end if;
end $$;
revoke all on function post_private.rotate_admin(uuid,bytea) from public,anon,authenticated;
create index if not exists post_category_recent on public.post_publications(category,published_at desc,id desc);
create index if not exists post_author_recent on public.post_publications(author_id,published_at desc,id desc);
commit;
