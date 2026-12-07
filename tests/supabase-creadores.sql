\set ON_ERROR_STOP on
begin;
select gen_random_uuid() as author, gen_random_uuid() as other, gen_random_uuid() as device, gen_random_uuid() as note \gset
insert into auth.users(id) values(:'author'),(:'other'),(:'device');
select set_config('request.jwt.claim.sub',:'author',true),set_config('test.article',:'note',true);
set local role authenticated;
select public.post_save_profile('Ana','','Sol',repeat('a',64));
insert into public.post_publications(id,title,summary,category,topic,body,author_name) values
(:'note','Texto','Bajada','historia','Memoria','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Texto."}]}]}','Admin');
do $$ begin
 if (select author_name from public.post_publications where id=current_setting('test.article')::uuid)<>'Ana' then raise exception 'Firma ajena aceptada'; end if;
end $$;
select set_config('request.jwt.claim.sub',:'other',true);
do $$
declare variant text;
begin
 foreach variant in array array['Admin','a.D.M-i_N','Ádmín','ＡＤＭＩＮ','4dm1n','Аԁмιո','Admin Argentina Post'] loop
  begin perform public.post_save_profile(variant,'','',repeat('b',64));
   raise exception using message='Nombre reservado aceptado',errcode='XX000';
  exception when raise_exception then
   if sqlerrm<>'Nombre reservado para el administrador' then raise; end if;
  end;
 end loop;
 if has_schema_privilege(current_user,'post_private','usage')
 or has_any_column_privilege(current_user,'public.post_profiles','update') then raise exception 'Perfil modificable directamente'; end if;
end $$;
select public.post_save_profile('Ana','','',repeat('b',64));
reset role;
select post_private.designate_admin(:'author');
set local role anon;
do $$ declare n uuid:=current_setting('test.article')::uuid; key text:=repeat('a',64); begin
 if (select is_admin and author_name='Admin' from public.post_reader where id=n) is not true then raise exception 'Falta insignia'; end if;
 if public.post_set_like(n,key,true)<>1 then raise exception 'Voto no contado'; end if;
 if public.post_set_like(n,key,true)<>1 then raise exception 'Voto duplicado'; end if;
 if public.post_set_like(n,repeat('b',64),true)<>2 then raise exception 'Segundo lector'; end if;
 if public.post_set_like(n,key,false)<>1 then raise exception 'No se retiró voto'; end if;
 if (select revision from public.post_reader where id=n)<>1 then raise exception 'El voto modificó la revisión'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',:'device',true);
select public.post_recover_creator(repeat('a',64));
do $$ declare n uuid:=current_setting('test.article')::uuid; begin
 update public.post_publications set title='Corrección' where id=n and revision=1;
 if not found then raise exception 'No se recuperó la autoría'; end if;
 if (select likes from public.post_reader where id=n)<>1 then raise exception 'La corrección perdió los likes'; end if;
 delete from public.post_publications where id=n and revision=2;
 if not found then raise exception 'No se pudo retirar la nota propia'; end if;
end $$;
reset role;
do $$ begin if exists(select from post_private.likes where article=current_setting('test.article')::uuid) then raise exception 'Voto huérfano'; end if; end $$;
rollback;
