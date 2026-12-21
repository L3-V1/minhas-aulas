// @ts-check
import { defineConfig } from "astro/config";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

import preact from "@astrojs/preact";

export default defineConfig({
  site: "https://l3-v1.github.io",
  base: "/minhas-aulas",
  trailingSlash: "always",

  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  },

  vite: {
    // O conteúdo (../conteudo) e os tokens (../worker/tema) ficam fora de site/.
    server: { fs: { allow: [".."] } },
  },

  integrations: [preact()],
});