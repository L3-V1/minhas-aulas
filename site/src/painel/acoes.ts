// Cada ação do painel vira uma Gravacao (os arquivos de um commit, a mensagem e os shas
// lidos). Tudo é validado com os esquemas do build antes de sair daqui.
import type { z } from "astro/zod";
import * as esquemas from "../lib/esquemas";
import {
  caminhoAnimacao,
  caminhoAula,
  caminhoModulo,
  caminhoTopico,
  caminhoTrilha,
  AULAS,
  mensagem,
  modulosDe,
  pularCi,
  slugUnico,
  topicosComAnimacao,
  topicosDe,
  animacoesDe,
  type Arquivo,
  type Conteudo,
} from "./conteudo";
import {
  agoraIso,
  aplicarAnimacao,
  aplicarApostila,
  type AcaoAnimacao,
  type AcaoApostila,
  type AnimacaoDados,
  type Roteiro,
} from "./estados";
import { editarMd, lerMd, novoMd, type Dados } from "./frontmatter";
import type { Gravacao } from "./github";

export type Gravar = Gravacao & { pular: boolean };

interface Toque {
  caminho: string;
  depois: string | null;
  base64?: boolean;
}

function textoAtual(c: Conteudo, caminho: string): string | null {
  for (const lista of [c.trilhas, c.modulos, c.topicos, c.aulas, c.animacoes] as Arquivo<unknown>[][]) {
    const a = lista.find((x) => x.caminho === caminho);
    if (a) return a.texto;
  }
  return null;
}

function montar(c: Conteudo, toques: Toque[], descricao: string): Gravar {
  const pular = pularCi(
    toques.map((t) => ({ caminho: t.caminho, antes: textoAtual(c, t.caminho), depois: t.base64 ? "" : t.depois })),
    topicosComAnimacao(c),
  );
  return {
    mudancas: toques.map((t) => ({ caminho: t.caminho, conteudo: t.depois, base64: t.base64 })),
    mensagem: mensagem(descricao, pular),
    esperado: Object.fromEntries(toques.map((t) => [t.caminho, c.shas.get(t.caminho) ?? null])),
    pular,
  };
}

/** Erro do Zod em português simples, com o nome do campo. */
function validar<T extends z.ZodTypeAny>(esquema: T, dados: unknown): z.output<T> {
  const r = esquema.safeParse(dados);
  if (r.success) return r.data;
  const p = r.error.issues[0]!;
  const campo = p.path.join(".");
  const msg = p.code === "too_small" ? "não pode ficar vazio" : p.message;
  throw new Error(campo ? `${campo}: ${msg}` : msg);
}

function validarMd(esquema: z.ZodTypeAny, texto: string) {
  validar(esquema, lerMd(texto).dados);
  return texto;
}

const proxOrdem = (lista: { dados: { ordem: number } }[]) => Math.max(0, ...lista.map((x) => x.dados.ordem)) + 1;
const ultimo = (id: string) => id.split("/").pop()!;
const json = (d: unknown) => JSON.stringify(d, null, 2) + "\n";

function achar<T>(lista: Arquivo<T>[], id: string, nome: string): Arquivo<T> {
  const a = lista.find((x) => x.id === id);
  if (!a) throw new Error(`${nome} ${id} não existe (recarregue o painel)`);
  return a;
}

// -- Trilhas, Módulos e Tópicos ----------------------------------------------------

export function criarTrilha(c: Conteudo, campos: { titulo: string; descricao: string }): Gravar {
  const id = slugUnico(campos.titulo, new Set(c.trilhas.map((t) => t.id)));
  const texto = validarMd(esquemas.trilha, novoMd({ titulo: campos.titulo.trim(), descricao: campos.descricao.trim(), ordem: proxOrdem(c.trilhas) }));
  return montar(c, [{ caminho: caminhoTrilha(id), depois: texto }], `cria a Trilha ${id}`);
}

