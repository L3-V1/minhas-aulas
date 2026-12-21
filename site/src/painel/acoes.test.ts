import { describe, expect, it } from "vitest";
import * as acoes from "./acoes";
import { montarConteudo, type Entrada } from "./conteudo";
import { lerMd } from "./frontmatter";

const md = (dados: string, corpo = "") => `---\n${dados}---\n${corpo}`;
const ARQUIVOS: Record<string, string> = {
  "conteudo/trilhas/1-serie/trilha.md": md('titulo: "1ª série"\ndescricao: "D"\nordem: 1\n'),
  "conteudo/trilhas/1-serie/cinematica/modulo.md": md('titulo: "Cinemática"\nordem: 1\n'),
  "conteudo/trilhas/1-serie/cinematica/mru.md": md('titulo: "MRU"\nresumo: "R"\nordem: 1\napostila: publicada\naulas: []\nanimacoes_citadas: []\n', "\nCorpo\n"),
  "conteudo/trilhas/1-serie/cinematica/vm.md": md('titulo: "VM"\n# RASCUNHO\nresumo: "R"\nordem: 2\napostila: rascunho\naulas: []\nanimacoes_citadas: []\n'),
  "conteudo/trilhas/1-serie/cinematica/mruv.md": md('titulo: "MRUV"\nresumo: "R"\nordem: 3\napostila: rascunho\naulas: []\nanimacoes_citadas: []\n'),
  "conteudo/aulas/feira.md": md('titulo: "Feira"\ndescricao: "D"\nimagem: ./img/feira.jpg\nvideo: "https://drive.google.com/x"\nordem: 1\n'),
  "conteudo/animacoes/mru-introducao.json": JSON.stringify({
    id: "mru-introducao", topico_id: "1-serie/cinematica/mru", topico: "MRU", objetivo: "O", publico: "P",
    estado: "em_revisao", comentarios: [], drive_id: "d1", sessao_claude: "s",
  }),
};
const entradas: Entrada[] = [
  ...Object.keys(ARQUIVOS).map((caminho, i) => ({ caminho, sha: `sha-${caminho.split("/").pop()}` })),
  { caminho: "conteudo/aulas/img/feira.jpg", sha: "sha-img" },
];
const c = montarConteudo("base", entradas, new Map(Object.entries(ARQUIVOS)));
const AGORA = new Date("2026-12-21T13:00:00Z");

