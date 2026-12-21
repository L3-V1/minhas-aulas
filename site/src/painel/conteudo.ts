// O conteúdo do repositório montado no navegador a partir da árvore do Git: Trilhas, Módulos,
// Tópicos, Aulas e Animações, com o sha de cada arquivo (para detectar edição concorrente).
import type { z } from "astro/zod";
import * as esquemas from "../lib/esquemas";
import type { AnimacaoDados } from "./estados";
import { lerMd } from "./frontmatter";

export type TrilhaDados = z.output<typeof esquemas.trilha>;
export type ModuloDados = z.output<typeof esquemas.modulo>;
export type TopicoDados = z.output<typeof esquemas.topico>;
export type AulaDados = z.output<typeof esquemas.aula>;

export interface Entrada {
  caminho: string;
  sha: string;
}

export interface Arquivo<T> {
  /** "1-serie", "1-serie/cinematica", "1-serie/cinematica/mru", "feira-de-ciencias", "mru-introducao" */
  id: string;
  caminho: string;
  sha: string;
  texto: string;
  dados: T;
  corpo: string;
}

export interface Conteudo {
  /** Commit da main que foi lido. */
  base: string;
  /** sha de cada arquivo da árvore (imagens incluídas). */
  shas: Map<string, string>;
  trilhas: Arquivo<TrilhaDados>[];
  modulos: Arquivo<ModuloDados>[];
  topicos: Arquivo<TopicoDados>[];
  aulas: Arquivo<AulaDados>[];
  animacoes: Arquivo<AnimacaoDados>[];
  /** Arquivos que não passaram no esquema: o painel mostra e não os edita. */
  erros: string[];
}

export const RAIZ = "conteudo/";
export const TRILHAS = "conteudo/trilhas/";
export const AULAS = "conteudo/aulas/";
export const ANIMACOES = "conteudo/animacoes/";

type Tipo = "trilha" | "modulo" | "topico" | "aula" | "animacao";

/** Qual coleção um caminho é, e o id dentro dela; null se o painel não lê o arquivo. */
export function classificar(caminho: string): { tipo: Tipo; id: string } | null {
  let m: RegExpExecArray | null;
  if ((m = /^conteudo\/trilhas\/([^/]+)\/trilha\.md$/.exec(caminho))) return { tipo: "trilha", id: m[1]! };
  if ((m = /^conteudo\/trilhas\/([^/]+\/[^/]+)\/modulo\.md$/.exec(caminho))) return { tipo: "modulo", id: m[1]! };
  if ((m = /^conteudo\/trilhas\/([^/]+\/[^/]+\/[^/]+)\.md$/.exec(caminho))) return { tipo: "topico", id: m[1]! };
  if ((m = /^conteudo\/aulas\/([^/]+)\.md$/.exec(caminho))) return { tipo: "aula", id: m[1]! };
  if ((m = /^conteudo\/animacoes\/([^/]+)\.json$/.exec(caminho))) return { tipo: "animacao", id: m[1]! };
  return null;
}

export const caminhoTrilha = (id: string) => `${TRILHAS}${id}/trilha.md`;
export const caminhoModulo = (id: string) => `${TRILHAS}${id}/modulo.md`;
export const caminhoTopico = (id: string) => `${TRILHAS}${id}.md`;
export const caminhoAula = (id: string) => `${AULAS}${id}.md`;
export const caminhoAnimacao = (id: string) => `${ANIMACOES}${id}.json`;

const ESQUEMAS = {
  trilha: esquemas.trilha,
  modulo: esquemas.modulo,
  topico: esquemas.topico,
  aula: esquemas.aula,
  // na leitura, o esquema do site; ao gravar, acoes.ts exige o animacaoPainel
  animacao: esquemas.animacao,
} as const;

const porOrdem = <T extends { dados: { ordem: number } }>(a: T, b: T) => a.dados.ordem - b.dados.ordem;

