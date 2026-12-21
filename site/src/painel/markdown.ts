// Pré-visualização da Apostila com o mesmo pipeline do site (Astro usa GFM e smartypants por
// padrão; astro.config.mjs acrescenta remark-math e rehype-katex). HTML cru no Markdown é
// descartado (remark-rehype sem allowDangerousHtml), então a prévia não executa nada.
import rehypeKatex from "rehype-katex";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import remarkSmartypants from "remark-smartypants";
import { unified } from "unified";

const processador = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkSmartypants)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeKatex)
  .use(rehypeStringify);

export async function paraHtml(markdown: string): Promise<string> {
  return String(await processador.process(markdown));
}