describe("ações", () => {
  it("cria Tópico com slug, ordem seguinte e [skip ci] (não está publicado)", () => {
    const g = acoes.criarTopico(c, "1-serie/cinematica", { titulo: "Queda livre", resumo: "Galileu" });
    expect(g.mudancas[0]!.caminho).toBe("conteudo/trilhas/1-serie/cinematica/queda-livre.md");
    expect(lerMd(g.mudancas[0]!.conteudo!).dados).toMatchObject({ ordem: 4, apostila: "rascunho", aulas: [] });
    expect(g.esperado).toEqual({ "conteudo/trilhas/1-serie/cinematica/queda-livre.md": null });
    expect(g.mensagem).toBe("chore(conteudo): cria o Tópico 1-serie/cinematica/queda-livre [skip ci]");
  });

  it("recusa campo vazio com o nome do campo", () => {
    expect(() => acoes.criarTopico(c, "1-serie/cinematica", { titulo: "X", resumo: "  " })).toThrow(/resumo/);
  });

  it("ordena regravando só os irmãos cuja ordem mudou, num commit", () => {
    const g = acoes.mover(c, "topico", "1-serie/cinematica/mruv", -1);
    expect(g.mudancas.map((m) => m.caminho)).toEqual([
      "conteudo/trilhas/1-serie/cinematica/mruv.md",
      "conteudo/trilhas/1-serie/cinematica/vm.md",
    ]);
    expect(g.mudancas[1]!.conteudo).toContain("# RASCUNHO\n");
    expect(lerMd(g.mudancas[1]!.conteudo!).dados.ordem).toBe(3);
    expect(g.esperado["conteudo/trilhas/1-serie/cinematica/vm.md"]).toBe("sha-vm.md");
    expect(g.pular).toBe(true);
    expect(() => acoes.mover(c, "topico", "1-serie/cinematica/mru", -1)).toThrow();
  });

  it("publicar a Apostila dispara o deploy", () => {
    const g = acoes.apostila(c, "1-serie/cinematica/vm", "publicar", { corpo: "## Texto" });
    expect(g.pular).toBe(false);
    expect(g.mensagem).toBe("chore(conteudo): publica a apostila de 1-serie/cinematica/vm");
    expect(lerMd(g.mudancas[0]!.conteudo!)).toEqual(expect.objectContaining({ corpo: "\n## Texto\n" }));
  });

  it("pedir a Apostila grava a orientação; sem orientação, tira o campo", () => {
    const g = acoes.apostila(c, "1-serie/cinematica/vm", "pedir", { orientacao: "use um ônibus" });
    expect(lerMd(g.mudancas[0]!.conteudo!).dados).toMatchObject({ apostila: "pedida", orientacao_apostila: "use um ônibus" });
    expect(g.pular).toBe(true);
  });

  it("não exclui Tópico com Animação nem Módulo com Tópicos", () => {
    expect(() => acoes.excluir(c, "topico", "1-serie/cinematica/mru")).toThrow(/Animações/);
    expect(() => acoes.excluir(c, "modulo", "1-serie/cinematica")).toThrow(/Tópicos/);
    const g = acoes.excluir(c, "topico", "1-serie/cinematica/mruv");
    expect(g.mudancas).toEqual([{ caminho: "conteudo/trilhas/1-serie/cinematica/mruv.md", conteudo: null, base64: undefined }]);
  });

  it("pede Animação com id do título e JSON que o worker lê", () => {
    const g = acoes.pedirAnimacao(c, { topico: "1-serie/cinematica/vm", titulo: "Velocidade média no ônibus", objetivo: "O", publico: "P", minutos: 2 }, AGORA);
    const d = JSON.parse(g.mudancas[0]!.conteudo!);
    expect(g.mudancas[0]!.caminho).toBe("conteudo/animacoes/velocidade-media-no-onibus.json");
    expect(d).toMatchObject({ id: "velocidade-media-no-onibus", topico_id: "1-serie/cinematica/vm", estado: "pedida", duracao_alvo: "2 min" });
    expect(g.mensagem).toMatch(/\[skip ci\]$/);
  });

  it("pedir ajuste preserva os campos que o painel não conhece", () => {
    const g = acoes.animacao(c, "mru-introducao", "pedirAjuste", { texto: "maior" }, AGORA);
    const d = JSON.parse(g.mudancas[0]!.conteudo!);
    expect(d.sessao_claude).toBe("s");
    expect(d.estado).toBe("ajuste_pedido");
    expect(g.mudancas[0]!.conteudo!.endsWith("}\n")).toBe(true);
    expect(g.mensagem).toBe("chore(conteudo): pede ajuste na animação mru-introducao [skip ci]");
  });

  it("cadastra Aula com a imagem no mesmo commit e ordem = maior + 1", () => {
    const g = acoes.salvarAula(c, null, { titulo: "Motor elétrico", descricao: "D", video: "https://drive.google.com/y", imagem: "QUJD" });
    expect(g.mudancas.map((m) => [m.caminho, m.base64])).toEqual([
      ["conteudo/aulas/img/motor-eletrico.jpg", true],
      ["conteudo/aulas/motor-eletrico.md", undefined],
    ]);
    expect(lerMd(g.mudancas[1]!.conteudo!).dados).toMatchObject({ imagem: "./img/motor-eletrico.jpg", ordem: 2 });
    expect(g.pular).toBe(false);
    expect(() => acoes.salvarAula(c, null, { titulo: "X", descricao: "D", video: "drive", imagem: "QQ" })).toThrow(/video/);
  });

  it("vincula só Aulas que existem e cita só Animações de outros Tópicos", () => {
    const g = acoes.vincularAulas(c, "1-serie/cinematica/vm", ["feira", "nao-existe"]);
    expect(lerMd(g.mudancas[0]!.conteudo!).dados.aulas).toEqual(["feira"]);
    const g2 = acoes.citarAnimacoes(c, "1-serie/cinematica/mru", ["mru-introducao"]);
    expect(lerMd(g2.mudancas[0]!.conteudo!).dados.animacoes_citadas).toEqual([]);
  });
});
