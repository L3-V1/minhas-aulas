// Coleções lidas de ../conteudo. Um campo errado faz o build falhar com a mensagem do Zod,
// apontando o arquivo, em vez de quebrar a página no navegador.
import { defineCollection, z } from "astro:content";
import { file, glob } from "astro/loaders";
import { load } from "js-yaml";
import * as esquemas from "./lib/esquemas";

const CONTEUDO = "../conteudo";

// "1-serie/cinematica/mru.md" -> "1-serie/cinematica/mru"; "1-serie/trilha.md" -> "1-serie"
const semExtensao = (entrada: string) => entrada.replace(/\.(md|json)$/, "");
const pasta = (entrada: string) => entrada.split("/").slice(0, -1).join("/");

const { texto } = esquemas;

const aulas = defineCollection({
  loader: glob({ base: `${CONTEUDO}/aulas`, pattern: "*.md", generateId: ({ entry }) => semExtensao(entry) }),
  schema: ({ image }) => esquemas.aulaSemImagem.extend({ imagem: image() }),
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
  schema: esquemas.trilha,
});

const modulos = defineCollection({
  loader: glob({ base: `${CONTEUDO}/trilhas`, pattern: "*/*/modulo.md", generateId: ({ entry }) => pasta(entry) }),
  schema: esquemas.modulo,
});

const topicos = defineCollection({
  loader: glob({
    base: `${CONTEUDO}/trilhas`,
    pattern: ["*/*/*.md", "!*/*/modulo.md"],
    generateId: ({ entry }) => semExtensao(entry),
  }),
  schema: esquemas.topico,
});

const animacoes = defineCollection({
  loader: glob({ base: `${CONTEUDO}/animacoes`, pattern: "*.json", generateId: ({ entry }) => semExtensao(entry) }),
  schema: esquemas.animacao,
});

export const collections = { aulas, professor, trilhas, modulos, topicos, animacoes };
