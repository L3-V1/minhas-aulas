// A Fila do worker vista do painel: itens acionáveis e em andamento, do mais antigo para o
// mais novo (data do último commit de cada arquivo, a mesma regra do worker).
import { useEffect, useState } from "preact/hooks";
import { dataHora, haQuanto, usePainel } from "../contexto";
import { itensFila, pcParado, type ItemFila } from "../estados";
import type { UltimoCommit } from "../github";
import { Selo, Vazio } from "../ui";

const CANDIDATOS = ["pedida", "roteiro_aprovado", "ajuste_pedido", "aprovada", "pausada", "produzindo"];

export default function Fila() {
  const { c, gh, recarregar } = usePainel();
  const [itens, setItens] = useState<ItemFila[] | null>(null);
  const [worker, setWorker] = useState<UltimoCommit | null | undefined>(undefined);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const animacoes = c.animacoes.filter((a) => CANDIDATOS.includes(a.dados.estado));
        const topicos = c.topicos.filter((t) => t.dados.apostila === "pedida");
        const caminhos = [...animacoes, ...topicos].map((x) => x.caminho);
        const [datas, ultimo] = await Promise.all([
          Promise.all(caminhos.map(async (p) => [p, await gh.ultimoCommit(p)] as const)),
          gh.ultimoDoWorker(),
        ]);
        if (!vivo) return;
        const mapa = new Map(datas.filter(([, u]) => u).map(([p, u]) => [p, new Date(u!.data).getTime()]));
        setItens(itensFila(animacoes, topicos, mapa, new Date()));
        setWorker(ultimo);
      } catch (e) {
        if (vivo) setErro((e as Error).message);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [c.base]);

  const link = (i: ItemFila) => (i.tipo === "animacao" ? `#animacao/${i.id}` : `#topico/${i.id}`);

  return (
    <section>
      <h2>Fila</h2>
      <p class="subtitulo-painel">
        O worker roda a cada 5 min no PC do Levi e atende um item por vez, o mais antigo primeiro.{" "}
        <button type="button" class="botao-texto" onClick={recarregar}>
          Atualizar
        </button>
      </p>
      {erro && (
        <p class="aviso-painel erro" role="alert">
          Não consegui ler a Fila: {erro}
        </p>
      )}
      {worker !== undefined && (
        <p>
          Último commit do worker:{" "}
          {worker ? (
            <>
              {dataHora(worker.data)} ({haQuanto(new Date(worker.data).getTime())}): <code>{worker.mensagem.split("\n")[0]}</code>
            </>
          ) : (
            "nenhum ainda"
          )}
        </p>
      )}
      {itens && pcParado(itens, new Date()) && (
        <p class="aviso-painel erro" role="alert">
          O PC do Levi parece desligado: a geração continua quando ele ligar.
        </p>
      )}
      {itens === null && !erro && <p class="painel-carregando">Lendo a Fila...</p>}
      {itens?.length === 0 && <Vazio>Nada na Fila: nenhum pedido esperando o worker.</Vazio>}
      {itens && itens.length > 0 && (
        <ol class="fila">
          {itens.map((i) => (
            <li key={i.caminho} class={i.emAndamento ? "em-andamento" : ""}>
              <div>
                <a href={link(i)}>{i.titulo}</a> <span class="dica">({i.tipo === "animacao" ? "Animação" : "Apostila"})</span>{" "}
                <Selo estado={i.estado} />
              </div>
              <div class="dica">
                {i.acao}
                {i.pausadaAte && <> · pausado até {dataHora(i.pausadaAte)}</>}
                {i.desde !== null && <> · na Fila {haQuanto(i.desde)}</>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
