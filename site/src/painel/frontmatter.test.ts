import { describe, expect, it } from "vitest";
import { editarMd, lerMd, novoMd } from "./frontmatter";

const AULA = `---
titulo: "Feira de Ciências"
# RASCUNHO
descricao: "Guindaste com garra controlado por Arduino e programado no computador."
imagem: ./img/feira-de-ciencias.jpg
video: "https://drive.google.com/file/d/1Td9YgoA51rxJec3P6beNpPphOU650Jed/view"
ordem: 5
---
`;

const TOPICO = `---
titulo: "Velocidade média"
resumo: "Quanto um corpo se desloca por unidade de tempo: v = Δs/Δt, conversão entre km/h e m/s e a diferença entre velocidade média e velocidade em cada instante, um texto longo que passa de oitenta colunas."
ordem: 2
apostila: rascunho
aulas: []
animacoes_citadas: []
---

## Uma viagem

Texto com $v = \\frac{\\Delta s}{\\Delta t}$.
`;

describe("lerMd", () => {
  it("separa dados e corpo", () => {
    const { dados, corpo } = lerMd(TOPICO);
    expect(dados.titulo).toBe("Velocidade média");
    expect(dados.aulas).toEqual([]);
    expect(corpo).toBe("\n## Uma viagem\n\nTexto com $v = \\frac{\\Delta s}{\\Delta t}$.\n");
  });

  it("recusa arquivo sem frontmatter", () => {
    expect(() => lerMd("# só texto\n")).toThrow(/frontmatter/);
  });
});

describe("editarMd", () => {
  it("troca um campo e mantém comentários, aspas e o resto", () => {
    const novo = editarMd(AULA, { ordem: 6 });
    expect(novo).toBe(AULA.replace("ordem: 5", "ordem: 6"));
  });

  it("mantém o estilo de aspas do valor trocado", () => {
    const novo = editarMd(AULA, { titulo: "Feira de Ciências 2026" });
    expect(novo).toContain('titulo: "Feira de Ciências 2026"\n# RASCUNHO\n');
  });

  it("não dobra linhas longas", () => {
    const novo = editarMd(TOPICO, { apostila: "pedida" });
    expect(novo).toBe(TOPICO.replace("apostila: rascunho", "apostila: pedida"));
  });

  it("grava listas e remove campos com undefined", () => {
    const comOrientacao = editarMd(TOPICO, { orientacao_apostila: "use um ônibus" });
    expect(lerMd(comOrientacao).dados.orientacao_apostila).toBe("use um ônibus");
    const sem = editarMd(comOrientacao, { orientacao_apostila: undefined, aulas: ["feira-de-ciencias"] });
    const { dados } = lerMd(sem);
    expect(dados).not.toHaveProperty("orientacao_apostila");
    expect(dados.aulas).toEqual(["feira-de-ciencias"]);
  });

  it("troca o corpo no formato do worker (linha em branco depois do ---)", () => {
    const novo = editarMd(TOPICO, {}, "\n\n## Novo\n");
    expect(novo.endsWith("animacoes_citadas: []\n---\n\n## Novo\n")).toBe(true);
    expect(editarMd(TOPICO, {}, "")).toMatch(/animacoes_citadas: \[\]\n---\n$/);
  });

  it("acrescenta \\n no fim do corpo", () => {
    expect(editarMd(TOPICO, {}, "fim")).toMatch(/---\n\nfim\n$/);
  });
});

describe("novoMd", () => {
  it("cria frontmatter com textos entre aspas duplas e listas vazias", () => {
    const md = novoMd({ titulo: "MRUV: aceleração", resumo: "Resumo", ordem: 3, apostila: "rascunho", aulas: [], animacoes_citadas: [] });
    expect(md).toBe(
      '---\ntitulo: "MRUV: aceleração"\nresumo: "Resumo"\nordem: 3\napostila: "rascunho"\naulas: []\nanimacoes_citadas: []\n---\n',
    );
    expect(lerMd(md).dados.titulo).toBe("MRUV: aceleração");
  });
});
