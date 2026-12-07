-- Perfil Professor: cria e edita os próprios treinamentos (módulos, aulas, materiais e quizzes).
-- O treinamento do professor vai para análise e só aparece para os alunos depois que
-- um administrador aprova. Treinamento aprovado fica travado para o professor; para
-- mudar, um administrador edita. Pode rodar mais de uma vez.
--
-- O valor 'professor' é novo no enum: em todo este arquivo a comparação é feita como
-- texto (perfil::text), porque o Postgres não deixa usar um valor de enum na mesma
-- transação em que ele foi criado.

alter type public.perfil_usuario add value if not exists 'professor';

-- ---------------------------------------------------------------------
-- Aprovação do treinamento
-- ---------------------------------------------------------------------
alter table public.treinamentos
  add column if not exists aprovacao text not null default 'aprovado',
  add column if not exists aprovacao_motivo text,
  add column if not exists aprovado_por uuid references public.profiles(id) on delete set null,
  add column if not exists aprovado_em timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'treinamentos_aprovacao_check') then
    alter table public.treinamentos
      add constraint treinamentos_aprovacao_check check (aprovacao in ('em_analise', 'aprovado', 'recusado'));
  end if;
end $$;
create index if not exists treinamentos_created_by_idx on public.treinamentos (created_by);

create or replace function public.is_professor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and perfil::text = 'professor' and status = 'ativo'
  );
$$;
revoke execute on function public.is_professor() from public, anon;
grant execute on function public.is_professor() to authenticated;

