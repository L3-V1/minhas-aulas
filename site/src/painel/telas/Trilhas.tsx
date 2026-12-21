// Árvore editável: Trilhas → Módulos → Tópicos. Criar, editar, ordenar e excluir (só vazios).
import { useState } from "preact/hooks";
import * as acoes from "../acoes";
import { usePainel } from "../contexto";
import { modulosDe, topicosDe, type Arquivo } from "../conteudo";
import { Confirmar, Formulario, Ordenar, Selo, Vazio, type Campo } from "../ui";

type Tipo = "trilha" | "modulo" | "topico";

const CAMPOS: Record<Tipo, Campo[]> = {
  trilha: [
    { nome: "titulo", rotulo: "Título", obrigatorio: true },
    { nome: "descricao", rotulo: "Descrição", multilinha: true, obrigatorio: true },
  ],
  modulo: [
    { nome: "titulo", rotulo: "Título", obrigatorio: true },
    { nome: "descricao", rotulo: "Descrição", multilinha: true },
  ],
  topico: [
    { nome: "titulo", rotulo: "Título", obrigatorio: true },
    { nome: "resumo", rotulo: "Resumo", multilinha: true, obrigatorio: true, dica: "Uma ou duas frases: aparece embaixo do título." },
  ],
};

function Item({ tipo, arq, primeiro, ultimo }: { tipo: Tipo; arq: Arquivo<any>; primeiro: boolean; ultimo: boolean }) {
  const { c, gravar } = usePainel();
  const [editando, setEditando] = useState(false);
  const motivo = acoes.motivoParaNaoExcluir(c, tipo, arq.id);
  const texto = arq.dados.descricao ?? arq.dados.resumo;

  if (editando)
    return (
      <Formulario
        campos={CAMPOS[tipo]}
        inicial={{ titulo: arq.dados.titulo, descricao: arq.dados.descricao ?? "", resumo: arq.dados.resumo ?? "" }}
        enviar={async (v) => {
          const campos = tipo === "topico" ? { titulo: v.titulo, resumo: v.resumo } : { titulo: v.titulo, descricao: v.descricao };
          const ok = await gravar((c) => acoes.editarItem(c, tipo, arq.id, campos));
          if (ok) setEditando(false);
          return ok;
        }}
        cancelar={() => setEditando(false)}
      />
    );

  return (
    <div class={`item item--${tipo}`}>
      <div class="item-texto">
        {tipo === "topico" ? (
          <a class="item-titulo" href={`#topico/${arq.id}`}>
            {arq.dados.titulo}
          </a>
        ) : (
          <span class="item-titulo">{arq.dados.titulo}</span>
        )}
        {tipo === "topico" && (
          <span class="item-estado">
            Apostila: <Selo estado={arq.dados.apostila} />
          </span>
        )}
        {texto && tipo !== "topico" && <p class="item-descricao">{texto}</p>}
      </div>
      <div class="item-acoes">
        <Ordenar nome={arq.dados.titulo} primeiro={primeiro} ultimo={ultimo} mover={(s) => gravar((c) => acoes.mover(c, tipo, arq.id, s))} />
        {tipo === "topico" ? (
          <a class="botao-texto" href={`#topico/${arq.id}`}>
            Abrir
          </a>
        ) : (
          <button type="button" class="botao-texto" onClick={() => setEditando(true)}>
            Editar
          </button>
        )}
        {motivo ? (
          <span class="dica" title={`Não dá para excluir: ${motivo}`}>
            não dá para excluir: {motivo}
          </span>
        ) : (
          <Confirmar
            rotulo="Excluir"
            pergunta={`Excluir "${arq.dados.titulo}"?`}
            confirmar="Sim, excluir"
            fazer={() => gravar((c) => acoes.excluir(c, tipo, arq.id))}
          />
        )}
      </div>
    </div>
  );
}

function Novo({ rotulo, tipo, criar }: { rotulo: string; tipo: Tipo; criar: (v: Record<string, string>) => Promise<boolean> }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto)
    return (
      <button type="button" class="botao-texto novo" onClick={() => setAberto(true)}>
        + {rotulo}
      </button>
    );
  return (
    <div class="novo-formulario">
      <h4>{rotulo}</h4>
      <Formulario
        campos={CAMPOS[tipo]}
        rotuloEnviar="Criar"
        enviar={async (v) => {
          const ok = await criar(v);
          if (ok) setAberto(false);
          return ok;
        }}
        cancelar={() => setAberto(false)}
      />
    </div>
  );
}

export default function Trilhas() {
  const { c, gravar } = usePainel();
  return (
    <section>
      <h2>Trilhas</h2>
      <p class="subtitulo-painel">
        Trilha → Módulo → Tópico. Um Tópico aparece no site quando tem a Apostila publicada ou uma Animação publicada.
      </p>
      {c.trilhas.length === 0 && <Vazio>Nenhuma Trilha ainda. Crie a primeira abaixo.</Vazio>}
      <ol class="arvore">
        {c.trilhas.map((t, i) => {
          const modulos = modulosDe(c, t.id);
          return (
            <li key={t.id}>
              <Item tipo="trilha" arq={t} primeiro={i === 0} ultimo={i === c.trilhas.length - 1} />
              <ol>
                {modulos.map((m, j) => {
                  const topicos = topicosDe(c, m.id);
                  return (
                    <li key={m.id}>
                      <Item tipo="modulo" arq={m} primeiro={j === 0} ultimo={j === modulos.length - 1} />
                      <ol>
                        {topicos.length === 0 && <li class="vazio">Nenhum Tópico neste Módulo.</li>}
                        {topicos.map((tp, k) => (
                          <li key={tp.id}>
                            <Item tipo="topico" arq={tp} primeiro={k === 0} ultimo={k === topicos.length - 1} />
                          </li>
                        ))}
                      </ol>
                      <Novo
                        rotulo="Novo Tópico"
                        tipo="topico"
                        criar={(v) => gravar((c) => acoes.criarTopico(c, m.id, { titulo: v.titulo!, resumo: v.resumo! }))}
                      />
                    </li>
                  );
                })}
              </ol>
              <Novo
                rotulo="Novo Módulo"
                tipo="modulo"
                criar={(v) => gravar((c) => acoes.criarModulo(c, t.id, { titulo: v.titulo!, descricao: v.descricao! }))}
              />
            </li>
          );
        })}
      </ol>
      <Novo rotulo="Nova Trilha" tipo="trilha" criar={(v) => gravar((c) => acoes.criarTrilha(c, { titulo: v.titulo!, descricao: v.descricao! }))} />
    </section>
  );
}
