-- Primera instalación en Supabase. Solo almacena las copias publicadas.
begin;

create table public.post_topics (
  category text not null,
  topic text not null,
  primary key (category, topic)
);

insert into public.post_topics (category, topic) values
  ('educacion', 'Universidad'), ('educacion', 'Escuela'), ('educacion', 'Aprendizaje'),
  ('economia-y-finanzas', 'Economía'), ('economia-y-finanzas', 'Finanzas personales'), ('economia-y-finanzas', 'Producción'),
  ('literatura', 'Libros'), ('literatura', 'Poesía'), ('literatura', 'Ensayo'),
  ('ciencias-exactas', 'Física'), ('ciencias-exactas', 'Matemática'), ('ciencias-exactas', 'Astronomía'),
  ('cine-y-series', 'Cine'), ('cine-y-series', 'Series'), ('cine-y-series', 'Crítica'),
  ('cultura-general', 'Arquitectura'), ('cultura-general', 'Artes'), ('cultura-general', 'Sociedad'),
  ('politica', 'Instituciones'), ('politica', 'Políticas públicas'), ('politica', 'Participación'),
  ('geopolitica', 'América Latina'), ('geopolitica', 'Comercio internacional'), ('geopolitica', 'Territorio'),
  ('historia', 'Historia argentina'), ('historia', 'Patrimonio'), ('historia', 'Memoria');

create table public.post_publications (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null check (length(btrim(author_name)) > 0),
  title text not null check (length(title) <= 200 and length(btrim(title)) > 0),
  summary text not null check (length(summary) <= 450 and length(btrim(summary)) > 0),
  category text not null,
  topic text not null,
  body jsonb not null check (
    (body ->> 'type' = 'doc'
      and jsonb_typeof(body -> 'content') = 'array'
      and body @? 'strict $.content.** ? (@.type == "text" && @.text like_regex "[^[:space:]]")'
    ) is true
  ),
  published_at timestamptz not null default now(),
  revision integer not null default 1,
  foreign key (category, topic) references public.post_topics (category, topic)
);

create index post_publications_by_author on public.post_publications (author_id, published_at desc);
create index post_publications_by_date on public.post_publications (published_at desc, id);

create function public.post_bump_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
create trigger post_publications_revision before update on public.post_publications
for each row execute function public.post_bump_revision();
revoke all on function public.post_bump_revision() from public, anon, authenticated;

alter table public.post_topics enable row level security;
alter table public.post_publications enable row level security;

revoke all on public.post_topics, public.post_publications from public, anon, authenticated;
grant select on public.post_topics, public.post_publications to anon, authenticated;
grant insert (id, author_name, title, summary, category, topic, body),
      update (author_name, title, summary, category, topic, body),
      delete on public.post_publications to authenticated;

create policy read_topics on public.post_topics for select to anon, authenticated using (true);
create policy read_publications on public.post_publications for select to anon, authenticated using (true);
create policy publish_own on public.post_publications for insert to authenticated
  with check (author_id = (select auth.uid()));
create policy edit_own on public.post_publications for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy remove_own on public.post_publications for delete to authenticated
  using (author_id = (select auth.uid()));

commit;