export function criarModulo(c: Conteudo, trilha: string, campos: { titulo: string; descricao: string }): Gravar {
  achar(c.trilhas, trilha, "Trilha");
  const irmaos = modulosDe(c, trilha);
  const id = `${trilha}/${slugUnico(campos.titulo, new Set(irmaos.map((m) => ultimo(m.id))))}`;
  const dados: Dados = { titulo: campos.titulo.trim(), ...(campos.descricao.trim() && { descricao: campos.descricao.trim() }), ordem: proxOrdem(irmaos) };
  return montar(c, [{ caminho: caminhoModulo(id), depois: validarMd(esquemas.modulo, novoMd(dados)) }], `cria o Módulo ${id}`);
}

export function criarTopico(c: Conteudo, modulo: string, campos: { titulo: string; resumo: string }): Gravar {
  achar(c.modulos, modulo, "Módulo");
  const irmaos = topicosDe(c, modulo);
  const id = `${modulo}/${slugUnico(campos.titulo, new Set(["modulo", ...irmaos.map((t) => ultimo(t.id))]))}`;
  const texto = novoMd({
    titulo: campos.titulo.trim(),
    resumo: campos.resumo.trim(),
    ordem: proxOrdem(irmaos),
    apostila: "rascunho",
    aulas: [],
    animacoes_citadas: [],
  });
  return montar(c, [{ caminho: caminhoTopico(id), depois: validarMd(esquemas.topico, texto) }], `cria o Tópico ${id}`);
}

type TipoArvore = "trilha" | "modulo" | "topico";

const ESTRUTURA = {
  trilha: { lista: (c: Conteudo) => c.trilhas, esquema: esquemas.trilha, nome: "a Trilha", plural: "as Trilhas" },
  modulo: { lista: (c: Conteudo) => c.modulos, esquema: esquemas.modulo, nome: "o Módulo", plural: "os Módulos" },
  topico: { lista: (c: Conteudo) => c.topicos, esquema: esquemas.topico, nome: "o Tópico", plural: "os Tópicos" },
} as const;

/** Troca campos de texto (título, descrição, resumo) de uma Trilha, Módulo ou Tópico. */
export function editarItem(c: Conteudo, tipo: TipoArvore, id: string, campos: Dados): Gravar {
  const e = ESTRUTURA[tipo];
  const a = achar(e.lista(c) as Arquivo<unknown>[], id, e.nome.slice(2));
  const limpos = Object.fromEntries(
    Object.entries(campos).map(([k, v]) => [k, typeof v === "string" ? v.trim() || undefined : v]),
  );
  const texto = validarMd(e.esquema, editarMd(a.texto, limpos));
  return montar(c, [{ caminho: a.caminho, depois: texto }], `edita ${e.nome} ${id}`);
}

function irmaosDe(c: Conteudo, tipo: TipoArvore | "aula", id: string): Arquivo<{ ordem: number }>[] {
  if (tipo === "trilha") return c.trilhas;
  if (tipo === "aula") return c.aulas;
  const pai = id.split("/").slice(0, -1).join("/");
  return tipo === "modulo" ? modulosDe(c, pai) : topicosDe(c, pai);
}

/** Sobe (-1) ou desce (+1) um item e regrava a `ordem` de todos os irmãos (1, 2, 3...) num commit. */
export function mover(c: Conteudo, tipo: TipoArvore | "aula", id: string, sentido: -1 | 1): Gravar {
  const irmaos = [...irmaosDe(c, tipo, id)].sort((a, b) => a.dados.ordem - b.dados.ordem);
  const i = irmaos.findIndex((x) => x.id === id);
  const j = i + sentido;
  if (i < 0 || j < 0 || j >= irmaos.length) throw new Error("não há para onde mover");
  [irmaos[i], irmaos[j]] = [irmaos[j]!, irmaos[i]!];
  const toques: Toque[] = [];
  irmaos.forEach((a, n) => {
    if (a.dados.ordem !== n + 1) toques.push({ caminho: a.caminho, depois: editarMd(a.texto, { ordem: n + 1 }) });
  });
  const pai = id.split("/").slice(0, -1).join("/");
  const descricao =
    tipo === "aula" ? "ordena as Aulas" : tipo === "trilha" ? "ordena as Trilhas" : `ordena ${ESTRUTURA[tipo].plural} de ${pai}`;
  return montar(c, toques, descricao);
}

