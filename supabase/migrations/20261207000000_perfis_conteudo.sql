-- Perfis de conteúdo do aluno (ex.: Área de Negócio, Tech, Total).
-- O admin escolhe quais treinamentos entram em cada perfil; o aluno só vê
-- (catálogo, curso, aulas, materiais, quizzes, trilhas) os treinamentos do seu perfil.
-- Não confundir com profiles.perfil (usuario/administrador), que é o papel no sistema.
-- Pode rodar mais de uma vez.

create table if not exists public.perfis_conteudo (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null unique,
  descricao    text,
  -- Vê todos os treinamentos, sem precisar marcar um a um (inclui os criados depois).
  acesso_total boolean not null default false,
  -- Perfil dado automaticamente a quem se cadastra. No máximo um.
  padrao       boolean not null default false,
  created_at   timestamptz not null default now()
);
create unique index if not exists perfis_conteudo_um_padrao on public.perfis_conteudo (padrao) where padrao;

create table if not exists public.perfil_conteudo_treinamentos (
  perfil_id       uuid not null references public.perfis_conteudo(id) on delete cascade,
  treinamento_id  uuid not null references public.treinamentos(id) on delete cascade,
  primary key (perfil_id, treinamento_id)
);
create index if not exists perfil_conteudo_treinamentos_trein_idx on public.perfil_conteudo_treinamentos (treinamento_id);

alter table public.profiles
  add column if not exists perfil_conteudo_id uuid references public.perfis_conteudo(id) on delete set null;

-- Perfis iniciais. "Total" é o padrão e todos os usuários atuais entram nele,
-- então ninguém perde acesso ao aplicar esta migration.
insert into public.perfis_conteudo (nome, descricao, acesso_total, padrao) values
  ('Total', 'Acesso a todos os treinamentos', true, true),
  ('Área de Negócio', 'Treinamentos liberados para as áreas de negócio', false, false),
  ('Tech', 'Treinamentos liberados para a área de tecnologia', false, false)
on conflict (nome) do nothing;

update public.profiles
   set perfil_conteudo_id = (select id from public.perfis_conteudo where nome = 'Total')
 where perfil_conteudo_id is null;

-- Novo usuário recebe o perfil padrão.
create or replace function public.definir_perfil_conteudo_padrao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.perfil_conteudo_id is null then
    select id into new.perfil_conteudo_id from perfis_conteudo where padrao limit 1;
  end if;
  return new;
end $$;

drop trigger if exists trg_profiles_perfil_conteudo on public.profiles;
create trigger trg_profiles_perfil_conteudo before insert on public.profiles
  for each row execute function public.definir_perfil_conteudo_padrao();

-- Aluno não troca o próprio perfil de conteúdo.
create or replace function public.proteger_campos()
returns trigger language plpgsql as $$
begin
  if public.is_admin() or auth.uid() is null or current_setting('nexa.sistema', true) = '1' then
    return new;
  end if;
  if tg_table_name = 'matriculas' then
    if (tg_op = 'INSERT' and new.aproveitamento is not null)
       or (tg_op = 'UPDATE' and new.aproveitamento is distinct from old.aproveitamento) then
      raise exception 'Aproveitamento não pode ser alterado pelo usuário';
    end if;
  elsif tg_table_name = 'profiles' then
    if new.perfil is distinct from old.perfil
       or new.status is distinct from old.status
       or new.email  is distinct from old.email
       or new.trocar_senha is distinct from old.trocar_senha
       or new.trocar_senha_em is distinct from old.trocar_senha_em
       or new.perfil_conteudo_id is distinct from old.perfil_conteudo_id then
      raise exception 'Perfil, perfil de conteúdo, status, e-mail e troca de senha só podem ser alterados por administrador';
    end if;
  end if;
  return new;
end $$;

