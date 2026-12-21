// Manifesto lido por scripts/gerar-pdfs.mjs: uma entrada por Tópico com Apostila publicada.
import type { APIRoute } from "astro";
import { topicosComApostila, urlImprimir, urlPdf } from "../lib/conteudo";

export const GET: APIRoute = async () => {
  const topicos = await topicosComApostila();
  const pdfs = topicos.map((t) => ({ id: t.id, pagina: urlImprimir(t.id), pdf: urlPdf(t.id) }));
  return new Response(JSON.stringify(pdfs, null, 2), { headers: { "Content-Type": "application/json" } });
};
