// Gera o PDF de cada Apostila publicada, depois do `astro build`.
// Sobe `astro preview`, lê o manifesto /pdfs.json, imprime cada página /imprimir/ no Chromium
// e grava o PDF em dist/trilhas/<trilha>/<modulo>/<topico>/apostila.pdf.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(raiz, "dist");
const porta = Number(process.env.PORTA_PDF ?? 4329);
const base = "/minhas-aulas/";
const origem = `http://localhost:${porta}`;

async function esperarServidor(url, tentativas = 100) {
  for (let i = 0; i < tentativas; i++) {
    try {
      const resposta = await fetch(url);
      if (resposta.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`astro preview não respondeu em ${url}`);
}

const servidor = spawn(join(raiz, "node_modules", ".bin", "astro"), ["preview", "--port", String(porta)], {
  cwd: raiz,
  stdio: ["ignore", "ignore", "inherit"],
});

let navegador;
try {
  await esperarServidor(`${origem}${base}pdfs.json`);
  const pdfs = await (await fetch(`${origem}${base}pdfs.json`)).json();
  navegador = await chromium.launch();
  const pagina = await navegador.newPage();

  for (const { id, pagina: caminho, pdf } of pdfs) {
    const resposta = await pagina.goto(origem + caminho, { waitUntil: "networkidle" });
    if (!resposta?.ok()) throw new Error(`${caminho} respondeu ${resposta?.status()}`);
    await pagina.evaluate(() => document.fonts.ready);
    const saida = join(dist, pdf.slice(base.length));
    await mkdir(dirname(saida), { recursive: true });
    await pagina.pdf({ path: saida, format: "A4", printBackground: true, preferCSSPageSize: true });
    console.log(`PDF da Apostila ${id}: ${saida.slice(raiz.length + 1)}`);
  }
  if (pdfs.length === 0) console.log("Nenhuma Apostila publicada: nenhum PDF gerado.");
} finally {
  await navegador?.close();
  servidor.kill();
}
