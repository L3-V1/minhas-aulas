// Editor da Apostila: Markdown à esquerda, pré-visualização (KaTeX) à direita, estado e ações.
import { useEffect, useState } from "preact/hooks";
import * as acoes from "../acoes";
import { MSG_FILA, MSG_SITE, usePainel } from "../contexto";
import type { Arquivo, TopicoDados } from "../conteudo";
import { podeApostila } from "../estados";
import { paraHtml } from "../markdown";
import { Confirmar, Selo } from "../ui";

const EXPLICA: Record<string, string> = {
  pedida: "O Claude vai escrever o rascunho no próximo ciclo do worker. Enquanto isso, o texto fica bloqueado.",
  rascunho: "Revise o texto e publique quando estiver pronto. O rascunho não aparece no site.",
  publicada: "Está no site, com o PDF. Editar e salvar atualiza o site.",
  falhou: "O worker não conseguiu escrever o rascunho. Veja o motivo abaixo e peça de novo.",
};

export default function Apostila({ topico }: { topico: Arquivo<TopicoDados> }) {
  const { gh, gravar } = usePainel();
  const estado = topico.dados.apostila;
  const [corpo, setCorpo] = useState(topico.corpo.replace(/^\n+/, ""));
  const [orientacao, setOrientacao] = useState(topico.dados.orientacao_apostila ?? "");
  const [html, setHtml] = useState("");
  const [motivo, setMotivo] = useState<string | null>(null);
  const alterado = corpo.trim() !== topico.corpo.trim();

  useEffect(() => {
    const t = setTimeout(() => paraHtml(corpo).then(setHtml, (e) => setHtml(`<p>Erro na prévia: ${String(e)}</p>`)), 250);
    return () => clearTimeout(t);
  }, [corpo]);

  useEffect(() => {
    if (estado !== "falhou") return;
    gh.ultimoCommit(topico.caminho).then(
      (u) => setMotivo(u ? u.mensagem.split("\n").slice(1).join("\n").trim() || u.mensagem : null),
      () => setMotivo(null),
    );
  }, [estado, topico.caminho]);

  return (
    <section class="bloco apostila-editor">
      <h3>
        Apostila <Selo estado={estado} />
      </h3>
      <p class="dica">{EXPLICA[estado]}</p>
      {estado === "falhou" && <pre class="motivo">{motivo ?? "Lendo o motivo..."}</pre>}

      <div class="editor-duplo">
        <label class="editor-coluna">
          <span>Texto (Markdown; fórmulas entre $...$ ou $$...$$)</span>
          <textarea
            rows={24}
            value={corpo}
            readOnly={estado === "pedida"}
            onInput={(e) => setCorpo((e.target as HTMLTextAreaElement).value)}
          />
        </label>
        <div class="editor-coluna">
          <span>Pré-visualização</span>
          {/* HTML gerado do Markdown sem HTML cru (ver markdown.ts) */}
          <div class="previa apostila" dangerouslySetInnerHTML={{ __html: html || "<p class='vazio'>Sem texto ainda.</p>" }} />
        </div>
      </div>

      <div class="acoes">
        {estado !== "pedida" && (
          <button
            type="button"
            class="botao"
            disabled={!alterado}
            onClick={() => gravar((c) => acoes.salvarApostila(c, topico.id, corpo), estado === "publicada" ? MSG_SITE : "Texto salvo.")}
          >
            Salvar texto
          </button>
        )}
        {podeApostila(estado, "publicar") && (
          <button type="button" class="botao" onClick={() => gravar((c) => acoes.apostila(c, topico.id, "publicar", { corpo }))}>
            {alterado ? "Salvar e publicar" : "Publicar"}
          </button>
        )}
        {podeApostila(estado, "despublicar") && (
          <Confirmar
            rotulo="Despublicar"
            pergunta="Tirar a Apostila do site (volta a rascunho)?"
            confirmar="Sim, despublicar"
            fazer={() => gravar((c) => acoes.apostila(c, topico.id, "despublicar", alterado ? { corpo } : {}))}
          />
        )}
      </div>

      {podeApostila(estado, "pedir") && (
        <div class="pedir-rascunho">
          <h4>Pedir rascunho ao Claude</h4>
          <label>
            Orientação (opcional): exemplos, ênfase, o que evitar
            <textarea rows={3} value={orientacao} onInput={(e) => setOrientacao((e.target as HTMLTextAreaElement).value)} />
          </label>
          {corpo.trim() && <p class="dica">O texto atual será substituído pelo rascunho do Claude.</p>}
          <button type="button" class="botao" onClick={() => gravar((c) => acoes.apostila(c, topico.id, "pedir", { orientacao }), MSG_FILA)}>
            Pedir rascunho ao Claude
          </button>
        </div>
      )}
    </section>
  );
}
