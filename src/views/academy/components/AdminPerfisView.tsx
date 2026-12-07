import { fecharAoClicarFora } from "@/lib/overlay";
import { useState } from "react";
import RequiredMark from "@/components/RequiredMark";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { theme as palette } from "@/styles/theme";
import { Layers, Pencil, PlusCircle, Search, Trash2, X } from "lucide-react";
import { keys, usePerfisConteudo } from "@/hooks/use-academy";
import * as repo from "@/data/academy-repository";

const perfilCss = `
  .admin-perfil-icon { border:0; background:transparent; cursor:pointer; padding:5px; color:#111; }
  .admin-perfil-tag { display:inline-flex; align-items:center; min-height:22px; padding:0 8px; border:1px solid #d9d9d9; border-radius:999px; background:#fff; color:#444; font-size:10.5px; margin-left:6px; }
  .admin-perfil-opcao { display:flex; align-items:flex-start; gap:9px; padding:10px 12px; border:1px solid #e4e4e4; border-radius:9px; background:#fafafa; cursor:pointer; font-size:12.5px; }
  .admin-perfil-opcao input { margin-top:2px; }
  .admin-perfil-lista { display:flex; flex-direction:column; max-height:320px; overflow-y:auto; border:1px solid #e4e4e4; border-radius:9px; }
  .admin-perfil-curso { display:flex; align-items:center; gap:9px; padding:8px 12px; border-bottom:1px solid #eee; font-size:12.5px; cursor:pointer; }
  .admin-perfil-curso:last-child { border-bottom:0; }
  .admin-perfil-curso small { color:#888; margin-left:auto; white-space:nowrap; }
  .admin-perfil-busca { display:flex; align-items:center; gap:8px; padding:0 10px; min-height:34px; border:1px solid #ddd; border-radius:8px; background:#fff; color:#777; margin-bottom:8px; }
  .admin-perfil-busca input { width:100%; border:0; outline:0; background:transparent; font:400 12.5px Inter,sans-serif; color:#111; }
`;

interface AdminPerfisViewProps {
  trainings: { id: string; title: string; cat: string; status: string }[];
  /** Quantos usuários estão em cada perfil (id → total). */
  usuariosPorPerfil: Record<string, number>;
}

const formInicial = { id: "", nome: "", descricao: "", acesso_total: false, padrao: false, treinamentoIds: [] as string[] };

