-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.
create table if not exists public.miwahub_itens (
  dono uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave text not null,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (dono, chave)
);

-- Cada pessoa só enxerga e altera o que é dela.
alter table public.miwahub_itens enable row level security;
revoke all on public.miwahub_itens from anon;
grant select, insert, update, delete on public.miwahub_itens to authenticated;
drop policy if exists "miwahub itens da dona" on public.miwahub_itens;
create policy "miwahub itens da dona" on public.miwahub_itens
  for all to authenticated
  using ((select auth.uid()) = dono)
  with check ((select auth.uid()) = dono);

-- Avisa os outros aparelhos na hora.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'miwahub_itens') then
    alter publication supabase_realtime add table public.miwahub_itens;
  end if;
end $$;

-- Pasta privada para imagens, PDFs e vídeos.
insert into storage.buckets (id, name, public) values ('miwahub', 'miwahub', false)
on conflict (id) do update set public = false;
drop policy if exists "miwahub arquivos da dona" on storage.objects;
create policy "miwahub arquivos da dona" on storage.objects
  for all to authenticated
  using (bucket_id = 'miwahub' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'miwahub' and (storage.foldername(name))[1] = (select auth.uid())::text);
