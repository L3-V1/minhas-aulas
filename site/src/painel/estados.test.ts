import { describe, expect, it } from "vitest";
import {
  agoraIso,
  aplicarAnimacao,
  aplicarApostila,
  duracaoAceita,
  duracaoSegundos,
  itensFila,
  pcParado,
  podeAnimacao,
  type AnimacaoDados,
} from "./estados";

const anim = (extra: Partial<AnimacaoDados>): AnimacaoDados => ({
  id: "a",
  topico_id: "t/m/x",
  topico: "Assunto",
  objetivo: "O",
  publico: "P",
  estado: "pedida",
  comentarios: [],
  ...extra,
});
const AGORA = new Date("2026-12-21T13:00:00Z");
const roteiro = { titulo: "R", cenas: [{ fala: "uma fala", visual: "um visual" }] };

describe("transições da Animação", () => {
  it("aprova o Roteiro só em roteiro_em_revisao", () => {
    expect(aplicarAnimacao(anim({ estado: "roteiro_em_revisao", roteiro }), "aprovarRoteiro", { agora: AGORA }).estado).toBe(
      "roteiro_aprovado",
    );
    expect(() => aplicarAnimacao(anim({ estado: "em_revisao", roteiro }), "aprovarRoteiro", { agora: AGORA })).toThrow();
    expect(podeAnimacao("pedida", "aprovarRoteiro")).toBe(false);
  });

  it("gerar de novo volta a pedida sem o Roteiro", () => {
    const nova = aplicarAnimacao(anim({ estado: "roteiro_em_revisao", roteiro }), "gerarDeNovo", { agora: AGORA });
    expect(nova.estado).toBe("pedida");
    expect(nova.roteiro).toBeNull();
  });

  it("edita o Roteiro só em revisão", () => {
    const outro = { titulo: "Novo", cenas: [{ fala: "f", visual: "v" }] };
    expect(aplicarAnimacao(anim({ estado: "roteiro_em_revisao", roteiro }), "editarRoteiro", { agora: AGORA, roteiro: outro }).roteiro).toEqual(outro);
    expect(() => aplicarAnimacao(anim({ estado: "roteiro_aprovado", roteiro }), "editarRoteiro", { agora: AGORA, roteiro: outro })).toThrow();
  });

  it("pedir ajuste acrescenta o comentário no fim", () => {
    const antes = anim({ estado: "em_revisao", comentarios: [{ texto: "velho", em: "x" }] });
    const nova = aplicarAnimacao(antes, "pedirAjuste", { agora: AGORA, texto: "  aumente o gráfico " });
    expect(nova.estado).toBe("ajuste_pedido");
    expect(nova.comentarios).toEqual([
      { texto: "velho", em: "x" },
      { texto: "aumente o gráfico", em: agoraIso(AGORA) },
    ]);
    expect(antes.comentarios).toHaveLength(1); // não altera o original
    expect(() => aplicarAnimacao(anim({ estado: "em_revisao" }), "pedirAjuste", { agora: AGORA, texto: " " })).toThrow();
  });

  it("aprovar e publicar e descartar saem de em_revisao", () => {
    expect(aplicarAnimacao(anim({ estado: "em_revisao" }), "aprovarPublicar", { agora: AGORA }).estado).toBe("aprovada");
    expect(aplicarAnimacao(anim({ estado: "em_revisao" }), "descartar", { agora: AGORA }).estado).toBe("descartada");
    expect(aplicarAnimacao(anim({ estado: "falhou" }), "descartar", { agora: AGORA }).estado).toBe("descartada");
    expect(() => aplicarAnimacao(anim({ estado: "publicada" }), "descartar", { agora: AGORA })).toThrow();
  });

  it("tentar de novo volta ao estado_anterior e limpa o motivo", () => {
    const nova = aplicarAnimacao(anim({ estado: "falhou", estado_anterior: "roteiro_aprovado", motivo_falha: "x" }), "tentarDeNovo", { agora: AGORA });
    expect(nova.estado).toBe("roteiro_aprovado");
    expect(nova.motivo_falha).toBeNull();
    expect(aplicarAnimacao(anim({ estado: "falhou", estado_anterior: "produzindo" }), "tentarDeNovo", { agora: AGORA }).estado).toBe("pedida");
    expect(aplicarAnimacao(anim({ estado: "falhou" }), "tentarDeNovo", { agora: AGORA }).estado).toBe("pedida");
  });

  it("marca atualizado_em", () => {
    expect(aplicarAnimacao(anim({ estado: "em_revisao" }), "aprovarPublicar", { agora: AGORA }).atualizado_em).toBe(agoraIso(AGORA));
  });
});

