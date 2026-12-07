-- Prueba transaccional para psql, en una base de desarrollo con el esquema instalado.
-- Los usuarios de prueba y la publicación se descartan al terminar.
\set ON_ERROR_STOP on
begin;
select gen_random_uuid() as author, gen_random_uuid() as other, gen_random_uuid() as note \gset
insert into auth.users (id) values (:'author'), (:'other');
select set_config('request.jwt.claim.sub', :'author', true);
set local role authenticated;
select public.post_save_profile('Luz','','',repeat('a',64));
insert into public.post_publications (id,author_name,title,summary,category,topic,body)
values (:'note','Luz','Escuela','Una nota de prueba','educacion','Escuela',
'{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Comenzaron las clases."}]}]}');
select set_config('post_test.note', :'note', true);
set local role anon;
do $$
begin
  if not exists (select from public.post_publications where id = current_setting('post_test.note')::uuid)
    then raise exception 'El lector no ve la publicación'; end if;
  if has_any_column_privilege(current_user,'public.post_publications','INSERT,UPDATE')
    or has_table_privilege(current_user,'public.post_publications','DELETE,TRUNCATE')
    then raise exception 'El lector tiene permisos de escritura'; end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'other', true);
do $$
declare note_id uuid := current_setting('post_test.note')::uuid;
begin
  update public.post_publications set title = 'Otro usuario' where id = note_id;
  if found then raise exception 'Se modificó una nota ajena'; end if;
  delete from public.post_publications where id = note_id;
  if found then raise exception 'Se retiró una nota ajena'; end if;
  if has_column_privilege(current_user,'public.post_publications','author_id','INSERT,UPDATE')
    then raise exception 'El cliente puede elegir al propietario'; end if;
end;
$$;
select set_config('request.jwt.claim.sub', :'author', true);
do $$
declare note_id uuid := current_setting('post_test.note')::uuid;
begin
  update public.post_publications set title = 'Corrección' where id = note_id and revision = 1;
  if not found then raise exception 'El autor no pudo corregir'; end if;
  update public.post_publications set title = 'Versión anterior' where id = note_id and revision = 1;
  if found then raise exception 'Se sobrescribió una revisión más reciente'; end if;
  delete from public.post_publications where id = note_id and revision = 2;
  if not found then raise exception 'El autor no pudo retirar'; end if;
end;
$$;
set local role anon;
do $$
begin
  if exists (select from public.post_publications where id = current_setting('post_test.note')::uuid)
    then raise exception 'La nota retirada sigue visible'; end if;
end;
$$;
rollback;