-- Regra de acesso: admin vê tudo; aluno vê se o perfil dele tem acesso total
-- (ou ele ainda não tem perfil), se o treinamento está no perfil, ou se já tem
-- certificado do treinamento (o certificado conquistado continua visível).
create or replace function public.pode_ver_treinamento(p_treinamento_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_treinamento_id is null
      or public.is_admin()
      or exists (
           select 1
             from profiles p
             left join perfis_conteudo pc on pc.id = p.perfil_conteudo_id
            where p.id = auth.uid()
              and (p.perfil_conteudo_id is null or pc.acesso_total
                   or exists (select 1 from perfil_conteudo_treinamentos pt
                               where pt.perfil_id = p.perfil_conteudo_id
                                 and pt.treinamento_id = p_treinamento_id)))
      or exists (select 1 from certificados c
                  where c.user_id = auth.uid() and c.treinamento_id = p_treinamento_id);
$$;
revoke execute on function public.pode_ver_treinamento(uuid) from public, anon;
grant execute on function public.pode_ver_treinamento(uuid) to authenticated;

create or replace function public.pode_ver_modulo(p_modulo_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.pode_ver_treinamento((select treinamento_id from modulos where id = p_modulo_id));
$$;
revoke execute on function public.pode_ver_modulo(uuid) from public, anon;
grant execute on function public.pode_ver_modulo(uuid) to authenticated;

create or replace function public.pode_ver_aula(p_aula_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.pode_ver_treinamento((
    select m.treinamento_id from aulas a join modulos m on m.id = a.modulo_id where a.id = p_aula_id));
$$;
revoke execute on function public.pode_ver_aula(uuid) from public, anon;
grant execute on function public.pode_ver_aula(uuid) to authenticated;

-- Troca o "leitura autenticada" (using true) do catálogo pela regra do perfil.
do $$
declare
  r record;
begin
  for r in select * from (values
    ('treinamentos',         'public.pode_ver_treinamento(id)'),
    ('modulos',              'public.pode_ver_treinamento(treinamento_id)'),
    ('aulas',                'public.pode_ver_modulo(modulo_id)'),
    ('aula_materiais',       'public.pode_ver_aula(aula_id)'),
    ('modulo_materiais',     'public.pode_ver_modulo(modulo_id)'),
    ('videos',               'public.pode_ver_treinamento(treinamento_id)'),
    ('documentos',           'public.pode_ver_treinamento(treinamento_id)'),
    ('quizzes',              'public.pode_ver_treinamento(treinamento_id) and (aula_id is null or public.pode_ver_aula(aula_id))'),
    ('trilha_etapas',        'public.pode_ver_treinamento(treinamento_id)'),
    ('certificado_modelos',  'public.pode_ver_treinamento(treinamento_id)')
  ) as t(tabela, regra) loop
    execute format('drop policy if exists "leitura autenticada" on public.%I', r.tabela);
    execute format('drop policy if exists "leitura por perfil" on public.%I', r.tabela);
    execute format('create policy "leitura por perfil" on public.%I for select to authenticated using (%s)', r.tabela, r.regra);
  end loop;
end $$;

-- Perguntas do quiz seguem o quiz.
drop policy if exists "leitura autenticada" on public.quiz_perguntas;
drop policy if exists "leitura por perfil" on public.quiz_perguntas;
create policy "leitura por perfil" on public.quiz_perguntas for select to authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_perguntas.quiz_id));

-- Perfis: todo logado lê (o app mostra o nome do próprio perfil); só admin escreve.
alter table public.perfis_conteudo enable row level security;
drop policy if exists "leitura autenticada" on public.perfis_conteudo;
drop policy if exists "admin escreve" on public.perfis_conteudo;
create policy "leitura autenticada" on public.perfis_conteudo for select to authenticated using (true);
create policy "admin escreve" on public.perfis_conteudo for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

alter table public.perfil_conteudo_treinamentos enable row level security;
drop policy if exists "admin gerencia" on public.perfil_conteudo_treinamentos;
create policy "admin gerencia" on public.perfil_conteudo_treinamentos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
