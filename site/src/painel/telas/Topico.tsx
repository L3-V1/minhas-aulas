// Um Tópico: título e resumo, a Apostila, as Animações dele, as Aulas vinculadas e as
// Animações citadas de outros Tópicos (sempre por seleção, nunca por texto livre).
import { useState } from "preact/hooks";
import * as acoes from "../acoes";
import { usePainel } from "../contexto";
import { animacoesDe, publicadas } from "../conteudo";
import { Formulario, Selo, Vazio } from "../ui";
import Apostila from "./Apostila";
import PedirAnimacao from "./PedirAnimacao";

function Selecao({
  titulo,
  opcoes,
  marcados,
  salvar,
  vazio,
}: {
  titulo: string;
  opcoes: { id: string; rotulo: string }[];
  marcados: string[];
  salvar: (ids: string[]) => void;
  vazio: string;
}) {
  const [escolha, setEscolha] = useState(marcados);
  const mudou = escolha.length !== marcados.length || escolha.some((x) => !marcados.includes(x));
  return (
    <section class="bloco">
      <h3>{titulo}</h3>
      {opcoes.length === 0 ? (
        <Vazio>{vazio}</Vazio>
      ) : (
        <>
          <ul class="opcoes">
            {opcoes.map((o) => (
              <li key={o.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={escolha.includes(o.id)}
                    onChange={(e) =>
                      setEscolha((e.target as HTMLInputElement).checked ? [...escolha, o.id] : escolha.filter((x) => x !== o.id))
                    }
                  />{" "}
                  {o.rotulo}
                </label>
              </li>
            ))}
          </ul>
          <button type="button" class="botao" disabled={!mudou} onClick={() => salvar(escolha)}>
            Salvar
          </button>
        </>
      )}
    </section>
  );
}

export default function Topico({ id }: { id: string }) {
  const { c, gravar } = usePainel();
  const [editando, setEditando] = useState(false);
  const t = c.topicos.find((x) => x.id === id);
  if (!t)
    return (
      <Vazio>
        Tópico não encontrado. <a href="#trilhas">Voltar às Trilhas</a>
      </Vazio>
    );
  const [idTrilha, idModulo] = id.split("/");
  const trilha = c.trilhas.find((x) => x.id === idTrilha);
  const modulo = c.modulos.find((x) => x.id === `${idTrilha}/${idModulo}`);
  const proprias = animacoesDe(c, id);
  const deOutros = publicadas(c).filter((a) => a.dados.topico_id !== id);
  const tituloDe = (topicoId?: string) => c.topicos.find((x) => x.id === topicoId)?.dados.titulo ?? topicoId;

  return (
    <article>
      <nav class="migalhas" aria-label="Você está em">
        <a href="#trilhas">Trilhas</a> › {trilha?.dados.titulo} › {modulo?.dados.titulo}
      </nav>
      {editando ? (
        <Formulario
          campos={[
            { nome: "titulo", rotulo: "Título", obrigatorio: true },
            { nome: "resumo", rotulo: "Resumo", multilinha: true, obrigatorio: true },
          ]}
          inicial={{ titulo: t.dados.titulo, resumo: t.dados.resumo }}
          enviar={async (v) => {
            const ok = await gravar((c) => acoes.editarItem(c, "topico", id, { titulo: v.titulo, resumo: v.resumo }));
            if (ok) setEditando(false);
            return ok;
          }}
          cancelar={() => setEditando(false)}
        />
      ) : (
        <header class="topico-cabecalho">
          <h2>{t.dados.titulo}</h2>
          <p>{t.dados.resumo}</p>
          <button type="button" class="botao-texto" onClick={() => setEditando(true)}>
            Editar título e resumo
          </button>
          <p class="dica">Endereço fixo: /trilhas/{id}/ (não muda se o título mudar).</p>
        </header>
      )}

      <Apostila key={`${t.sha}`} topico={t} />

      <section class="bloco">
        <h3>Animações deste Tópico</h3>
        {proprias.length === 0 ? (
          <Vazio>Nenhuma Animação ainda.</Vazio>
        ) : (
          <ul class="lista">
            {proprias.map((a) => (
              <li key={a.id}>
                <a href={`#animacao/${a.id}`}>{a.dados.roteiro?.titulo || a.dados.topico}</a> <Selo estado={a.dados.estado} />
              </li>
            ))}
          </ul>
        )}
        <PedirAnimacao topicoFixo={id} />
      </section>

      <Selecao
        key={`aulas-${t.sha}`}
        titulo="Aulas relacionadas"
        opcoes={[...c.aulas].reverse().map((a) => ({ id: a.id, rotulo: a.dados.titulo }))}
        marcados={t.dados.aulas}
        salvar={(ids) => gravar((c) => acoes.vincularAulas(c, id, ids))}
        vazio="Nenhuma Aula cadastrada."
      />

      <Selecao
        key={`citadas-${t.sha}`}
        titulo="Animações citadas de outros Tópicos"
        opcoes={deOutros.map((a) => ({ id: a.id, rotulo: `${a.dados.roteiro?.titulo || a.id} (de ${tituloDe(a.dados.topico_id)})` }))}
        marcados={t.dados.animacoes_citadas}
        salvar={(ids) => gravar((c) => acoes.citarAnimacoes(c, id, ids))}
        vazio="Nenhuma Animação publicada em outros Tópicos."
      />
    </article>
  );
}
