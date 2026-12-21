// Uma Animação, com o que dá para fazer em cada estado: revisar o Roteiro, assistir ao
// rascunho e aprovar, pedir ajuste ou descartar, tentar de novo depois de uma falha.
import { useState } from "preact/hooks";
import * as acoes from "../acoes";
import { dataHora, MSG_FILA, usePainel } from "../contexto";
import { duracaoAceita, duracaoSegundos, NOMES_ESTADO, type AcaoAnimacao, type Roteiro } from "../estados";
import { Confirmar, Selo, Vazio } from "../ui";

const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const minSeg = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s`;

const AGUARDANDO: Record<string, string> = {
  pedida: "Na Fila: o worker vai gerar o Roteiro.",
  roteiro_aprovado: "Roteiro aprovado. O worker vai produzir o vídeo e enviá-lo ao Drive (leva uns 20 min).",
  produzindo: "O worker está trabalhando nesta Animação agora.",
  ajuste_pedido: "Ajuste pedido. O worker vai refazer o vídeo com o comentário.",
  aprovada: "Aprovada. O worker vai publicar no Drive e no site.",
  descartada: "Descartada. Nada mais acontece com ela.",
};

function EditorRoteiro({ id, inicial }: { id: string; inicial: Roteiro }) {
  const { gravar } = usePainel();
  const [r, setR] = useState<Roteiro>(() => structuredClone(inicial));
  const segundos = duracaoSegundos(r.cenas);
  const aceita = duracaoAceita(segundos);
  const vazia = !r.titulo.trim() || r.cenas.length === 0 || r.cenas.some((c) => !c.fala.trim() || !c.visual.trim());
  const alterado = JSON.stringify(r) !== JSON.stringify(inicial);

  const mudarCena = (i: number, campo: "fala" | "visual", valor: string) =>
    setR({ ...r, cenas: r.cenas.map((c, j) => (j === i ? { ...c, [campo]: valor } : c)) });
  const moverCena = (i: number, s: -1 | 1) => {
    const cenas = [...r.cenas];
    [cenas[i], cenas[i + s]] = [cenas[i + s]!, cenas[i]!];
    setR({ ...r, cenas });
  };
  const fazer = (acao: AcaoAnimacao, msg?: string) => gravar((c) => acoes.animacao(c, id, acao, { roteiro: r }, new Date()), msg);

  return (
    <section class="bloco">
      <h3>Roteiro</h3>
      <div class="campo">
        <label for="roteiro-titulo">Título da Animação</label>
        <input id="roteiro-titulo" value={r.titulo} onInput={(e) => setR({ ...r, titulo: (e.target as HTMLInputElement).value })} />
      </div>
      <ol class="cenas">
        {r.cenas.map((cena, i) => (
          <li key={i} class="cena">
            <div class="cena-topo">
              <strong>Cena {i + 1}</strong>
              <span class="ordenar">
                <button type="button" class="botao-icone" disabled={i === 0} onClick={() => moverCena(i, -1)} aria-label={`Subir cena ${i + 1}`}>
                  ↑
                </button>
                <button
                  type="button"
                  class="botao-icone"
                  disabled={i === r.cenas.length - 1}
                  onClick={() => moverCena(i, 1)}
                  aria-label={`Descer cena ${i + 1}`}
                >
                  ↓
                </button>
              </span>
              <button
                type="button"
                class="botao-texto perigo"
                disabled={r.cenas.length === 1}
                onClick={() => setR({ ...r, cenas: r.cenas.filter((_, j) => j !== i) })}
              >
                Remover
              </button>
            </div>
            <label>
              Fala (o que a narração diz)
              <textarea rows={4} value={cena.fala} onInput={(e) => mudarCena(i, "fala", (e.target as HTMLTextAreaElement).value)} />
            </label>
            <label>
              Visual (o que aparece na tela)
              <textarea rows={3} value={cena.visual} onInput={(e) => mudarCena(i, "visual", (e.target as HTMLTextAreaElement).value)} />
            </label>
          </li>
        ))}
      </ol>
      <button type="button" class="botao-texto novo" onClick={() => setR({ ...r, cenas: [...r.cenas, { fala: "", visual: "" }] })}>
        + Adicionar cena
      </button>
      <p class={aceita ? "duracao" : "duracao fora"} aria-live="polite">
        Duração estimada: {minSeg(segundos)} (150 palavras por minuto).
        {!aceita && " Fora do limite de 1 a 3 min: encurte ou alongue as falas antes de aprovar."}
      </p>
      {vazia && <p class="erro-campo">Toda cena precisa de fala e visual, e o Roteiro precisa de título.</p>}
      <div class="acoes">
        <button type="button" class="botao" disabled={!alterado || vazia} onClick={() => fazer("editarRoteiro", "Roteiro salvo.")}>
          Salvar Roteiro
        </button>
        <button type="button" class="botao" disabled={!aceita || vazia} onClick={() => fazer("aprovarRoteiro", MSG_FILA)}>
          {alterado ? "Salvar e aprovar Roteiro" : "Aprovar Roteiro"}
        </button>
        <Confirmar
          rotulo="Gerar de novo"
          pergunta="Jogar fora este Roteiro e pedir outro ao Claude?"
          confirmar="Sim, gerar outro"
          fazer={() => gravar((c) => acoes.animacao(c, id, "gerarDeNovo", {}, new Date()), MSG_FILA)}
        />
      </div>
    </section>
  );
}

function RoteiroLeitura({ r }: { r: Roteiro }) {
  return (
    <details class="bloco">
      <summary>Roteiro ({r.cenas.length} cenas, {minSeg(duracaoSegundos(r.cenas))})</summary>
      <ol class="cenas">
        {r.cenas.map((c, i) => (
          <li key={i}>
            <p>{c.fala}</p>
            <p class="dica">{c.visual}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Video({ driveId, titulo }: { driveId: string; titulo: string }) {
  return (
    <div class="animacao-video">
      <iframe
        src={`https://drive.google.com/file/d/${driveId}/preview`}
        title={`Animação: ${titulo}`}
        allow="autoplay; fullscreen"
        allowFullScreen
      />
    </div>
  );
}