/** O que impede de excluir (vazio se pode). */
export function motivoParaNaoExcluir(c: Conteudo, tipo: TipoArvore, id: string): string {
  if (tipo === "trilha" && modulosDe(c, id).length) return "tem Módulos";
  if (tipo === "modulo" && topicosDe(c, id).length) return "tem Tópicos";
  if (tipo === "topico") {
    if (animacoesDe(c, id).length) return "tem Animações";
    const t = achar(c.topicos, id, "Tópico");
    if (t.dados.apostila === "publicada") return "a Apostila está publicada";
    if (t.dados.apostila === "pedida") return "a Apostila foi pedida ao Claude";
  }
  return "";
}

export function excluir(c: Conteudo, tipo: TipoArvore, id: string): Gravar {
  const motivo = motivoParaNaoExcluir(c, tipo, id);
  if (motivo) throw new Error(`Não dá para excluir: ${motivo}.`);
  const a = achar(ESTRUTURA[tipo].lista(c) as Arquivo<unknown>[], id, ESTRUTURA[tipo].nome.slice(2));
  return montar(c, [{ caminho: a.caminho, depois: null }], `exclui ${ESTRUTURA[tipo].nome} ${id}`);
}

export function vincularAulas(c: Conteudo, topico: string, aulas: string[]): Gravar {
  const t = achar(c.topicos, topico, "Tópico");
  const validas = aulas.filter((id) => c.aulas.some((a) => a.id === id));
  const texto = validarMd(esquemas.topico, editarMd(t.texto, { aulas: validas }));
  return montar(c, [{ caminho: t.caminho, depois: texto }], `vincula Aulas ao Tópico ${topico}`);
}

export function citarAnimacoes(c: Conteudo, topico: string, ids: string[]): Gravar {
  const t = achar(c.topicos, topico, "Tópico");
  const validas = ids.filter((id) => c.animacoes.some((a) => a.id === id && a.dados.topico_id !== topico));
  const texto = validarMd(esquemas.topico, editarMd(t.texto, { animacoes_citadas: validas }));
  return montar(c, [{ caminho: t.caminho, depois: texto }], `cita Animações no Tópico ${topico}`);
}

// -- Apostila -----------------------------------------------------------------------

export function salvarApostila(c: Conteudo, topico: string, corpo: string): Gravar {
  const t = achar(c.topicos, topico, "Tópico");
  return montar(c, [{ caminho: t.caminho, depois: editarMd(t.texto, {}, corpo) }], `edita a apostila de ${topico}`);
}

const DESCRICAO_APOSTILA: Record<AcaoApostila, string> = {
  pedir: "pede a apostila de",
  publicar: "publica a apostila de",
  despublicar: "despublica a apostila de",
};

/** Pedir (com orientação), publicar ou despublicar; `corpo` grava junto o texto do editor. */
export function apostila(c: Conteudo, topico: string, acao: AcaoApostila, extra: { orientacao?: string; corpo?: string } = {}): Gravar {
  const t = achar(c.topicos, topico, "Tópico");
  const estado = aplicarApostila(t.dados.apostila, acao);
  const corpo = extra.corpo ?? t.corpo;
  if (acao === "publicar" && !corpo.trim()) throw new Error("A Apostila está vazia: escreva ou peça o rascunho antes de publicar.");
  const mudancas: Dados = { apostila: estado };
  if (acao === "pedir") mudancas.orientacao_apostila = extra.orientacao?.trim() || undefined;
  const texto = validarMd(esquemas.topico, editarMd(t.texto, mudancas, extra.corpo));
  return montar(c, [{ caminho: t.caminho, depois: texto }], `${DESCRICAO_APOSTILA[acao]} ${topico}`);
}

// -- Animações ----------------------------------------------------------------------

export interface PedidoAnimacao {
  topico: string;
  titulo: string;
  objetivo: string;
  publico: string;
  minutos: 1 | 2 | 3;
}

