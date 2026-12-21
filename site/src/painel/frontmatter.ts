// Frontmatter dos .md de conteudo/ sem reformatar: o documento YAML é editado no lugar
// (parseDocument → set → toString), então comentários como `# RASCUNHO`, aspas e a ordem
// dos campos ficam como estavam. Mesma garantia de worker/worker/topico.py.
import { Document, isScalar, parseDocument, Scalar } from "yaml";

const SEPARADOR = /^---\n([\s\S]*?\n)?---\n?/;
const OPCOES = { lineWidth: 0 } as const;

export type Dados = Record<string, unknown>;

function partir(texto: string) {
  const m = SEPARADOR.exec(texto);
  if (!m) throw new Error("arquivo sem frontmatter entre '---'");
  return { fm: m[1] ?? "", corpo: texto.slice(m[0].length) };
}

export function lerMd(texto: string): { dados: Dados; corpo: string } {
  const { fm, corpo } = partir(texto);
  const doc = parseDocument(fm);
  if (doc.errors.length) throw new Error(`frontmatter inválido: ${doc.errors[0]!.message}`);
  return { dados: (doc.toJS() as Dados | null) ?? {}, corpo };
}

function juntar(fm: string, corpo: string) {
  const limpo = corpo.replace(/^\n+/, "");
  if (!limpo) return `---\n${fm}---\n`;
  return `---\n${fm}---\n\n${limpo.endsWith("\n") ? limpo : limpo + "\n"}`;
}

/**
 * Troca os campos dados (undefined apaga o campo) e, se `corpo` vier, o corpo.
 * Sem mudança real no frontmatter, o texto dele fica byte a byte igual.
 */
export function editarMd(texto: string, mudancas: Dados, corpo?: string): string {
  const partes = partir(texto);
  let fm = partes.fm;
  if (Object.keys(mudancas).length) {
    const doc = parseDocument(fm);
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === undefined) {
        doc.delete(chave);
        continue;
      }
      const atual = doc.get(chave, true);
      const escalar = valor === null || ["string", "number", "boolean"].includes(typeof valor);
      if (isScalar(atual) && escalar) {
        atual.value = valor; // mantém o estilo (aspas) do valor que estava lá
      } else {
        const no = doc.createNode(valor);
        if (isScalar(no) && typeof valor === "string") no.type = Scalar.QUOTE_DOUBLE;
        doc.set(chave, no);
      }
    }
    fm = doc.toString(OPCOES);
  }
  if (corpo === undefined) return `---\n${fm}---\n${partes.corpo}`;
  return juntar(fm, corpo);
}

/** Arquivo novo: textos entre aspas duplas (como os do repositório) e listas vazias como []. */
export function novoMd(dados: Dados, corpo = ""): string {
  const doc = new Document(dados);
  const fm = doc.toString({ ...OPCOES, defaultStringType: "QUOTE_DOUBLE", defaultKeyType: "PLAIN" });
  return juntar(fm, corpo);
}