/** Monta o Conteudo com a árvore (todas as entradas) e os textos já baixados dos arquivos lidos. */
export function montarConteudo(base: string, entradas: Entrada[], textos: Map<string, string>): Conteudo {
  const c: Conteudo = {
    base,
    shas: new Map(entradas.map((e) => [e.caminho, e.sha])),
    trilhas: [],
    modulos: [],
    topicos: [],
    aulas: [],
    animacoes: [],
    erros: [],
  };
  const listas = { trilha: c.trilhas, modulo: c.modulos, topico: c.topicos, aula: c.aulas, animacao: c.animacoes };

  for (const { caminho, sha } of entradas) {
    const tipo = classificar(caminho);
    const texto = textos.get(caminho);
    if (!tipo || texto === undefined) continue;
    try {
      const { dados, corpo } = tipo.tipo === "animacao" ? { dados: JSON.parse(texto), corpo: "" } : lerMd(texto);
      const r = ESQUEMAS[tipo.tipo].safeParse(dados);
      if (!r.success) {
        const p = r.error.issues[0]!;
        throw new Error(`${p.path.join(".") || "arquivo"}: ${p.message}`);
      }
      // Animação: guarda o JSON inteiro (o worker grava campos que o esquema não lista).
      const final = tipo.tipo === "animacao" ? { comentarios: [], ...dados } : r.data;
      (listas[tipo.tipo] as Arquivo<unknown>[]).push({ id: tipo.id, caminho, sha, texto, dados: final, corpo });
    } catch (e) {
      c.erros.push(`${caminho}: ${(e as Error).message}`);
    }
  }
  c.trilhas.sort(porOrdem);
  c.modulos.sort(porOrdem);
  c.topicos.sort(porOrdem);
  c.aulas.sort(porOrdem);
  c.animacoes.sort((a, b) => a.id.localeCompare(b.id));
  return c;
}

/** Arquivos cujo texto o painel precisa baixar. */
export const precisaLer = (caminho: string) => classificar(caminho) !== null;

export const modulosDe = (c: Conteudo, trilha: string) => c.modulos.filter((m) => m.id.split("/")[0] === trilha);
export const topicosDe = (c: Conteudo, modulo: string) =>
  c.topicos.filter((t) => t.id.split("/").slice(0, 2).join("/") === modulo);
export const animacoesDe = (c: Conteudo, topico: string) => c.animacoes.filter((a) => a.dados.topico_id === topico);
export const publicadas = (c: Conteudo) => c.animacoes.filter((a) => a.dados.estado === "publicada" && a.dados.drive_id);

/** Tópicos com alguma Animação publicada (visíveis no site mesmo sem Apostila publicada). */
export const topicosComAnimacao = (c: Conteudo) => new Set(publicadas(c).map((a) => a.dados.topico_id!));

// -- slugs ---------------------------------------------------------------------

/** "Movimento Retilíneo Uniforme (MRU)" -> "movimento-retilineo-uniforme-mru" */
export function slug(titulo: string): string {
  const s = titulo
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "item";
}

export function slugUnico(titulo: string, existentes: Set<string>): string {
  const base = slug(titulo);
  if (!existentes.has(base)) return base;
  let n = 2;
  while (existentes.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

// -- commits -------------------------------------------------------------------

export interface Toque {
  caminho: string;
  /** Texto antes (null: arquivo novo) e depois (null: arquivo apagado). */
  antes: string | null;
  depois: string | null;
}

function topicoPublico(texto: string | null, id: string, comAnimacao: Set<string>) {
  if (comAnimacao.has(id)) return true;
  if (texto === null) return false;
  try {
    return lerMd(texto).dados.apostila === "publicada";
  } catch {
    return true; // na dúvida, deixa o deploy rodar
  }
}

/**
 * `[skip ci]` quando a mudança não altera o site público: tudo em conteudo/animacoes/ (a
 * publicação passa pelo worker) e Tópicos que não estão nem ficam visíveis.
 */
export function pularCi(toques: Toque[], comAnimacao: Set<string>): boolean {
  return toques.every((t) => {
    if (t.caminho.startsWith(ANIMACOES)) return true;
    const tipo = classificar(t.caminho);
    if (tipo?.tipo !== "topico") return false;
    return !topicoPublico(t.antes, tipo.id, comAnimacao) && !topicoPublico(t.depois, tipo.id, comAnimacao);
  });
}

export const mensagem = (descricao: string, pular: boolean) =>
  `chore(conteudo): ${descricao}${pular ? " [skip ci]" : ""}`;
