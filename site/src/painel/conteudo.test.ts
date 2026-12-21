import { describe, expect, it } from "vitest";
import { mensagem, montarConteudo, pularCi, slug, slugUnico, type Entrada } from "./conteudo";

describe("slug", () => {
  it("tira acentos, põe em minúsculas e troca o resto por hífen", () => {
    expect(slug("Movimento Retilíneo Uniforme (MRU)")).toBe("movimento-retilineo-uniforme-mru");
    expect(slug("  Gráfico v × t no MRU!  ")).toBe("grafico-v-t-no-mru");
    expect(slug("1ª série")).toBe("1a-serie");
    expect(slug("Ação e reação: 3ª lei")).toBe("acao-e-reacao-3a-lei");
  });

  it("não devolve vazio", () => {
    expect(slug("???")).toBe("item");
  });

  it("acrescenta número quando já existe", () => {
    expect(slugUnico("MRU", new Set(["mru", "mru-2"]))).toBe("mru-3");
    expect(slugUnico("MRU", new Set())).toBe("mru");
  });
});

const ARQUIVOS: Record<string, string> = {
  "conteudo/trilhas/1-serie/trilha.md": '---\ntitulo: "1ª série"\ndescricao: "D"\nordem: 1\n---\n',
  "conteudo/trilhas/1-serie/cinematica/modulo.md": '---\ntitulo: "Cinemática"\nordem: 1\n---\n',
  "conteudo/trilhas/1-serie/cinematica/mru.md":
    '---\ntitulo: "MRU"\nresumo: "R"\nordem: 2\napostila: publicada\naulas: []\nanimacoes_citadas: []\n---\n\nCorpo\n',
  "conteudo/trilhas/1-serie/cinematica/vm.md": '---\ntitulo: "VM"\nresumo: "R"\nordem: 1\napostila: rascunho\n---\n',
  "conteudo/trilhas/1-serie/cinematica/ruim.md": "---\ntitulo: X\n---\n",
  "conteudo/aulas/feira.md":
    '---\ntitulo: "Feira"\ndescricao: "D"\nimagem: ./img/feira.jpg\nvideo: "https://drive.google.com/x"\nordem: 1\n---\n',
  "conteudo/animacoes/mru-introducao.json": '{"id": "mru-introducao", "topico_id": "1-serie/cinematica/mru", "estado": "publicada"}',
};
const entradas: Entrada[] = [
  ...Object.keys(ARQUIVOS).map((caminho, i) => ({ caminho, sha: `sha${i}` })),
  { caminho: "conteudo/aulas/img/feira.jpg", sha: "img" },
];

describe("montarConteudo", () => {
  const c = montarConteudo("base1", entradas, new Map(Object.entries(ARQUIVOS)));

  it("monta Trilha → Módulo → Tópico com ids e ordem", () => {
    expect(c.base).toBe("base1");
    expect(c.trilhas.map((t) => t.id)).toEqual(["1-serie"]);
    expect(c.modulos.map((m) => m.id)).toEqual(["1-serie/cinematica"]);
    expect(c.topicos.map((t) => t.id)).toEqual(["1-serie/cinematica/vm", "1-serie/cinematica/mru"]);
    expect(c.topicos[1]!.dados.aulas).toEqual([]);
    expect(c.topicos[0]!.dados.aulas).toEqual([]); // default do esquema
    expect(c.topicos[1]!.corpo).toBe("\nCorpo\n");
    expect(c.aulas[0]!.dados.imagem).toBe("./img/feira.jpg");
    expect(c.animacoes[0]!.dados.estado).toBe("publicada");
  });

  it("guarda o sha de todos os arquivos, imagens incluídas", () => {
    expect(c.shas.get("conteudo/aulas/img/feira.jpg")).toBe("img");
    expect(c.topicos[1]!.sha).toBe("sha2");
  });

  it("lista os arquivos inválidos sem parar o resto", () => {
    expect(c.erros).toHaveLength(1);
    expect(c.erros[0]).toContain("ruim.md");
  });
});

const topico = (apostila: string) =>
  `---\ntitulo: "T"\nresumo: "R"\nordem: 1\napostila: ${apostila}\n---\n`;

describe("pularCi", () => {
  const semAnimacao = new Set<string>();

  it("pula para tudo em conteudo/animacoes/", () => {
    expect(pularCi([{ caminho: "conteudo/animacoes/x.json", antes: null, depois: "{}" }], semAnimacao)).toBe(true);
  });

  it("pula para Tópico que não está nem fica visível", () => {
    const caminho = "conteudo/trilhas/a/b/c.md";
    expect(pularCi([{ caminho, antes: topico("rascunho"), depois: topico("pedida") }], semAnimacao)).toBe(true);
    expect(pularCi([{ caminho, antes: null, depois: topico("rascunho") }], semAnimacao)).toBe(true);
    expect(pularCi([{ caminho, antes: topico("rascunho"), depois: null }], semAnimacao)).toBe(true);
  });

  it("não pula ao publicar, despublicar ou editar Tópico publicado", () => {
    const caminho = "conteudo/trilhas/a/b/c.md";
    expect(pularCi([{ caminho, antes: topico("rascunho"), depois: topico("publicada") }], semAnimacao)).toBe(false);
    expect(pularCi([{ caminho, antes: topico("publicada"), depois: topico("rascunho") }], semAnimacao)).toBe(false);
    expect(pularCi([{ caminho, antes: topico("publicada"), depois: topico("publicada") }], semAnimacao)).toBe(false);
  });

  it("não pula para Tópico visível por ter Animação publicada", () => {
    const caminho = "conteudo/trilhas/a/b/c.md";
    expect(pularCi([{ caminho, antes: topico("rascunho"), depois: topico("rascunho") }], new Set(["a/b/c"]))).toBe(false);
  });

  it("não pula para Aulas, Trilhas, Módulos nem misturas", () => {
    expect(pularCi([{ caminho: "conteudo/aulas/x.md", antes: null, depois: "x" }], semAnimacao)).toBe(false);
    expect(pularCi([{ caminho: "conteudo/trilhas/a/trilha.md", antes: "x", depois: "y" }], semAnimacao)).toBe(false);
    expect(
      pularCi(
        [
          { caminho: "conteudo/animacoes/x.json", antes: null, depois: "{}" },
          { caminho: "conteudo/aulas/img/x.jpg", antes: null, depois: "..." },
        ],
        semAnimacao,
      ),
    ).toBe(false);
  });
});

describe("mensagem", () => {
  it("segue o padrão do repositório", () => {
    expect(mensagem("aprova o roteiro de mru-introducao", true)).toBe(
      "chore(conteudo): aprova o roteiro de mru-introducao [skip ci]",
    );
    expect(mensagem("publica a apostila de 1-serie/cinematica/mru", false)).toBe(
      "chore(conteudo): publica a apostila de 1-serie/cinematica/mru",
    );
  });
});
