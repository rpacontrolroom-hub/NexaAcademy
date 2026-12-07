import { Download, ExternalLink, FileText } from "lucide-react";
import { downloadDireto, driveFileId, formatBytes, linkValido } from "@/lib/format";
import { baixarArquivoDrive } from "@/lib/drive-client";

/** CSS das linhas de material (lista com borda, ícone, nome, tamanho e baixar). Os temas sobrescrevem as cores. */
export const materialCss = `
  .lesson-material-list { overflow:hidden; border:1px solid #e4e4e4; border-radius:9px; }
  .lesson-material-row { display:grid; grid-template-columns:20px minmax(0,1fr) auto 18px; align-items:center; gap:8px; min-height:43px; padding:0 11px; color:#555; border-bottom:1px solid #e8e8e8; font-size:10.5px; }
  .lesson-material-row:last-child { border-bottom:0; }
  .lesson-material-size { color:#777; font-size:9.5px; }
  .lesson-no-material { padding:24px; color:#777; text-align:center; font-size:11px; }
  .lesson-material-row a { color:inherit; }
`;

export interface MaterialLinha {
  id: string;
  titulo: string;
  arquivo_url: string | null;
  tamanho_bytes: number | null;
}

/** O Storage do Supabase força o download com `?download=<nome>`; mantém a extensão original. */
function linkDownload(url: string, titulo: string) {
  const extensao = url.split("?")[0].match(/\.[a-z0-9]+$/i)?.[0] ?? "";
  const nome = titulo.toLowerCase().endsWith(extensao.toLowerCase()) ? titulo : `${titulo}${extensao}`;
  return `${url}${url.includes("?") ? "&" : "?"}download=${encodeURIComponent(nome)}`;
}

/** Uma linha de material: o nome abre o arquivo; o ícone da direita baixa (ou abre, se for link comum). */
export default function MaterialRow({ material }: { material: MaterialLinha }) {
  const url = material.arquivo_url && linkValido(material.arquivo_url) ? material.arquivo_url : null;
  const direto = url ? downloadDireto(url) : null;
  return (
    <div className="lesson-material-row">
      <FileText size={14} />
      {url ? <a href={url} target="_blank" rel="noreferrer">{material.titulo}</a> : <span>{material.titulo}</span>}
      <span className="lesson-material-size">{formatBytes(material.tamanho_bytes)}</span>
      {/* Storage (antigo) e Drive/Docs/Slides baixam direto; outros links abrem em nova aba. */}
      {!url ? (
        <Download size={13} style={{ opacity: 0.3 }} />
      ) : url.includes("/storage/v1/object/") ? (
        <a href={linkDownload(url, material.titulo)} aria-label={`Baixar ${material.titulo}`}><Download size={13} /></a>
      ) : direto ? (
        <a
          href={direto}
          onClick={(e) => {
            // Baixa pelo servidor (conta de serviço, sem login do Google); se falhar, segue o link do Drive.
            const id = driveFileId(url);
            if (!id) return;
            e.preventDefault();
            baixarArquivoDrive(id).catch(() => window.open(direto, "_blank"));
          }}
          aria-label={`Baixar ${material.titulo}`}
          title="Baixar"
        >
          <Download size={13} />
        </a>
      ) : (
        <a href={url} target="_blank" rel="noreferrer" aria-label={`Abrir ${material.titulo}`}><ExternalLink size={13} /></a>
      )}
    </div>
  );
}
