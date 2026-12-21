// Esquemas do conteúdo, usados pelo build (content.config.ts) e pelo painel antes de gravar:
// o painel nunca grava algo que o build recusaria. `image()` só existe no build; lá a Aula
// ganha o campo `imagem` com image(), aqui ele é o caminho relativo ("./img/x.jpg").
import { z } from "astro/zod";

export const texto = z.string().trim().min(1);

export const estadosApostila = ["pedida", "rascunho", "publicada", "falhou"] as const;

export const estadosAnimacao = [
  "pedida",
  "roteiro_em_revisao",
  "roteiro_aprovado",
  "produzindo",
  "em_revisao",
  "ajuste_pedido",
  "aprovada",
  "publicada",
  "descartada",
  "pausada",
  "falhou",
] as const;

export const aulaSemImagem = z.object({
  titulo: texto,
  descricao: texto,
  video: z.string().url({ message: "video precisa ser um link completo (https://...)" }),
  ordem: z.number(),
});

/** A Aula como o painel grava: imagem é um caminho em conteudo/aulas/img/. */
export const aula = aulaSemImagem.extend({
  imagem: z.string().regex(/^\.\/img\/[a-z0-9-]+\.(jpg|jpeg|png|webp)$/, { message: "imagem fora de ./img/" }),
});

export const trilha = z.object({ titulo: texto, descricao: texto, ordem: z.number() });

export const modulo = z.object({ titulo: texto, descricao: texto.optional(), ordem: z.number() });

export const topico = z.object({
  titulo: texto,
  resumo: texto,
  ordem: z.number(),
  // pedida -> rascunho (worker) -> publicada (Professor); falhou se o worker não conseguiu.
  apostila: z.enum(estadosApostila),
  orientacao_apostila: z.string().optional(),
  aulas: z.array(z.string()).default([]),
  animacoes_citadas: z.array(z.string()).default([]),
});

export const cena = z.object({ fala: texto, visual: texto });
export const roteiro = z.object({ titulo: texto, cenas: z.array(cena).min(1) });

// O worker grava muitos outros campos; o site valida só os que usa.
export const animacao = z
  .object({
    id: texto,
    topico_id: z.string().optional(),
    estado: z.string(),
    roteiro: z.object({ titulo: texto }).passthrough().nullable().optional(),
    drive_id: z.string().nullable().optional(),
  })
  .passthrough();

/** O que o painel exige a mais ao gravar uma Animação (o worker lê esses campos). */
export const animacaoPainel = animacao.and(
  z.object({
    topico_id: texto,
    topico: texto,
    objetivo: texto,
    publico: texto,
    estado: z.enum(estadosAnimacao),
    roteiro: roteiro.nullable().optional(),
    comentarios: z.array(z.object({ texto: texto, em: texto })).default([]),
  }),
);
