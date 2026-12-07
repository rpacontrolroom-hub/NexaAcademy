// Acesso ao Supabase. Converte as linhas do banco para os formatos que as telas já usam.
// Sem tipos gerados do banco (supabase gen types), as linhas chegam como any e são tipadas aqui.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase, MIDIA_BUCKET } from "@/lib/supabase";
import { formatDate, formatMinutes, formatSeconds, linkValido, parseDuration, slugify } from "@/lib/format";
import type { CertificateTraining } from "@/models/certificate";
import type { CourseDetail, CourseModule } from "@/models/course-detail";
import type { LearningPath } from "@/models/learning-path";
import type { TrainingDraft, TrainingMaterial, TrainingModule } from "@/models/training";

// Sem erro, o Supabase sempre devolve data (exceto maybeSingle, tratado com `| null` nos retornos).
function check<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

// getSession lê a sessão local (renovando o token se preciso), sem ida ao servidor de
// autenticação a cada ação. O id só identifica a linha; quem garante o acesso é o RLS.
async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Sessão expirada. Entre novamente.");
  return id;
}

/** Roda `fn` para cada item com no máximo `limite` chamadas ao mesmo tempo. */
async function emParalelo<T>(itens: readonly T[], fn: (item: T, indice: number) => Promise<void>, limite = 6) {
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      await fn(itens[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
}

export async function logAtividade(acao: string, entidade?: string, entidadeId?: string) {
  const userId = await currentUserId();
  await supabase.from("logs_atividade").insert({ user_id: userId, acao, entidade, entidade_id: entidadeId });
}

/* ---------------- Arquivos ---------------- */
export async function uploadArquivo(source: File | Blob | string, pasta: string, nome = "arquivo"): Promise<string> {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const fileName = source instanceof File ? source.name : nome;
  const path = `${pasta}/${crypto.randomUUID()}-${slugify(fileName.replace(/\.[^.]+$/, "")) || "arquivo"}${fileName.match(/\.[^.]+$/)?.[0] ?? ""}`;
  check(await supabase.storage.from(MIDIA_BUCKET).upload(path, blob, { contentType: blob.type || undefined }));
  return supabase.storage.from(MIDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/* ---------------- Perfil ---------------- */
export interface Perfil {
  id: string;
  nome: string;
  email: string;
  cargo: string | null;
  avatar_url: string | null;
  perfil: "usuario" | "administrador" | "professor";
  status: "ativo" | "inativo";
  ultimo_acesso: string | null;
  created_at: string;
  /** Senha definida pelo admin: o usuário precisa criar a própria no próximo acesso. */
  trocar_senha?: boolean;
  /** Perfil de conteúdo (quais treinamentos o aluno vê). Null = sem restrição. */
  perfil_conteudo_id?: string | null;
}

export async function fetchMeuPerfil(userId: string): Promise<Perfil | null> {
  return check(await supabase.from("profiles").select("*").eq("id", userId).maybeSingle()) as Perfil | null;
}

export async function registrarAcesso(userId: string) {
  await supabase.from("profiles").update({ ultimo_acesso: new Date().toISOString() }).eq("id", userId);
}

export async function atualizarMeuPerfil(userId: string, patch: { nome: string; cargo: string }) {
  check(await supabase.from("profiles").update({ nome: patch.nome.trim(), cargo: patch.cargo.trim() || null }).eq("id", userId));
}

/** Envia a foto para avatars/<userId>/ (pasta liberada ao próprio usuário) e grava no perfil.
 *  Com `null`, remove a foto do perfil. */
export async function atualizarMinhaFoto(userId: string, foto: File | null) {
  const avatarUrl = foto ? await uploadArquivo(foto, `avatars/${userId}`) : null;
  check(await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("id", userId));
}

/** Admin define a senha de outro usuário (função admin_definir_senha, no servidor). */
export async function adminDefinirSenha(userId: string, senha: string, temporaria: boolean) {
  const { error } = await supabase.rpc("admin_definir_senha", { p_user_id: userId, p_senha: senha, p_temporaria: temporaria });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    throw new Error("Para definir senhas, rode no Supabase a migration 20260929050000_admin_definir_senha.sql.");
  }
  if (error) throw new Error(error.message);
}

/** Usuário com senha temporária cria a própria senha e libera o acesso. */
export async function concluirTrocaDeSenha(userId: string, novaSenha: string) {
  const { error } = await supabase.auth.updateUser({ password: novaSenha });
  if (error) throw new Error(/should be different/i.test(error.message) ? "Escolha uma senha diferente da senha temporária." : error.message);
  check(await supabase.rpc("concluir_troca_senha"));
}

export async function alterarSenha(email: string, senhaAtual: string, novaSenha: string) {
  const { error: loginError } = await supabase.auth.signInWithPassword({ email, password: senhaAtual });
  if (loginError) throw new Error("Senha atual incorreta.");
  const { error } = await supabase.auth.updateUser({ password: novaSenha });
  if (error) throw new Error(error.message);
}

export interface MeuResumo {
  em_andamento: number;
  concluidos: number;
  certificados: number;
  favoritos: number;
  horas_estudadas: number;
}

export async function fetchMeuResumo(userId: string): Promise<MeuResumo> {
  const row = check(await supabase.from("vw_meu_resumo").select("*").eq("user_id", userId).maybeSingle());
  return {
    em_andamento: Number(row?.em_andamento ?? 0),
    concluidos: Number(row?.concluidos ?? 0),
    certificados: Number(row?.certificados ?? 0),
    favoritos: Number(row?.favoritos ?? 0),
    horas_estudadas: Number(row?.horas_estudadas ?? 0),
  };
}

/* ---------------- Catálogo ---------------- */
export interface Categoria {
  id: string;
  nome: string;
}

export async function fetchCategorias(): Promise<Categoria[]> {
  return check(await supabase.from("categorias").select("id, nome").eq("ativo", true).order("ordem"));
}

/** Cria a categoria (ou reaproveita uma com o mesmo nome) e devolve o id. */
export async function obterOuCriarCategoria(nome: string): Promise<string> {
  const limpo = nome.trim();
  const existente = check(await supabase.from("categorias").select("id, ativo").ilike("nome", limpo.replace(/[%_\\]/g, "\\$&")).maybeSingle()) as { id: string; ativo: boolean } | null;
  if (existente) {
    if (!existente.ativo) check(await supabase.from("categorias").update({ ativo: true }).eq("id", existente.id));
    return existente.id;
  }
  const ultima = check(await supabase.from("categorias").select("ordem").order("ordem", { ascending: false }).limit(1)) as { ordem: number }[];
  const row = check(await supabase.from("categorias").insert({ nome: limpo, ordem: (ultima[0]?.ordem ?? 0) + 1 }).select("id").single());
  return row.id as string;
}

export interface Treinamento {
  id: string;
  slug: string;
  title: string;
  cat: string;
  categoriaId: string | null;
  level: string;
  dur: string;
  minutos: number;
  cover: string | null;
  icone: string | null;
  grad: [string, string];
  desc: string;
  status: "ativo" | "inativo";
  /** Ativo, mas fora do catálogo dos alunos. */
  naoListado: boolean;
  /** Quem criou (professor ou admin). */
  createdBy: string | null;
  /** Treinamento de professor passa por aprovação de um admin antes de aparecer aos alunos. */
  aprovacao: "em_analise" | "aprovado" | "recusado";
  aprovacaoMotivo: string | null;
  alunos: number;
}

export async function fetchTreinamentos(): Promise<Treinamento[]> {
  const rows = check(
    await supabase
      .from("treinamentos")
      .select("id, slug, titulo, descricao, nivel, duracao_minutos, capa_url, icone, gradiente_inicio, gradiente_fim, status, nao_listado, created_by, aprovacao, aprovacao_motivo, categoria_id, categorias(nome), matriculas(count)")
      .order("created_at", { ascending: false }),
  );
  return rows.map((t: any) => ({
    id: t.id,
    slug: t.slug,
    title: t.titulo,
    cat: t.categorias?.nome ?? "Sem categoria",
    categoriaId: t.categoria_id,
    level: t.nivel,
    dur: formatMinutes(t.duracao_minutos),
    minutos: t.duracao_minutos,
    cover: t.capa_url,
    icone: t.icone,
    grad: [t.gradiente_inicio ?? "#3D6BFF", t.gradiente_fim ?? "#2DD4E8"],
    desc: t.descricao ?? "",
    status: t.status,
    naoListado: !!t.nao_listado,
    createdBy: t.created_by ?? null,
    aprovacao: t.aprovacao ?? "aprovado",
    aprovacaoMotivo: t.aprovacao_motivo ?? null,
    alunos: t.matriculas?.[0]?.count ?? 0,
  }));
}

export interface Matricula {
  treinamento_id: string;
  progresso: number;
  aproveitamento: number | null;
  ultima_aula_id: string | null;
  concluido_em: string | null;
  updated_at: string;
}

export async function fetchMinhasMatriculas(userId: string): Promise<Matricula[]> {
  const rows = check(
    await supabase
      .from("matriculas")
      .select("treinamento_id, progresso, aproveitamento, ultima_aula_id, concluido_em, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
  );
  return rows.map((m: any) => ({ ...m, progresso: Number(m.progresso), aproveitamento: m.aproveitamento === null ? null : Number(m.aproveitamento) }));
}

/* ---------------- Conteúdo do curso ---------------- */
export interface AulaResumo {
  id: string;
  codigo: string | null;
  titulo: string;
  tipo: string;
  duracao_segundos: number;
  url: string | null;
  conteudo: string | null;
}

export interface ModuloConteudo {
  id: string;
  ordem: number;
  titulo: string;
  descricao: string | null;
  imagem_url: string | null;
  aulas: AulaResumo[];
}

export async function fetchConteudoTreinamento(treinamentoId: string): Promise<ModuloConteudo[]> {
  return check(
    await supabase
      .from("modulos")
      .select("id, ordem, titulo, descricao, imagem_url, aulas(id, ordem, codigo, titulo, tipo, duracao_segundos, url, conteudo, status)")
      .eq("treinamento_id", treinamentoId)
      .eq("aulas.status", "publicado")
      .order("ordem")
      .order("ordem", { referencedTable: "aulas" }),
  ) as ModuloConteudo[];
}

/** Aulas concluídas pelo usuário no treinamento. Filtra pelo treinamento (via aulas → módulos),
 *  então não precisa esperar o conteúdo carregar para saber os ids das aulas. */
export async function fetchAulasConcluidas(userId: string, treinamentoId: string): Promise<Set<string>> {
  const rows = check(
    await supabase
      .from("aula_progresso")
      .select("aula_id, aulas!inner(modulos!inner(treinamento_id))")
      .eq("user_id", userId)
      .eq("concluida", true)
      .eq("aulas.modulos.treinamento_id", treinamentoId),
  );
  return new Set(rows.map((r: any) => r.aula_id));
}

/** Monta o CourseDetail: módulo concluído quando todas as aulas estão concluídas,
 *  o primeiro não concluído é o atual e os seguintes ficam bloqueados. */
export function montarCursoDetalhe(
  treinamento: Treinamento,
  modulos: ModuloConteudo[],
  concluidas: Set<string>,
  progresso: number,
): CourseDetail {
  let atualDefinido = false;
  const modules: CourseModule[] = modulos.map((m) => {
    const lessons = m.aulas.map((a) => ({
      id: a.id,
      code: a.codigo ?? undefined,
      title: a.titulo,
      duration: formatSeconds(a.duracao_segundos),
      type: a.tipo === "video" ? ("video" as const) : ("document" as const),
      completed: concluidas.has(a.id),
    }));
    const completo = lessons.length > 0 && lessons.every((l) => l.completed);
    let status: CourseModule["status"];
    if (completo) status = "completed";
    else if (!atualDefinido) {
      status = "current";
      atualDefinido = true;
    } else status = "locked";
    return { id: m.id, order: m.ordem, title: m.titulo, description: m.descricao ?? "", status, lessons };
  });
  return {
    title: treinamento.title,
    description: treinamento.desc,
    level: treinamento.level,
    totalDuration: `${treinamento.dur} de conteúdo`,
    progress: Math.round(progresso),
    modules,
  };
}

export interface AulaDetalhe {
  id: string;
  titulo: string;
  tipo: string;
  url: string | null;
  conteudo: string | null;
  descricao: string | null;
  resumo: string | null;
  objetivos: string[];
  aprendizados: string[];
  transcricao: string | null;
  materiais: { id: string; titulo: string; arquivo_url: string | null; tamanho_bytes: number | null }[];
}

export async function fetchAulaDetalhe(aulaId: string): Promise<AulaDetalhe | null> {
  const aula = check(
    await supabase
      .from("aulas")
      .select("id, modulo_id, titulo, tipo, url, conteudo, descricao, resumo, objetivos, aprendizados, transcricao, materiais:aula_materiais(id, titulo, arquivo_url, tamanho_bytes)")
      .eq("id", aulaId)
      .order("ordem", { referencedTable: "aula_materiais" })
      .maybeSingle(),
  ) as (AulaDetalhe & { modulo_id: string }) | null;
  if (!aula) return null;
  // Os materiais do módulo aparecem em todas as aulas dele, antes dos materiais próprios da aula.
  const doModulo = (await fetchMateriaisDosModulos([aula.modulo_id]))[aula.modulo_id] ?? [];
  return { ...aula, materiais: [...doModulo, ...(aula.materiais ?? [])] };
}

type MaterialBanco = { id: string; titulo: string; arquivo_url: string | null; tamanho_bytes: number | null };

// A tabela modulo_materiais vem de uma migration posterior; sem ela, segue sem materiais de módulo.
function tabelaModuloMateriaisAusente(error: { message: string; code?: string } | null) {
  return !!error && (error.code === "42P01" || error.code === "PGRST205" || error.message.includes("modulo_materiais"));
}

/** Materiais por módulo: { [moduloId]: materiais em ordem }. */
export async function fetchMateriaisDosModulos(moduloIds: string[]): Promise<Record<string, MaterialBanco[]>> {
  if (!moduloIds.length) return {};
  const { data, error } = await supabase
    .from("modulo_materiais")
    .select("id, modulo_id, titulo, arquivo_url, tamanho_bytes")
    .in("modulo_id", moduloIds)
    .order("ordem");
  if (tabelaModuloMateriaisAusente(error)) return {};
  if (error) throw new Error(error.message);
  const porModulo: Record<string, MaterialBanco[]> = {};
  for (const m of data as (MaterialBanco & { modulo_id: string })[]) (porModulo[m.modulo_id] ??= []).push({ id: m.id, titulo: m.titulo, arquivo_url: m.arquivo_url, tamanho_bytes: m.tamanho_bytes });
  return porModulo;
}

/** Materiais do treinamento agrupados por módulo (aba Materiais do curso):
 *  primeiro os do módulo, depois os de cada aula publicada, na ordem do curso. */
export interface MateriaisDoModulo {
  moduloId: string;
  titulo: string;
  materiais: (MaterialBanco & { aula: string | null })[];
}

export async function fetchMateriaisDoTreinamento(treinamentoId: string): Promise<MateriaisDoModulo[]> {
  const modulos = check(
    await supabase
      .from("modulos")
      .select("id, ordem, titulo, aulas(ordem, titulo, status, aula_materiais(id, titulo, arquivo_url, tamanho_bytes, ordem))")
      .eq("treinamento_id", treinamentoId)
      .eq("aulas.status", "publicado")
      .order("ordem")
      .order("ordem", { referencedTable: "aulas" }),
  ) as any[];
  const doModulo = await fetchMateriaisDosModulos(modulos.map((m) => m.id));
  return modulos
    .map((m) => ({
      moduloId: m.id as string,
      titulo: m.titulo as string,
      materiais: [
        ...(doModulo[m.id] ?? []).map((mt) => ({ ...mt, aula: null })),
        ...(m.aulas ?? []).flatMap((a: any) =>
          [...(a.aula_materiais ?? [])]
            .sort((x: any, y: any) => x.ordem - y.ordem)
            .map((mt: any) => ({ id: mt.id, titulo: mt.titulo, arquivo_url: mt.arquivo_url, tamanho_bytes: mt.tamanho_bytes, aula: a.titulo as string })),
        ),
      ],
    }))
    .filter((m) => m.materiais.length > 0);
}

// As funções abaixo vêm da migration 20260929040000_seguranca_progresso.sql. Enquanto ela
// não é aplicada, o app usa a gravação direta antiga (a função ainda não existe no banco).
function funcaoAusente(error: { code?: string; message: string } | null) {
  return !!error && (error.code === "PGRST202" || error.code === "42883");
}

/** Registra que o usuário abriu a aula (cria a matrícula na primeira vez). */
export async function registrarAulaAberta(userId: string, aulaId: string) {
  const { error } = await supabase.rpc("registrar_aula_aberta", { p_aula_id: aulaId });
  if (!funcaoAusente(error)) return;
  await supabase.from("aula_progresso").upsert({ user_id: userId, aula_id: aulaId }, { onConflict: "user_id,aula_id", ignoreDuplicates: true });
}

/** Conclui a aula no servidor, que confere se o vídeo foi assistido (90%). */
export async function concluirAula(userId: string, aulaId: string) {
  const { error } = await supabase.rpc("concluir_aula", { p_aula_id: aulaId });
  if (!error) return;
  if (!funcaoAusente(error)) throw new Error(error.message);
  check(
    await supabase.from("aula_progresso").upsert(
      { user_id: userId, aula_id: aulaId, concluida: true, concluida_em: new Date().toISOString() },
      { onConflict: "user_id,aula_id" },
    ),
  );
}

/** Envia os segundos novos assistidos. Devolve o % assistido segundo o servidor
 *  (null se a função ainda não existe no banco). */
export async function registrarProgressoVideo(aulaId: string, segundos: number, duracao: number): Promise<number | null> {
  const { data, error } = await supabase.rpc("registrar_progresso_video", { p_aula_id: aulaId, p_segundos: segundos, p_duracao: duracao });
  if (funcaoAusente(error)) return null;
  if (error) throw new Error(error.message);
  return Number(data);
}

export interface Comentario {
  id: string;
  conteudo: string;
  created_at: string;
  user_id: string;
  autor: string;
  autorFoto: string | null;
}

export async function fetchComentarios(aulaId: string): Promise<Comentario[]> {
  const rows = check(
    await supabase.from("aula_comentarios").select("id, conteudo, created_at, user_id, profiles(nome, avatar_url)").eq("aula_id", aulaId).order("created_at"),
  );
  // O RLS de profiles só devolve o próprio perfil; nome e foto dos demais vêm de vw_perfis_publicos.
  const ids = [...new Set(rows.map((c: any) => c.user_id as string))];
  const autores = new Map<string, { nome: string; avatar_url: string | null }>();
  if (ids.length) {
    const { data } = await supabase.from("vw_perfis_publicos").select("id, nome, avatar_url").in("id", ids);
    for (const p of (data ?? []) as { id: string; nome: string; avatar_url: string | null }[]) autores.set(p.id, p);
  }
  return rows.map((c: any) => {
    const autor = autores.get(c.user_id) ?? c.profiles;
    return { id: c.id, conteudo: c.conteudo, created_at: c.created_at, user_id: c.user_id, autor: autor?.nome ?? "Usuário", autorFoto: autor?.avatar_url ?? null };
  });
}

/* ---------------- Conclusão do treinamento ---------------- */
export interface Concluinte { user_id: string; nome: string; avatar_url: string | null; concluido_em: string }
export interface AvaliacaoTreinamento { nota: number; comentario: string | null }

/** Últimas pessoas que concluíram o treinamento (concluintes_recentes) e o total delas. */
export async function fetchConcluintesRecentes(treinamentoId: string, limite = 8): Promise<{ pessoas: Concluinte[]; total: number }> {
  const { data, error } = await supabase.rpc("concluintes_recentes", { p_treinamento_id: treinamentoId, p_limite: limite });
  if (funcaoAusente(error)) return { pessoas: [], total: 0 };
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as any[];
  return {
    pessoas: rows.map((r) => ({ user_id: r.user_id, nome: r.nome ?? "Usuário", avatar_url: r.avatar_url, concluido_em: r.concluido_em })),
    total: Number(rows[0]?.total ?? 0),
  };
}

/** Média das avaliações do treinamento e a avaliação do usuário logado (se houver). */
export async function fetchAvaliacoesTreinamento(treinamentoId: string, userId?: string): Promise<{ media: number | null; total: number; minha: AvaliacaoTreinamento | null }> {
  const { data, error } = await supabase.from("treinamento_avaliacoes").select("user_id, nota, comentario").eq("treinamento_id", treinamentoId);
  // Sem a migration aplicada a tabela não existe: a tela segue sem a avaliação.
  if (error) return { media: null, total: 0, minha: null };
  const rows = (data ?? []) as { user_id: string; nota: number; comentario: string | null }[];
  const minha = rows.find((r) => r.user_id === userId);
  return {
    media: rows.length ? rows.reduce((s, r) => s + r.nota, 0) / rows.length : null,
    total: rows.length,
    minha: minha ? { nota: minha.nota, comentario: minha.comentario } : null,
  };
}

export async function avaliarTreinamento(treinamentoId: string, nota: number, comentario: string) {
  const userId = await currentUserId();
  check(await supabase.from("treinamento_avaliacoes").upsert(
    { user_id: userId, treinamento_id: treinamentoId, nota, comentario: comentario.trim() || null },
    { onConflict: "user_id,treinamento_id" },
  ));
}

export async function adicionarComentario(aulaId: string, conteudo: string) {
  const userId = await currentUserId();
  check(await supabase.from("aula_comentarios").insert({ aula_id: aulaId, user_id: userId, conteudo: conteudo.trim() }));
}

export async function excluirComentario(id: string) {
  check(await supabase.from("aula_comentarios").delete().eq("id", id));
}

/* ---------------- Favoritos ---------------- */
export async function fetchFavoritos(userId: string): Promise<string[]> {
  const rows = check(await supabase.from("favoritos").select("treinamento_id").eq("user_id", userId).order("created_at", { ascending: false }));
  return rows.map((r: any) => r.treinamento_id);
}

export async function definirFavorito(userId: string, treinamentoId: string, favorito: boolean) {
  if (favorito) check(await supabase.from("favoritos").upsert({ user_id: userId, treinamento_id: treinamentoId }, { onConflict: "user_id,treinamento_id" }));
  else check(await supabase.from("favoritos").delete().eq("user_id", userId).eq("treinamento_id", treinamentoId));
}

/* ---------------- Notificações ---------------- */
export interface Notificacao {
  id: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  created_at: string;
  lida: boolean;
}

/** Notificações para o usuário (as gerais e as dele). O RLS de notificacao_leituras
 *  só devolve as leituras do próprio usuário, então o embed indica se ele já leu. */
export async function fetchNotificacoes(userId: string): Promise<Notificacao[]> {
  const rows = check(
    await supabase
      .from("notificacoes")
      .select("id, titulo, mensagem, link, created_at, destinatario_id, leituras:notificacao_leituras(user_id)")
      .or(`destinatario_id.is.null,destinatario_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(30),
  );
  return rows.map((n: any) => ({
    id: n.id, titulo: n.titulo, mensagem: n.mensagem, link: n.link, created_at: n.created_at,
    lida: (n.leituras ?? []).some((l: any) => l.user_id === userId),
  }));
}

export async function marcarNotificacoesLidas(userId: string, ids: string[]) {
  if (!ids.length) return;
  check(await supabase.from("notificacao_leituras").upsert(ids.map((id) => ({ notificacao_id: id, user_id: userId })), { onConflict: "notificacao_id,user_id", ignoreDuplicates: true }));
}

/* ---------------- Trilhas ---------------- */
export interface TrilhaBanco {
  id: string;
  titulo: string;
  descricao: string | null;
  cor: string | null;
  capa_url?: string | null;
  etapas: { ordem: number; titulo: string; treinamento_id: string | null }[];
}

/** Busca trilhas incluindo a capa. Se a migration da capa (trilhas.capa_url)
 *  ainda não foi aplicada, repete a consulta sem a coluna para não quebrar a tela. */
async function consultarTrilhas(colunas: string, apenasAtivas: boolean) {
  const consulta = (cols: string) => {
    let q = supabase.from("trilhas").select(`${cols}, etapas:trilha_etapas(ordem, titulo, treinamento_id)`);
    if (apenasAtivas) q = q.eq("status", "ativo");
    return q.order("created_at").order("ordem", { referencedTable: "trilha_etapas" });
  };
  const comCapa = await consulta(`${colunas}, capa_url`);
  if (comCapa.error?.message.includes("capa_url")) return check(await consulta(colunas));
  return check(comCapa);
}

export async function fetchTrilhas(): Promise<TrilhaBanco[]> {
  return (await consultarTrilhas("id, titulo, descricao, cor", true)) as TrilhaBanco[];
}

/* Admin: todas as trilhas (ativas e inativas), com as etapas. */
export interface TrilhaAdmin extends TrilhaBanco {
  status: "ativo" | "inativo";
}

export async function fetchTrilhasAdmin(): Promise<TrilhaAdmin[]> {
  return (await consultarTrilhas("id, titulo, descricao, cor, status", false)) as TrilhaAdmin[];
}

export async function salvarTrilha(trilha: {
  id?: string;
  titulo: string;
  descricao: string;
  status: "ativo" | "inativo";
  /** Arquivo novo para enviar, URL atual para manter, null para remover a capa, undefined para não mexer. */
  capa?: File | string | null;
  etapas: { titulo: string; treinamento_id: string | null }[];
}) {
  const capaUrl = trilha.capa instanceof File ? await uploadArquivo(trilha.capa, "trilhas") : trilha.capa;
  const dados = {
    titulo: trilha.titulo.trim(),
    descricao: trilha.descricao.trim() || null,
    status: trilha.status,
    // Só envia a coluna quando há capa envolvida (funciona mesmo antes da migration da capa).
    ...(capaUrl !== undefined ? { capa_url: capaUrl } : {}),
  };
  let id = trilha.id;
  if (id) check(await supabase.from("trilhas").update(dados).eq("id", id));
  else id = check(await supabase.from("trilhas").insert({ ...dados, cor: "cyan" }).select("id").single()).id as string;
  // As etapas são regravadas inteiras para manter a ordem sequencial (unique trilha_id + ordem).
  check(await supabase.from("trilha_etapas").delete().eq("trilha_id", id));
  if (trilha.etapas.length) {
    check(await supabase.from("trilha_etapas").insert(trilha.etapas.map((e, i) => ({ trilha_id: id, ordem: i + 1, titulo: e.titulo.trim(), treinamento_id: e.treinamento_id }))));
  }
  await logAtividade(`${trilha.id ? "Trilha atualizada" : "Trilha criada"}: ${dados.titulo}`, "trilhas", id);
}

export async function excluirTrilha(id: string) {
  check(await supabase.from("trilhas").delete().eq("id", id));
}

/** Status de cada etapa a partir das matrículas: concluída se o treinamento está 100%. */
export function montarTrilhas(trilhas: TrilhaBanco[], matriculas: Matricula[], resolverCor: (cor: string | null) => string): (LearningPath & { id: string; etapas: TrilhaBanco["etapas"] })[] {
  const concluidos = new Set(matriculas.filter((m) => m.progresso >= 100).map((m) => m.treinamento_id));
  return trilhas.map((t) => {
    let atualDefinido = false;
    const steps = t.etapas.map((e) => {
      const done = e.treinamento_id ? concluidos.has(e.treinamento_id) : false;
      if (done) return { label: e.titulo, status: "done" as const };
      if (!atualDefinido) {
        atualDefinido = true;
        return { label: e.titulo, status: "current" as const };
      }
      return { label: e.titulo, status: "locked" as const };
    });
    const feitas = steps.filter((s) => s.status === "done").length;
    return {
      id: t.id,
      title: t.titulo,
      desc: t.descricao ?? "",
      color: resolverCor(t.cor),
      cover: t.capa_url ?? null,
      modulos: steps.length,
      progress: steps.length ? Math.round((feitas / steps.length) * 100) : 0,
      steps,
      etapas: t.etapas,
    };
  });
}

/* ---------------- Certificados ---------------- */
/** Treinamentos do usuário com progresso e certificado (tela Certificados). */
export async function fetchMeusCertificados(userId: string): Promise<CertificateTraining[]> {
  const [matriculas, certificados] = await Promise.all([
    supabase
      .from("matriculas")
      .select("treinamento_id, progresso, aproveitamento, treinamentos(titulo, duracao_minutos, categorias(nome))")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase.from("certificados").select("id, treinamento_id, codigo, aproveitamento, emitido_em").eq("user_id", userId),
  ]);
  const certs = new Map(check(certificados).map((c: any) => [c.treinamento_id, c]));
  // Treinamento fora do perfil de conteúdo do aluno volta sem dados (RLS): não entra na lista.
  return check(matriculas).filter((m: any) => m.treinamentos).map((m: any) => {
    const cert: any = certs.get(m.treinamento_id);
    return {
      treinamentoId: m.treinamento_id,
      titulo: m.treinamentos?.titulo ?? "",
      categoria: m.treinamentos?.categorias?.nome ?? "",
      cargaHoraria: formatMinutes(m.treinamentos?.duracao_minutos ?? 0),
      cargaHorariaMinutos: Number(m.treinamentos?.duracao_minutos ?? 0),
      progresso: Number(m.progresso),
      aproveitamento: cert ? Number(cert.aproveitamento) : m.aproveitamento === null ? null : Number(m.aproveitamento),
      emitido: Boolean(cert),
      codigo: cert?.codigo ?? null,
      dataEmissao: formatDate(cert?.emitido_em),
    };
  });
}

export async function emitirCertificado(treinamentoId: string) {
  check(await supabase.rpc("emitir_certificado", { p_treinamento_id: treinamentoId }));
}

/* ---------------- Admin: treinamentos ---------------- */
export interface TreinamentoConteudoEdicao extends TrainingModule {
  id?: string;
}

/** Carrega módulos e itens de um treinamento no formato do modal de edição. */
export async function fetchTreinamentoParaEdicao(treinamentoId: string): Promise<TreinamentoConteudoEdicao[]> {
  const rows = check(
    await supabase
      .from("modulos")
      .select("id, ordem, titulo, imagem_url, aulas(id, ordem, titulo, tipo, url, conteudo, duracao_segundos, aula_materiais(id, titulo, arquivo_url, tamanho_bytes, ordem))")
      .eq("treinamento_id", treinamentoId)
      .order("ordem")
      .order("ordem", { referencedTable: "aulas" }),
  );
  const materiaisModulo = await fetchMateriaisDosModulos(rows.map((m: any) => m.id));
  // Quiz ligado a cada aula (itens do tipo quiz mostram o quiz escolhido).
  const quizzesLigados = check(await supabase.from("quizzes").select("id, aula_id").eq("treinamento_id", treinamentoId).not("aula_id", "is", null)) as { id: string; aula_id: string }[];
  const quizPorAula = new Map(quizzesLigados.map((q) => [q.aula_id, q.id]));
  return rows.map((m: any) => ({
    id: m.id,
    titulo: m.titulo,
    imagem: m.imagem_url ?? "",
    materiais: (materiaisModulo[m.id] ?? []).map((mt) => ({ id: mt.id, titulo: mt.titulo, arquivoUrl: mt.arquivo_url, tamanhoBytes: mt.tamanho_bytes })),
    itens: m.aulas.map((a: any) => ({
      id: a.id, tipo: a.tipo, titulo: a.titulo, url: a.url ?? "", texto: a.conteudo ?? "", duracaoSegundos: a.duracao_segundos ?? 0,
      quizId: quizPorAula.get(a.id) ?? "",
      materiais: [...(a.aula_materiais ?? [])].sort((x: any, y: any) => x.ordem - y.ordem).map((mt: any) => ({ id: mt.id, titulo: mt.titulo, arquivoUrl: mt.arquivo_url, tamanhoBytes: mt.tamanho_bytes })),
    })),
  }));
}

const GRADIENTES: [string, string][] = [
  ["#3D6BFF", "#2DD4E8"], ["#9B6BFF", "#3D6BFF"], ["#2DD4E8", "#6E3FD9"],
  ["#3D6BFF", "#9B6BFF"], ["#2DD4E8", "#3D6BFF"], ["#9B6BFF", "#2DD4E8"],
];

/** Remove os materiais retirados e grava nome, link (Google Drive) e ordem.
 *  Serve para aula_materiais (por aula) e modulo_materiais (por módulo).
 *  O link fica em arquivo_url; materiais antigos enviados ao Storage continuam funcionando. */
async function sincronizarMateriais(tabela: "aula_materiais" | "modulo_materiais", coluna: "aula_id" | "modulo_id", donoId: string, materiais: TrainingMaterial[]) {
  const consulta = await supabase.from(tabela).select("id").eq(coluna, donoId);
  if (tabela === "modulo_materiais" && tabelaModuloMateriaisAusente(consulta.error)) {
    if (materiais.length) throw new Error("Para salvar materiais do módulo, rode no Supabase a migration 20260929020000_modulo_materiais.sql.");
    return;
  }
  const existentes = check(consulta).map((m: any) => m.id as string);
  const manter = new Set(materiais.map((m) => m.id).filter(Boolean) as string[]);
  const remover = existentes.filter((id) => !manter.has(id));
  if (remover.length) check(await supabase.from(tabela).delete().in("id", remover));

  for (const material of materiais) {
    const titulo = material.titulo.trim() || "Material de apoio";
    if (!linkValido(material.arquivoUrl?.trim() ?? "")) throw new Error(`O material "${titulo}" precisa de um link válido (https://...).`);
  }
  // Materiais não têm ordem única no banco: dá para gravar todos ao mesmo tempo.
  await emParalelo(materiais, async (material, ordem) => {
    const titulo = material.titulo.trim() || "Material de apoio";
    const arquivoUrl = material.arquivoUrl!.trim();
    if (material.id) {
      check(await supabase.from(tabela).update({ titulo, arquivo_url: arquivoUrl, ordem }).eq("id", material.id));
    } else {
      check(await supabase.from(tabela).insert({ [coluna]: donoId, titulo, arquivo_url: arquivoUrl, ordem }));
    }
  });
}

/** quizzes.aula_id tem "on delete cascade": sem isto, apagar a aula apagaria o quiz.
 *  Soltos da aula, eles voltam a ser avaliação final do treinamento. */
async function desvincularQuizzes(aulaIds: string[]) {
  if (aulaIds.length) check(await supabase.from("quizzes").update({ aula_id: null }).in("aula_id", aulaIds));
}

/** Primeira posição temporária livre (negativa) abaixo de todas as ordens já gravadas. */
function posicaoTemporaria(linhas: { ordem: number }[]) {
  return Math.min(0, ...linhas.map((l) => l.ordem)) - 1;
}

/** Cria ou atualiza o treinamento e sincroniza módulos/aulas preservando os IDs
 *  existentes (assim o progresso dos alunos não se perde ao editar). */
export async function salvarTreinamento(draft: TrainingDraft, categoriaId: string | null, treinamentoId?: string | null) {
  const minutos = parseDuration(draft.dur);
  if (minutos === null) throw new Error("Duração inválida. Use o formato HH:MM (ex.: 02:30).");
  const base = {
    titulo: draft.title.trim(),
    descricao: draft.desc.trim() || null,
    categoria_id: categoriaId,
    nivel: draft.level,
    duracao_minutos: minutos,
    nao_listado: !!draft.naoListado,
    capa_url: draft.capa?.startsWith("data:") ? await uploadArquivo(draft.capa, "treinamentos", "capa.png") : draft.capa || null,
  };

  let id = treinamentoId ?? null;
  if (id) {
    check(await supabase.from("treinamentos").update(base).eq("id", id));
  } else {
    const [g1, g2] = GRADIENTES[Math.floor(Math.random() * GRADIENTES.length)];
    const row = check(
      await supabase
        .from("treinamentos")
        .insert({ ...base, slug: `${slugify(draft.title)}-${crypto.randomUUID().slice(0, 6)}`, icone: "BookOpen", gradiente_inicio: g1, gradiente_fim: g2, created_by: await currentUserId() })
        .select("id")
        .single(),
    );
    id = row.id as string;
  }

  const modulos = draft.modulos as TreinamentoConteudoEdicao[];
  const linhasModulos = check(await supabase.from("modulos").select("id, ordem").eq("treinamento_id", id)) as { id: string; ordem: number }[];
  const existentes = linhasModulos.map((m) => m.id);
  const manter = new Set(modulos.map((m) => m.id).filter(Boolean));
  const remover = existentes.filter((mid: string) => !manter.has(mid));
  if (remover.length) {
    const aulasRemovidas = check(await supabase.from("aulas").select("id").in("modulo_id", remover)).map((a: any) => a.id as string);
    await desvincularQuizzes(aulasRemovidas);
    check(await supabase.from("modulos").delete().in("id", remover));
  }

  // Move para posições temporárias negativas antes de reordenar,
  // senão o unique (treinamento_id, ordem) quebra no meio da troca.
  // Começa abaixo da menor ordem atual: um salvamento interrompido pode ter
  // deixado módulos já em posições negativas (-1, -2...).
  // Cada um vai para uma posição diferente, então as atualizações podem sair juntas.
  const tmp = posicaoTemporaria(linhasModulos);
  await emParalelo([...manter], async (mid, i) => {
    check(await supabase.from("modulos").update({ ordem: tmp - i }).eq("id", mid!));
  });

  // Ligações de quiz ficam para o fim, na ordem dos itens: se o mesmo quiz foi escolhido
  // em duas aulas, vale o último (como antes), sem depender de qual requisição chega primeiro.
  const ligacoesQuiz: { aulaId: string; quizId?: string }[] = [];

  // Os módulos seguem um por vez (uma aula pode ter mudado de módulo); dentro de cada
  // módulo as aulas e os materiais são gravados em paralelo.
  for (const [index, m] of modulos.entries()) {
    const imagem = m.imagem?.startsWith("data:") ? await uploadArquivo(m.imagem, "modulos", "imagem.png") : m.imagem || null;
    const dados = { treinamento_id: id, ordem: index + 1, titulo: m.titulo.trim(), imagem_url: imagem };
    let moduloId = m.id;
    if (moduloId) check(await supabase.from("modulos").update(dados).eq("id", moduloId));
    else moduloId = check(await supabase.from("modulos").insert(dados).select("id").single()).id as string;
    await sincronizarMateriais("modulo_materiais", "modulo_id", moduloId!, m.materiais ?? []);

    const itens = m.itens as (TrainingModule["itens"][number] & { id?: string })[];
    const linhasAulas = check(await supabase.from("aulas").select("id, ordem").eq("modulo_id", moduloId)) as { id: string; ordem: number }[];
    const aulasExistentes = linhasAulas.map((a) => a.id);
    const manterAulas = new Set(itens.map((i) => i.id).filter(Boolean) as string[]);
    const removerAulas = aulasExistentes.filter((aid: string) => !manterAulas.has(aid));
    if (removerAulas.length) {
      await desvincularQuizzes(removerAulas);
      check(await supabase.from("aulas").delete().in("id", removerAulas));
    }
    const tmpAula = posicaoTemporaria(linhasAulas);
    await emParalelo([...manterAulas], async (aid, i) => {
      check(await supabase.from("aulas").update({ ordem: tmpAula - i }).eq("id", aid));
    });

    const aulaIds: string[] = [];
    await emParalelo(itens, async (item, i) => {
      const aula = {
        modulo_id: moduloId,
        ordem: i + 1,
        codigo: `${index + 1}.${i + 1}`,
        titulo: item.titulo.trim(),
        tipo: item.tipo,
        url: item.tipo === "texto" || item.tipo === "quiz" ? null : item.url.trim() || null,
        conteudo: item.tipo === "texto" ? item.texto.trim() : null,
        duracao_segundos: item.tipo === "video" ? Math.max(0, Math.round(item.duracaoSegundos ?? 0)) : 0,
      };
      let aulaId = item.id;
      if (aulaId) check(await supabase.from("aulas").update(aula).eq("id", aulaId));
      else aulaId = check(await supabase.from("aulas").insert(aula).select("id").single()).id as string;
      aulaIds[i] = aulaId!;
      await sincronizarMateriais("aula_materiais", "aula_id", aulaId!, item.materiais ?? []);
    });
    for (const [i, item] of itens.entries()) {
      if (item.tipo === "quiz") ligacoesQuiz.push({ aulaId: aulaIds[i], quizId: item.quizId });
    }
  }

  // Item do tipo quiz: liga o quiz escolhido a esta aula e solta os que estavam nela antes.
  for (const { aulaId, quizId } of ligacoesQuiz) {
    check(await supabase.from("quizzes").update({ aula_id: null }).eq("aula_id", aulaId).neq("id", quizId || "00000000-0000-0000-0000-000000000000"));
    if (quizId) check(await supabase.from("quizzes").update({ aula_id: aulaId, treinamento_id: id }).eq("id", quizId));
  }

  await logAtividade(treinamentoId ? `Treinamento atualizado: ${base.titulo}` : `Novo treinamento criado: ${base.titulo}`, "treinamentos", id);
  return id;
}

/** Admin aprova (aparece para os alunos) ou recusa (volta para o professor ajustar, com o motivo). */
export async function definirAprovacaoTreinamento(id: string, titulo: string, aprovacao: "aprovado" | "recusado", motivo?: string) {
  check(await supabase.from("treinamentos").update({ aprovacao, aprovacao_motivo: aprovacao === "recusado" ? motivo?.trim() || null : null }).eq("id", id));
  await logAtividade(`Treinamento ${aprovacao === "aprovado" ? "aprovado" : "recusado"}: ${titulo}`, "treinamentos", id);
}

export async function excluirTreinamento(id: string, titulo: string) {
  check(await supabase.from("treinamentos").delete().eq("id", id));
  await logAtividade(`Treinamento excluído: ${titulo}`, "treinamentos", id);
}

/* ---------------- Admin: usuários ---------------- */
export async function fetchUsuarios(): Promise<Perfil[]> {
  return check(await supabase.from("profiles").select("*").order("created_at", { ascending: false })) as Perfil[];
}

export async function atualizarUsuario(id: string, patch: Partial<Pick<Perfil, "perfil" | "status" | "perfil_conteudo_id">>) {
  check(await supabase.from("profiles").update(patch).eq("id", id));
}

/** Convida o colaborador: cria o usuário no Auth e envia um link de acesso por e-mail.
 *  O profile é criado pelo trigger handle_new_user (que valida o domínio). */
export async function convidarUsuario(nome: string, email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: {
      shouldCreateUser: true,
      data: { nome: nome.trim() },
      emailRedirectTo: `${window.location.origin}/?definir-senha=1`,
    },
  });
  if (error) throw new Error(error.message);
  await logAtividade(`Usuário convidado: ${nome.trim()}`, "profiles");
}

/* ---------------- Admin: perfis de conteúdo ---------------- */
/** Perfil de conteúdo: define quais treinamentos o aluno enxerga. A regra é aplicada
 *  no banco (RLS, função pode_ver_treinamento); aqui só se lê e grava a configuração. */
export interface PerfilConteudo {
  id: string;
  nome: string;
  descricao: string | null;
  acesso_total: boolean;
  padrao: boolean;
  treinamentoIds: string[];
}

export async function fetchPerfisConteudo(): Promise<PerfilConteudo[]> {
  const rows = check(
    await supabase
      .from("perfis_conteudo")
      .select("id, nome, descricao, acesso_total, padrao, perfil_conteudo_treinamentos(treinamento_id)")
      .order("created_at"),
  );
  return rows.map((p: any) => ({
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    acesso_total: p.acesso_total,
    padrao: p.padrao,
    treinamentoIds: (p.perfil_conteudo_treinamentos ?? []).map((t: any) => t.treinamento_id as string),
  }));
}

export async function salvarPerfilConteudo(perfil: {
  id?: string;
  nome: string;
  descricao: string;
  acesso_total: boolean;
  padrao: boolean;
  treinamentoIds: string[];
}) {
  const dados = { nome: perfil.nome.trim(), descricao: perfil.descricao.trim() || null, acesso_total: perfil.acesso_total };
  let id = perfil.id;
  if (id) check(await supabase.from("perfis_conteudo").update(dados).eq("id", id));
  else id = check(await supabase.from("perfis_conteudo").insert(dados).select("id").single()).id as string;

  // Só um perfil padrão: desmarca o anterior antes de marcar este (índice único parcial).
  if (perfil.padrao) {
    check(await supabase.from("perfis_conteudo").update({ padrao: false }).eq("padrao", true).neq("id", id));
    check(await supabase.from("perfis_conteudo").update({ padrao: true }).eq("id", id));
  } else {
    check(await supabase.from("perfis_conteudo").update({ padrao: false }).eq("id", id));
  }

  // Acesso total ignora a lista; guarda vazia para não confundir ao desmarcar depois.
  const ids = perfil.acesso_total ? [] : [...new Set(perfil.treinamentoIds)];
  const atuais = check(await supabase.from("perfil_conteudo_treinamentos").select("treinamento_id").eq("perfil_id", id)).map((r: any) => r.treinamento_id as string);
  const remover = atuais.filter((t) => !ids.includes(t));
  const incluir = ids.filter((t) => !atuais.includes(t));
  if (remover.length) check(await supabase.from("perfil_conteudo_treinamentos").delete().eq("perfil_id", id).in("treinamento_id", remover));
  if (incluir.length) check(await supabase.from("perfil_conteudo_treinamentos").insert(incluir.map((treinamento_id) => ({ perfil_id: id, treinamento_id }))));

  await logAtividade(`Perfil de conteúdo ${perfil.id ? "atualizado" : "criado"}: ${dados.nome}`, "perfis_conteudo", id);
}

export async function excluirPerfilConteudo(id: string, nome: string) {
  check(await supabase.from("perfis_conteudo").delete().eq("id", id));
  await logAtividade(`Perfil de conteúdo excluído: ${nome}`, "perfis_conteudo", id);
}

/* ---------------- Admin: dashboard ---------------- */
export async function fetchAdminResumo() {
  const row = check(await supabase.from("vw_admin_resumo").select("*").single());
  return {
    usuarios: Number(row.usuarios),
    treinamentos_ativos: Number(row.treinamentos_ativos),
    concluidos: Number(row.concluidos),
    certificados: Number(row.certificados),
  };
}

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Últimos 6 meses (inclui meses sem estudo como 0). */
export async function fetchHorasMensais(now = new Date()): Promise<{ mes: string; horas: number }[]> {
  const rows = check(await supabase.from("vw_horas_mensais").select("mes, horas"));
  const porMes = new Map(rows.map((r: any) => [String(r.mes).slice(0, 7), Number(r.horas)]));
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { mes: MESES[d.getMonth()], horas: porMes.get(key) ?? 0 };
  });
}

export async function fetchTopTreinamentos(limite = 4): Promise<{ name: string; acessos: number }[]> {
  return check(await supabase.from("vw_treinamentos_mais_acessados").select("name, acessos").limit(limite));
}

/** Aulas de um treinamento para selects do admin ("Módulo 1 · Aula 2 — Título"). */
export async function fetchAulasDoTreinamento(treinamentoId: string): Promise<{ id: string; label: string }[]> {
  const modulos = await fetchConteudoTreinamento(treinamentoId);
  return modulos.flatMap((m) => m.aulas.map((a, i) => ({ id: a.id, label: `Módulo ${m.ordem} · Aula ${i + 1} — ${a.titulo}` })));
}

/* ---------------- Quizzes ---------------- */
export interface QuizAlternativaAdmin { id?: string; texto: string; correta: boolean }
export interface QuizPerguntaAdmin { id?: string; enunciado: string; alternativas: QuizAlternativaAdmin[] }
export interface QuizAdmin {
  id: string;
  titulo: string;
  treinamento_id: string | null;
  aula_id: string | null;
  nota_minima: number;
  max_tentativas: number | null;
  status: "publicado" | "rascunho";
  treinamento: string;
  aula: string | null;
  perguntas: QuizPerguntaAdmin[];
}

export async function fetchQuizzesAdmin(): Promise<QuizAdmin[]> {
  const rows = check(
    await supabase
      .from("quizzes")
      .select("id, titulo, treinamento_id, aula_id, nota_minima, max_tentativas, status, treinamentos(titulo), aulas(titulo), perguntas:quiz_perguntas(id, ordem, enunciado, alternativas:quiz_alternativas(id, ordem, texto, correta))")
      .order("created_at", { ascending: false }),
  );
  return rows.map((q: any) => ({
    id: q.id, titulo: q.titulo, treinamento_id: q.treinamento_id, aula_id: q.aula_id,
    nota_minima: Number(q.nota_minima), max_tentativas: q.max_tentativas, status: q.status,
    treinamento: q.treinamentos?.titulo ?? "—",
    aula: q.aulas?.titulo ?? null,
    perguntas: [...(q.perguntas ?? [])].sort((a: any, b: any) => a.ordem - b.ordem).map((p: any) => ({
      id: p.id, enunciado: p.enunciado,
      alternativas: [...(p.alternativas ?? [])].sort((a: any, b: any) => a.ordem - b.ordem).map((a: any) => ({ id: a.id, texto: a.texto, correta: a.correta })),
    })),
  }));
}

export async function salvarQuiz(quiz: {
  id?: string;
  titulo: string;
  treinamento_id: string;
  aula_id: string | null;
  nota_minima: number;
  max_tentativas: number | null;
  status: "publicado" | "rascunho";
  perguntas: QuizPerguntaAdmin[];
}) {
  const dados = {
    titulo: quiz.titulo.trim(), treinamento_id: quiz.treinamento_id, aula_id: quiz.aula_id,
    nota_minima: quiz.nota_minima, max_tentativas: quiz.max_tentativas, status: quiz.status,
  };
  let id = quiz.id;
  if (id) check(await supabase.from("quizzes").update(dados).eq("id", id));
  else id = check(await supabase.from("quizzes").insert(dados).select("id").single()).id as string;

  // Perguntas e alternativas são regravadas (a ordem é única por quiz).
  check(await supabase.from("quiz_perguntas").delete().eq("quiz_id", id));
  for (const [i, p] of quiz.perguntas.entries()) {
    const pergunta = check(await supabase.from("quiz_perguntas").insert({ quiz_id: id, ordem: i + 1, enunciado: p.enunciado.trim() }).select("id").single());
    check(await supabase.from("quiz_alternativas").insert(
      p.alternativas.map((a, j) => ({ pergunta_id: pergunta.id, ordem: j + 1, texto: a.texto.trim(), correta: a.correta })),
    ));
  }
  await logAtividade(`${quiz.id ? "Quiz atualizado" : "Quiz criado"}: ${dados.titulo}`, "quizzes", id);
}

export async function excluirQuiz(id: string) {
  check(await supabase.from("quizzes").delete().eq("id", id));
}

/* Aluno: o quiz chega sem a indicação da alternativa correta (vw_quiz_alternativas_publicas). */
export interface QuizAluno {
  id: string;
  titulo: string;
  nota_minima: number;
  max_tentativas: number | null;
  perguntas: { id: string; enunciado: string; alternativas: { id: string; texto: string }[] }[];
  tentativas: { id: string; nota: number; aprovado: boolean; realizado_em: string }[];
}

/** Quizzes publicados de uma aula (aulaId) ou a avaliação final do treinamento (sem aula). */
export async function fetchQuizzesAluno(filtro: { aulaId: string } | { treinamentoId: string }): Promise<QuizAluno[]> {
  let consulta = supabase
    .from("quizzes")
    .select("id, titulo, nota_minima, max_tentativas, perguntas:quiz_perguntas(id, ordem, enunciado)")
    .eq("status", "publicado")
    .order("created_at");
  consulta = "aulaId" in filtro
    ? consulta.eq("aula_id", filtro.aulaId)
    : consulta.eq("treinamento_id", filtro.treinamentoId).is("aula_id", null);
  const quizzes = check(await consulta) as any[];
  if (!quizzes.length) return [];

  const perguntaIds = quizzes.flatMap((q) => (q.perguntas ?? []).map((p: any) => p.id));
  // Admin lê as tentativas de todos pelo RLS: sem filtrar, mostraria a nota de outra pessoa.
  const userId = await currentUserId();
  const [alternativas, tentativas] = await Promise.all([
    perguntaIds.length
      ? supabase.from("vw_quiz_alternativas_publicas").select("id, pergunta_id, ordem, texto").in("pergunta_id", perguntaIds).order("ordem")
      : Promise.resolve({ data: [], error: null }),
    supabase.from("quiz_tentativas").select("id, quiz_id, nota, aprovado, realizado_em").eq("user_id", userId).in("quiz_id", quizzes.map((q) => q.id)).order("realizado_em", { ascending: false }),
  ]);
  const alts = check(alternativas as any) as any[];
  const tents = check(tentativas as any) as any[];

  return quizzes.map((q) => ({
    id: q.id, titulo: q.titulo, nota_minima: Number(q.nota_minima), max_tentativas: q.max_tentativas,
    perguntas: [...(q.perguntas ?? [])].sort((a: any, b: any) => a.ordem - b.ordem).map((p: any) => ({
      id: p.id, enunciado: p.enunciado,
      alternativas: alts.filter((a) => a.pergunta_id === p.id).map((a) => ({ id: a.id, texto: a.texto })),
    })),
    tentativas: tents.filter((t) => t.quiz_id === q.id).map((t) => ({ id: t.id, nota: Number(t.nota), aprovado: t.aprovado, realizado_em: t.realizado_em })),
  }));
}

/** Correção no servidor (responder_quiz): devolve nota e aprovação. */
export async function responderQuiz(quizId: string, respostas: Record<string, string>): Promise<{ nota: number; aprovado: boolean }> {
  const row = check(await supabase.rpc("responder_quiz", { p_quiz_id: quizId, p_respostas: respostas })) as any;
  return { nota: Number(row.nota), aprovado: row.aprovado };
}