export default function AdminPerfisView({ trainings, usuariosPorPerfil }: AdminPerfisViewProps) {
  const queryClient = useQueryClient();
  const { data: perfis = [] } = usePerfisConteudo(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(formInicial);
  const [busca, setBusca] = useState("");
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const nomeRepetido = perfis.some((p) => p.id !== form.id && p.nome.trim().toLowerCase() === form.nome.trim().toLowerCase());
  const erroNome = form.nome.trim().length < 2 ? "Informe o nome do perfil." : nomeRepetido ? "Já existe um perfil com esse nome." : null;

  const termo = busca.trim().toLowerCase();
  const cursosFiltrados = trainings.filter((t) => !termo || t.title.toLowerCase().includes(termo) || t.cat.toLowerCase().includes(termo));
  const todosFiltradosMarcados = cursosFiltrados.length > 0 && cursosFiltrados.every((t) => form.treinamentoIds.includes(t.id));

  function abrirNovo() {
    setForm(formInicial);
    setBusca("");
    setTentou(false);
    setShowModal(true);
  }

  function abrirEdicao(p: repo.PerfilConteudo) {
    setForm({ id: p.id, nome: p.nome, descricao: p.descricao ?? "", acesso_total: p.acesso_total, padrao: p.padrao, treinamentoIds: p.treinamentoIds });
    setBusca("");
    setTentou(false);
    setShowModal(true);
  }

  function alternarCurso(id: string) {
    setForm((f) => ({ ...f, treinamentoIds: f.treinamentoIds.includes(id) ? f.treinamentoIds.filter((t) => t !== id) : [...f.treinamentoIds, id] }));
  }

  function alternarTodosFiltrados() {
    const ids = cursosFiltrados.map((t) => t.id);
    setForm((f) => ({
      ...f,
      treinamentoIds: todosFiltradosMarcados ? f.treinamentoIds.filter((t) => !ids.includes(t)) : [...new Set([...f.treinamentoIds, ...ids])],
    }));
  }

  function invalidar() {
    queryClient.invalidateQueries({ queryKey: keys.perfisConteudo });
    queryClient.invalidateQueries({ queryKey: keys.usuarios });
    queryClient.invalidateQueries({ queryKey: keys.logs });
  }

  async function salvar() {
    setTentou(true);
    if (erroNome || salvando) return;
    setSalvando(true);
    try {
      await repo.salvarPerfilConteudo({ ...form, id: form.id || undefined });
      toast.success(form.id ? "Perfil atualizado" : "Perfil criado");
      invalidar();
      setShowModal(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(p: repo.PerfilConteudo) {
    const total = usuariosPorPerfil[p.id] ?? 0;
    const aviso = total
      ? `\n\n${total} ${total === 1 ? "usuário está" : "usuários estão"} nesse perfil e ${total === 1 ? "ficará" : "ficarão"} sem perfil (vendo todos os treinamentos) até você escolher outro.`
      : "";
    if (!window.confirm(`Excluir o perfil "${p.nome}"?${aviso}`)) return;
    try {
      await repo.excluirPerfilConteudo(p.id, p.nome);
      toast.success("Perfil excluído");
      invalidar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  const resumoAcesso = (p: repo.PerfilConteudo) =>
    p.acesso_total ? "Todos os treinamentos" : `${p.treinamentoIds.length} ${p.treinamentoIds.length === 1 ? "treinamento" : "treinamentos"}`;

  return (
    <>
      <style>{perfilCss}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 18, marginBottom: 18 }}>
        <div>
          <h1 className="nexa-heading" style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Perfis de conteúdo</h1>
          <p style={{ margin: "4px 0 0", color: palette.textMuted, fontSize: 13 }}>Escolha quais treinamentos cada perfil de aluno pode ver. O perfil do aluno é definido na tela Usuários.</p>
        </div>
        <button className="nexa-btn-primary" type="button" onClick={abrirNovo}><PlusCircle size={15} /> Novo perfil</button>
      </div>

      <div className="nexa-card" style={{ padding: 18 }}>
        <table className="nexa-table">
          <thead><tr><th>Perfil</th><th>Acesso</th><th>Usuários</th><th></th></tr></thead>
          <tbody>
            {perfis.length === 0 && (
              <tr><td colSpan={4} style={{ color: palette.textMuted, textAlign: "center", padding: 24 }}>Nenhum perfil cadastrado.</td></tr>
            )}
            {perfis.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong style={{ fontSize: 12.5 }}>{p.nome}</strong>
                  {p.padrao && <span className="admin-perfil-tag">Padrão para novos usuários</span>}
                  {p.descricao && <div style={{ marginTop: 3, color: palette.textFaint, fontSize: 11 }}>{p.descricao}</div>}
                </td>
                <td style={{ fontSize: 12 }}>{resumoAcesso(p)}</td>
                <td style={{ fontSize: 12 }}>{usuariosPorPerfil[p.id] ?? 0}</td>
                <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                  <button className="admin-perfil-icon" type="button" title="Editar" onClick={() => abrirEdicao(p)}><Pencil size={15} /></button>
                  <button className="admin-perfil-icon" type="button" title="Excluir" onClick={() => excluir(p)}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="nexa-certificate-overlay" style={{ display: "flex", alignItems: "center", justifyContent: "center", zIndex: 75 }} {...fecharAoClicarFora(() => setShowModal(false))}>
          <div className="nexa-card nexa-scroll" style={{ width: "min(680px, calc(100vw - 32px))", maxHeight: "calc(100vh - 48px)", overflowY: "auto", padding: 22 }} onClick={(event) => event.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div>
                <div className="nexa-section-title">{form.id ? "Editar perfil" : "Novo perfil"}</div>
                <div style={{ marginTop: 4, color: palette.textFaint, fontSize: 11.5 }}>Alunos desse perfil só veem os treinamentos marcados (catálogo, aulas, trilhas e materiais). Administradores sempre veem tudo.</div>
              </div>
              <button className="nexa-btn-ghost" type="button" onClick={() => setShowModal(false)}><X size={15} /></button>
            </div>

            <div style={{ display: "grid", gap: 14 }}>
              <label>
                <span className="nexa-label">Nome do perfil<RequiredMark /></span>
                <input className="nexa-input" placeholder="Ex: Área de Negócio" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
                {tentou && erroNome && <small style={{ color: "#c2414f" }}>{erroNome}</small>}
              </label>
              <label>
                <span className="nexa-label">Descrição</span>
                <input className="nexa-input" placeholder="Para quem é esse perfil" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
              </label>

              <label className="admin-perfil-opcao">
                <input type="checkbox" checked={form.acesso_total} onChange={(e) => setForm({ ...form, acesso_total: e.target.checked })} />
                <span><strong>Acesso total</strong><br /><span style={{ color: palette.textFaint, fontSize: 11.5 }}>Vê todos os treinamentos, inclusive os que forem criados depois.</span></span>
              </label>
              <label className="admin-perfil-opcao">
                <input type="checkbox" checked={form.padrao} onChange={(e) => setForm({ ...form, padrao: e.target.checked })} />
                <span><strong>Padrão para novos usuários</strong><br /><span style={{ color: palette.textFaint, fontSize: 11.5 }}>Quem se cadastrar entra nesse perfil. Só um perfil pode ser o padrão.</span></span>
              </label>

              {!form.acesso_total && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                    <span className="nexa-label" style={{ margin: 0 }}>Treinamentos liberados ({form.treinamentoIds.length})</span>
                    <button className="nexa-btn-ghost" type="button" style={{ fontSize: 11.5, padding: "4px 8px" }} onClick={alternarTodosFiltrados} disabled={cursosFiltrados.length === 0}>
                      {todosFiltradosMarcados ? "Desmarcar todos" : "Marcar todos"}{termo ? " da busca" : ""}
                    </button>
                  </div>
                  <div className="admin-perfil-busca"><Search size={14} /><input placeholder="Buscar treinamento ou categoria..." value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
                  <div className="admin-perfil-lista">
                    {cursosFiltrados.length === 0 && <div style={{ padding: 16, color: palette.textMuted, fontSize: 12, textAlign: "center" }}>Nenhum treinamento encontrado.</div>}
                    {cursosFiltrados.map((t) => (
                      <label key={t.id} className="admin-perfil-curso">
                        <input type="checkbox" checked={form.treinamentoIds.includes(t.id)} onChange={() => alternarCurso(t.id)} />
                        <span>{t.title}{t.status !== "ativo" && <span style={{ color: palette.textFaint }}> · inativo</span>}</span>
                        <small>{t.cat}</small>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 9, marginTop: 20 }}>
              <button className="nexa-btn-ghost" type="button" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="nexa-btn-primary" type="button" onClick={salvar} disabled={salvando}><Layers size={14} /> {salvando ? "Salvando..." : form.id ? "Salvar alterações" : "Criar perfil"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
