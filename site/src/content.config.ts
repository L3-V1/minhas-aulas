// Coleções lidas de ../conteudo. Um campo errado faz o build falhar com a mensagem do Zod,
// apontando o arquivo, em vez de quebrar a página no navegador.
import { defineCollection, z } from "astro:content";
import { file, glob } from "astro/loaders";
import { load } from "js-yaml";

const CONTEUDO = "../conteudo";

// "1-serie/cinematica/mru.md" -> "1-serie/cinematica/mru"; "1-serie/trilha.md" -> "1-serie"
const semExtensao = (entrada: string) => entrada.replace(/\.(md|json)$/, "");
const pasta = (entrada: string) => entrada.split("/").slice(0, -1).join("/");

const texto = z.string().trim().min(1);

const aulas = defineCollection({
  loader: glob({ base: `${CONTEUDO}/aulas`, pattern: "*.md", generateId: ({ entry }) => semExtensao(entry) }),
  schema: ({ image }) =>
    z.object({
      titulo: texto,
      descricao: texto,
      imagem: image(),
      video: z.string().url({ message: "video precisa ser um link completo (https://...)" }),
      ordem: z.number(),
    }),
});

const professor = defineCollection({
  // O arquivo é um único objeto; o loader file() espera uma lista com id.
  loader: file(`${CONTEUDO}/professor.yaml`, {
    parser: (conteudo) => [{ ...(load(conteudo) as object), id: "professor" }],
  }),
  schema: ({ image }) =>
    z.object({
      nome: texto,
      disciplina: texto,
      escola: texto,
      apresentacao: texto,
      foto: image().optional(),
      email: z.string().email().optional().or(z.literal("")),
      sobre: z.array(texto).optional(),
      comoTrabalho: z.array(z.object({ titulo: texto, texto })).optional(),
      chamadaContato: z.string().optional(),
    }),
});

const trilhas = defineCollection({
  loader: glob({ base: `${CONTEUDO}/trilhas`, pattern: "*/trilha.md", generateId: ({ entry }) => pasta(entry) }),
  schema: z.object({ titulo: texto, descricao: texto, ordem: z.number() }),
});

const modulos = defineCollection({
  loader: glob({ base: `${CONTEUDO}/trilhas`, pattern: "*/*/modulo.md", generateId: ({ entry }) => pasta(entry) }),
  schema: z.object({ titulo: texto, descricao: texto.optional(), ordem: z.number() }),
});

const topicos = defineCollection({
  loader: glob({
    base: `${CONTEUDO}/trilhas`,
    pattern: ["*/*/*.md", "!*/*/modulo.md"],
    generateId: ({ entry }) => semExtensao(entry),
  }),
  schema: z.object({
    titulo: texto,
    resumo: texto,
    ordem: z.number(),
    // pedida -> rascunho (worker) -> publicada (Professor); falhou se o worker não conseguiu.
    apostila: z.enum(["pedida", "rascunho", "publicada", "falhou"]),
    orientacao_apostila: z.string().optional(),
    aulas: z.array(z.string()).default([]),
    animacoes_citadas: z.array(z.string()).default([]),
  }),
});

// O worker grava muitos outros campos; o site valida só os que usa.
const animacoes = defineCollection({
  loader: glob({ base: `${CONTEUDO}/animacoes`, pattern: "*.json", generateId: ({ entry }) => semExtensao(entry) }),
  schema: z
    .object({
      id: texto,
      topico_id: z.string().optional(),
      estado: z.string(),
      roteiro: z.object({ titulo: texto }).passthrough().nullable().optional(),
      drive_id: z.string().nullable().optional(),
    })
    .passthrough(),
});

export const collections = { aulas, professor, trilhas, modulos, topicos, animacoes };