describe("agoraIso", () => {
  it("tem fuso e segundos, como o worker", () => {
    expect(agoraIso(AGORA)).toMatch(/^2026-12-21T\d\d:00:00[+-]\d\d:\d\d$/);
  });
});

describe("transições da Apostila", () => {
  it("pede a partir de rascunho ou falhou", () => {
    expect(aplicarApostila("rascunho", "pedir")).toBe("pedida");
    expect(aplicarApostila("falhou", "pedir")).toBe("pedida");
    expect(() => aplicarApostila("publicada", "pedir")).toThrow();
    expect(() => aplicarApostila("pedida", "pedir")).toThrow();
  });

  it("publica rascunho e despublica para rascunho", () => {
    expect(aplicarApostila("rascunho", "publicar")).toBe("publicada");
    expect(aplicarApostila("publicada", "despublicar")).toBe("rascunho");
    expect(() => aplicarApostila("pedida", "publicar")).toThrow();
  });
});

describe("duração do Roteiro", () => {
  const cenas = (palavras: number) => [{ fala: Array(palavras).fill("pa").join(" "), visual: "v" }];

  it("150 palavras por minuto", () => {
    expect(duracaoSegundos(cenas(150))).toBe(60);
    expect(duracaoSegundos([{ fala: "  um   dois\ntrês ", visual: "" }, { fala: "quatro", visual: "" }])).toBeCloseTo(1.6);
  });

  it("aceita de 60 a 180 s com a tolerância de 10% do worker", () => {
    expect(duracaoAceita(duracaoSegundos(cenas(135)))).toBe(true); // 54 s
    expect(duracaoAceita(duracaoSegundos(cenas(134)))).toBe(false);
    expect(duracaoAceita(duracaoSegundos(cenas(495)))).toBe(true); // 198 s
    expect(duracaoAceita(duracaoSegundos(cenas(496)))).toBe(false);
  });
});

describe("fila", () => {
  const MIN = 60_000;
  const t = AGORA.getTime();
  const animacoes = [
    { caminho: "conteudo/animacoes/a.json", dados: anim({ id: "a", estado: "roteiro_aprovado" }) },
    { caminho: "conteudo/animacoes/b.json", dados: anim({ id: "b", estado: "pedida" }) },
    { caminho: "conteudo/animacoes/c.json", dados: anim({ id: "c", estado: "publicada" }) },
    {
      caminho: "conteudo/animacoes/d.json",
      dados: anim({ id: "d", estado: "pausada", estado_anterior: "pedida", pausada_ate: "2026-12-21T15:00:00Z" }),
    },
  ];
  const topicos = [
    { caminho: "conteudo/trilhas/1/m/x.md", id: "1/m/x", dados: { titulo: "X", apostila: "pedida" as const } },
    { caminho: "conteudo/trilhas/1/m/y.md", id: "1/m/y", dados: { titulo: "Y", apostila: "rascunho" as const } },
  ];
  const datas = new Map([
    ["conteudo/animacoes/a.json", t - 30 * MIN],
    ["conteudo/animacoes/b.json", t - 40 * MIN],
    ["conteudo/animacoes/d.json", t - 50 * MIN],
    ["conteudo/trilhas/1/m/x.md", t - 5 * MIN],
  ]);

  it("lista acionáveis e em andamento, do mais antigo para o mais novo", () => {
    const itens = itensFila(animacoes, topicos, datas, AGORA);
    expect(itens.map((i) => i.id)).toEqual(["d", "b", "a", "1/m/x"]);
    expect(itens[0]!.acionavel).toBe(false); // pausada até as 15h
    expect(itens[0]!.pausadaAte).toBe("2026-12-21T15:00:00Z");
    expect(itens[1]!.acao).toMatch(/Roteiro/);
    expect(itens[3]!.acao).toMatch(/Apostila/);
  });

  it("avisa quando um item acionável espera há mais de 15 min sem nada em produção", () => {
    expect(pcParado(itensFila(animacoes, topicos, datas, AGORA), AGORA)).toBe(true);
    const recentes = new Map([...datas].map(([k]) => [k, t - 5 * MIN] as const));
    expect(pcParado(itensFila(animacoes, topicos, recentes, AGORA), AGORA)).toBe(false);
  });

  it("não avisa enquanto o worker produz algo há pouco tempo", () => {
    const comProducao = [
      ...animacoes,
      { caminho: "conteudo/animacoes/p.json", dados: anim({ id: "p", estado: "produzindo", estado_anterior: "roteiro_aprovado" }) },
    ];
    const d = new Map([...datas, ["conteudo/animacoes/p.json", t - 20 * MIN]]);
    const itens = itensFila(comProducao, topicos, d, AGORA);
    expect(itens.find((i) => i.id === "p")!.emAndamento).toBe(true);
    expect(pcParado(itens, AGORA)).toBe(false);
  });
});