export function pedirAnimacao(c: Conteudo, p: PedidoAnimacao, agora: Date): Gravar {
  achar(c.topicos, p.topico, "Tópico");
  if (![1, 2, 3].includes(p.minutos)) throw new Error("a duração vai de 1 a 3 min");
  const id = slugUnico(p.titulo, new Set(c.animacoes.map((a) => a.id)));
  const dados = {
    id,
    topico_id: p.topico,
    topico: p.titulo.trim(),
    objetivo: p.objetivo.trim(),
    publico: p.publico.trim(),
    duracao_alvo: `${p.minutos} min`,
    estado: "pedida",
    comentarios: [],
    atualizado_em: agoraIso(agora),
  };
  validar(esquemas.animacaoPainel, dados);
  return montar(c, [{ caminho: caminhoAnimacao(id), depois: json(dados) }], `pede a animação ${id}`);
}

const DESCRICAO_ANIMACAO: Record<AcaoAnimacao, string> = {
  editarRoteiro: "edita o roteiro de",
  aprovarRoteiro: "aprova o roteiro de",
  gerarDeNovo: "pede outro roteiro de",
  aprovarPublicar: "aprova a animação",
  pedirAjuste: "pede ajuste na animação",
  descartar: "descarta a animação",
  tentarDeNovo: "tenta de novo a animação",
};

export function animacao(
  c: Conteudo,
  id: string,
  acao: AcaoAnimacao,
  extra: { texto?: string; roteiro?: Roteiro },
  agora: Date,
): Gravar {
  const a = achar(c.animacoes, id, "Animação");
  const nova: AnimacaoDados = aplicarAnimacao(a.dados, acao, { ...extra, agora });
  if (acao === "editarRoteiro" || acao === "aprovarRoteiro") validar(esquemas.roteiro, nova.roteiro);
  validar(esquemas.animacaoPainel, nova);
  return montar(c, [{ caminho: a.caminho, depois: json(nova) }], `${DESCRICAO_ANIMACAO[acao]} ${id}`);
}

// -- Aulas --------------------------------------------------------------------------

export interface CamposAula {
  titulo: string;
  descricao: string;
  video: string;
  /** JPEG em base64, já reduzido no navegador. */
  imagem?: string;
}

/** Cadastra (sem `id`) ou edita uma Aula; a imagem vai no mesmo commit que o .md. */
export function salvarAula(c: Conteudo, id: string | null, campos: CamposAula): Gravar {
  const textos = { titulo: campos.titulo.trim(), descricao: campos.descricao.trim(), video: campos.video.trim() };
  if (id === null) {
    if (!campos.imagem) throw new Error("Escolha uma imagem para a Aula.");
    const novo = slugUnico(campos.titulo, new Set(c.aulas.map((a) => a.id)));
    const imagem = `./img/${novo}.jpg`;
    const texto = validarMd(esquemas.aula, novoMd({ titulo: textos.titulo, descricao: textos.descricao, imagem, video: textos.video, ordem: proxOrdem(c.aulas) }));
    return montar(
      c,
      [
        { caminho: `${AULAS}img/${novo}.jpg`, depois: campos.imagem, base64: true },
        { caminho: caminhoAula(novo), depois: texto },
      ],
      `cadastra a Aula ${novo}`,
    );
  }
  const a = achar(c.aulas, id, "Aula");
  const toques: Toque[] = [];
  const mudancas: Dados = { ...textos };
  if (campos.imagem) {
    const imagem = `./img/${id}.jpg`;
    toques.push({ caminho: `${AULAS}img/${id}.jpg`, depois: campos.imagem, base64: true });
    const antiga = a.dados.imagem;
    const usadaPorOutra = c.aulas.some((o) => o.id !== id && o.dados.imagem === antiga);
    if (antiga !== imagem && !usadaPorOutra && c.shas.has(AULAS + antiga.slice(2))) {
      toques.push({ caminho: AULAS + antiga.slice(2), depois: null });
    }
    mudancas.imagem = imagem;
  }
  const texto = validarMd(esquemas.aula, editarMd(a.texto, mudancas));
  toques.push({ caminho: a.caminho, depois: texto });
  return montar(c, toques, `edita a Aula ${id}`);
}