-- Professor edita só o que é dele e ainda não foi aprovado. Admin edita tudo.
create or replace function public.pode_editar_treinamento(p_treinamento_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or (public.is_professor() and exists (
            select 1 from treinamentos t
             where t.id = p_treinamento_id and t.created_by = auth.uid() and t.aprovacao <> 'aprovado'));
$$;
revoke execute on function public.pode_editar_treinamento(uuid) from public, anon;
grant execute on function public.pode_editar_treinamento(uuid) to authenticated;

-- Regras do professor no próprio treinamento: o dono é sempre ele e qualquer
-- alteração reenvia para análise. Só admin aprova ou recusa.
create or replace function public.treinamento_do_professor()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then
    if tg_op = 'UPDATE' and new.aprovacao = 'aprovado' and old.aprovacao <> 'aprovado' then
      new.aprovado_por := auth.uid();
      new.aprovado_em := now();
      new.aprovacao_motivo := null;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  else
    new.created_by := old.created_by;
  end if;
  new.aprovacao := 'em_analise';
  new.aprovacao_motivo := null;
  new.aprovado_por := null;
  new.aprovado_em := null;
  return new;
end $$;

drop trigger if exists trg_treinamentos_professor on public.treinamentos;
create trigger trg_treinamentos_professor before insert or update on public.treinamentos
  for each row execute function public.treinamento_do_professor();

-- Avisa o professor quando o admin aprova ou recusa.
create or replace function public.avisar_aprovacao_treinamento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is null or new.aprovacao = old.aprovacao or new.aprovacao = 'em_analise' then
    return new;
  end if;
  insert into notificacoes (titulo, mensagem, destinatario_id, created_by)
  values (
    case when new.aprovacao = 'aprovado' then 'Treinamento aprovado' else 'Treinamento recusado' end,
    case when new.aprovacao = 'aprovado'
      then format('"%s" foi aprovado e já está disponível para os alunos.', new.titulo)
      else format('"%s" voltou para ajustes. Motivo: %s', new.titulo, coalesce(new.aprovacao_motivo, 'não informado'))
    end,
    new.created_by,
    auth.uid()
  );
  return new;
end $$;

drop trigger if exists trg_treinamentos_aviso_aprovacao on public.treinamentos;
create trigger trg_treinamentos_aviso_aprovacao after update of aprovacao on public.treinamentos
  for each row execute function public.avisar_aprovacao_treinamento();

-- ---------------------------------------------------------------------
-- Quem vê o treinamento: admin vê tudo; o professor vê os dele; o aluno só vê
-- treinamento aprovado e liberado no seu perfil de conteúdo (ou com certificado).
-- ---------------------------------------------------------------------
create or replace function public.pode_ver_treinamento(p_treinamento_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_treinamento_id is null
      or public.is_admin()
      or exists (select 1 from treinamentos t where t.id = p_treinamento_id and t.created_by = auth.uid())
      or exists (select 1 from certificados c
                  where c.user_id = auth.uid() and c.treinamento_id = p_treinamento_id)
      or (
        exists (select 1 from treinamentos t where t.id = p_treinamento_id and t.aprovacao = 'aprovado')
        and exists (
          select 1
            from profiles p
            left join perfis_conteudo pc on pc.id = p.perfil_conteudo_id
           where p.id = auth.uid()
             and (p.perfil_conteudo_id is null or pc.acesso_total
                  or exists (select 1 from perfil_conteudo_treinamentos pt
                              where pt.perfil_id = p.perfil_conteudo_id
                                and pt.treinamento_id = p_treinamento_id)))
      );
$$;

-- A linha recém-criada pelo professor precisa voltar no insert ... returning:
-- por isso o dono é checado pela própria coluna, não só pela função.
drop policy if exists "leitura por perfil" on public.treinamentos;
create policy "leitura por perfil" on public.treinamentos for select to authenticated
  using (created_by = auth.uid() or public.pode_ver_treinamento(id));

-- ---------------------------------------------------------------------
-- Escrita do professor
-- ---------------------------------------------------------------------
drop policy if exists "professor cria" on public.treinamentos;
drop policy if exists "professor edita" on public.treinamentos;
drop policy if exists "professor exclui" on public.treinamentos;
create policy "professor cria" on public.treinamentos for insert to authenticated
  with check (public.is_professor() and created_by = auth.uid());
create policy "professor edita" on public.treinamentos for update to authenticated
  using (public.is_professor() and created_by = auth.uid() and aprovacao <> 'aprovado')
  with check (created_by = auth.uid());
create policy "professor exclui" on public.treinamentos for delete to authenticated
  using (public.is_professor() and created_by = auth.uid() and aprovacao <> 'aprovado');

do $$
declare
  r record;
begin
  for r in select * from (values
    ('modulos',           'public.pode_editar_treinamento(treinamento_id)'),
    ('aulas',             'public.pode_editar_treinamento((select m.treinamento_id from public.modulos m where m.id = modulo_id))'),
    ('aula_materiais',    'public.pode_editar_treinamento((select m.treinamento_id from public.aulas a join public.modulos m on m.id = a.modulo_id where a.id = aula_id))'),
    ('modulo_materiais',  'public.pode_editar_treinamento((select m.treinamento_id from public.modulos m where m.id = modulo_id))'),
    ('quizzes',           'treinamento_id is not null and public.pode_editar_treinamento(treinamento_id)'),
    ('quiz_perguntas',    'public.pode_editar_treinamento((select q.treinamento_id from public.quizzes q where q.id = quiz_id))'),
    ('quiz_alternativas', 'public.pode_editar_treinamento((select q.treinamento_id from public.quiz_perguntas p join public.quizzes q on q.id = p.quiz_id where p.id = pergunta_id))')
  ) as t(tabela, regra) loop
    execute format('drop policy if exists "professor escreve" on public.%I', r.tabela);
    execute format('create policy "professor escreve" on public.%I for all to authenticated using (public.is_professor() and %s) with check (public.is_professor() and %s)',
                   r.tabela, r.regra, r.regra);
  end loop;
end $$;

-- Categoria nova digitada no editor.
drop policy if exists "professor cria categoria" on public.categorias;
create policy "professor cria categoria" on public.categorias for insert to authenticated
  with check (public.is_professor());

-- Upload de capa, imagem de módulo e materiais.
drop policy if exists "midia professor insere" on storage.objects;
create policy "midia professor insere" on storage.objects
  for insert to authenticated with check (bucket_id = 'midia' and public.is_professor());

-- Log de atividades do que o professor cria.
drop policy if exists "admin registra" on public.logs_atividade;
create policy "admin registra" on public.logs_atividade for insert to authenticated
  with check ((public.is_admin() or public.is_professor()) and user_id = auth.uid());