export default function Animacao({ id }: { id: string }) {
  const { c, gravar } = usePainel();
  const [ajuste, setAjuste] = useState("");
  const [erroAjuste, setErroAjuste] = useState("");
  const a = c.animacoes.find((x) => x.id === id);
  if (!a)
    return (
      <Vazio>
        Animação não encontrada. <a href="#animacoes">Voltar às Animações</a>
      </Vazio>
    );
  const d = a.dados;
  const topico = c.topicos.find((t) => t.id === d.topico_id);
  const titulo = d.roteiro?.titulo || d.topico || id;
  const fazer = (acao: AcaoAnimacao, msg?: string) => gravar((c) => acoes.animacao(c, id, acao, {}, new Date()), msg);

  return (
    <article>
      <nav class="migalhas" aria-label="Você está em">
        <a href="#animacoes">Animações</a> › {topico ? <a href={`#topico/${topico.id}`}>{topico.dados.titulo}</a> : d.topico_id}
      </nav>
      <h2>{titulo}</h2>
      <p>
        <Selo estado={d.estado} /> {d.atualizado_em && <span class="dica">atualizada em {dataHora(d.atualizado_em)}</span>}
      </p>
      <dl class="ficha">
        <dt>Assunto</dt>
        <dd>{d.topico}</dd>
        <dt>Objetivo</dt>
        <dd>{d.objetivo}</dd>
        <dt>Público</dt>
        <dd>{d.publico}</dd>
        {d.duracao_alvo && (
          <>
            <dt>Duração</dt>
            <dd>{d.duracao_alvo}</dd>
          </>
        )}
      </dl>

      {AGUARDANDO[d.estado] && <p class="aviso-painel">{AGUARDANDO[d.estado]}</p>}

      {d.estado === "pausada" && (
        <p class="aviso-painel">
          Limite de uso do Claude: pausado até {d.pausada_ate ? dataHora(d.pausada_ate) : "?"}. Depois disso o worker retoma sozinho
          ({NOMES_ESTADO[d.estado_anterior ?? ""] ?? d.estado_anterior}).
        </p>
      )}

      {d.estado === "falhou" && (
        <section class="bloco">
          <h3>O que deu errado</h3>
          <pre class="motivo">{d.motivo_falha || "sem motivo registrado"}</pre>
          <div class="acoes">
            <button type="button" class="botao" onClick={() => fazer("tentarDeNovo", MSG_FILA)}>
              Tentar de novo
            </button>
            <Confirmar rotulo="Descartar" pergunta="Descartar esta Animação?" confirmar="Sim, descartar" fazer={() => fazer("descartar")} />
          </div>
        </section>
      )}

      {d.estado === "roteiro_em_revisao" && d.roteiro && <EditorRoteiro key={a.sha} id={id} inicial={d.roteiro} />}

      {d.estado === "em_revisao" && d.drive_id && (
        <section class="bloco">
          <h3>Rascunho do vídeo</h3>
          <p class="dica">
            O rascunho fica na pasta Rascunhos do Drive do Levi: só abre para quem tem acesso a ela. Se aparecer "Pedir acesso", entre no
            Google com a conta que recebeu o compartilhamento.
          </p>
          <Video driveId={d.drive_id} titulo={titulo} />
          <div class="acoes">
            <button type="button" class="botao" onClick={() => fazer("aprovarPublicar", MSG_FILA)}>
              Aprovar e publicar
            </button>
            <Confirmar
              rotulo="Descartar"
              pergunta="Descartar esta Animação? O vídeo não vai ao site."
              confirmar="Sim, descartar"
              fazer={() => fazer("descartar")}
            />
          </div>
          <form
            class="formulario"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (!ajuste.trim()) return setErroAjuste("Escreva o que precisa mudar no vídeo.");
              setErroAjuste("");
              const ok = await gravar((c) => acoes.animacao(c, id, "pedirAjuste", { texto: ajuste }, new Date()), MSG_FILA);
              if (ok) setAjuste("");
            }}
          >
            <div class="campo">
              <label for="ajuste">Pedir ajuste</label>
              <textarea
                id="ajuste"
                rows={3}
                value={ajuste}
                aria-invalid={erroAjuste ? true : undefined}
                onInput={(e) => setAjuste((e.target as HTMLTextAreaElement).value)}
              />
              <small class="dica">O ajuste muda só o vídeo; o Roteiro (as falas) continua o mesmo.</small>
              {erroAjuste && <small class="erro-campo">{erroAjuste}</small>}
            </div>
            <button class="botao" type="submit">
              Pedir ajuste
            </button>
          </form>
        </section>
      )}

      {d.estado === "publicada" && d.drive_id && (
        <section class="bloco">
          <h3>Publicada</h3>
          <Video driveId={d.drive_id} titulo={titulo} />
          {topico && (
            <p>
              <a href={`${base}trilhas/${topico.id}/`} target="_blank" rel="noopener">
                Ver no site
              </a>
            </p>
          )}
        </section>
      )}

      {d.estado !== "roteiro_em_revisao" && d.roteiro && <RoteiroLeitura r={d.roteiro} />}

      {d.comentarios.length > 0 && (
        <section class="bloco">
          <h3>Ajustes pedidos</h3>
          <ul class="lista">
            {d.comentarios.map((k, i) => (
              <li key={i}>
                {k.texto} <span class="dica">({dataHora(k.em)})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
