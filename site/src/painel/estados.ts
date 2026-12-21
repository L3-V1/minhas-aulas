// Estados de Animação e Apostila, as transições que o painel pode fazer e a leitura da Fila.
// Espelha o worker: worker/worker/fila.py (ordem e estados acionáveis) e worker/worker/roteiro.py
// (duração do Roteiro).

export interface Cena {
  fala: string;
  visual: string;
}
export interface Roteiro {
  titulo: string;
  cenas: Cena[];
}
export interface Comentario {
  texto: string;
  em: string;
}
export interface AnimacaoDados {
  id: string;
  topico_id?: string;
  topico: string;
  objetivo: string;
  publico: string;
  duracao_alvo?: string;
  estado: string;
  roteiro?: Roteiro | null;
  comentarios: Comentario[];
  drive_id?: string | null;
  drive_link?: string | null;
  motivo_falha?: string | null;
  estado_anterior?: string | null;
  pausada_ate?: string | null;
  atualizado_em?: string | null;
  [outro: string]: unknown;
}

/** Estados em que o worker tem algo a fazer (`pausada` só depois de `pausada_ate`). */
export const ACIONAVEIS = ["pedida", "roteiro_aprovado", "ajuste_pedido", "aprovada", "pausada"];

/** Para onde "Tentar de novo" pode voltar: as etapas que o worker sabe rodar. */
const ETAPAS = ["pedida", "roteiro_aprovado", "ajuste_pedido", "aprovada"];

export const NOMES_ESTADO: Record<string, string> = {
  pedida: "pedida",
  roteiro_em_revisao: "Roteiro para revisar",
  roteiro_aprovado: "Roteiro aprovado",
  produzindo: "produzindo",
  em_revisao: "vídeo para revisar",
  ajuste_pedido: "ajuste pedido",
  aprovada: "aprovada",
  publicada: "publicada",
  descartada: "descartada",
  pausada: "pausada",
  falhou: "falhou",
};

export type AcaoAnimacao =
  | "editarRoteiro"
  | "aprovarRoteiro"
  | "gerarDeNovo"
  | "aprovarPublicar"
  | "pedirAjuste"
  | "descartar"
  | "tentarDeNovo";

const ORIGENS: Record<AcaoAnimacao, string[]> = {
  editarRoteiro: ["roteiro_em_revisao"],
  aprovarRoteiro: ["roteiro_em_revisao"],
  gerarDeNovo: ["roteiro_em_revisao"],
  aprovarPublicar: ["em_revisao"],
  pedirAjuste: ["em_revisao"],
  descartar: ["em_revisao", "falhou"],
  tentarDeNovo: ["falhou"],
};

export const podeAnimacao = (estado: string, acao: AcaoAnimacao) => ORIGENS[acao].includes(estado);

/** "2026-12-21T10:25:45-03:00", no fuso do navegador (o formato do worker). */
export function agoraIso(data: Date): string {
  const p = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const fuso = -data.getTimezoneOffset();
  const sinal = fuso >= 0 ? "+" : "-";
  return (
    `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}` +
    `T${p(data.getHours())}:${p(data.getMinutes())}:${p(data.getSeconds())}` +
    `${sinal}${p(Math.trunc(fuso / 60))}:${p(fuso % 60)}`
  );
}

/** Devolve uma cópia da Animação depois da ação; erro se o estado atual não permite. */
export function aplicarAnimacao(
  anim: AnimacaoDados,
  acao: AcaoAnimacao,
  { agora, texto, roteiro }: { agora: Date; texto?: string; roteiro?: Roteiro },
): AnimacaoDados {
  if (!podeAnimacao(anim.estado, acao)) {
    throw new Error(`não dá para fazer isso com uma Animação em "${NOMES_ESTADO[anim.estado] ?? anim.estado}"`);
  }
  const nova: AnimacaoDados = { ...anim, comentarios: [...(anim.comentarios ?? [])], atualizado_em: agoraIso(agora) };
  switch (acao) {
    case "editarRoteiro":
      if (!roteiro) throw new Error("falta o Roteiro");
      nova.roteiro = roteiro;
      break;
    case "aprovarRoteiro":
      if (roteiro) nova.roteiro = roteiro;
      nova.estado = "roteiro_aprovado";
      break;
    case "gerarDeNovo":
      nova.estado = "pedida";
      nova.roteiro = null;
      break;
    case "aprovarPublicar":
      nova.estado = "aprovada";
      break;
    case "pedirAjuste": {
      const limpo = (texto ?? "").trim();
      if (!limpo) throw new Error("escreva o que precisa mudar no vídeo");
      nova.comentarios.push({ texto: limpo, em: agoraIso(agora) });
      nova.estado = "ajuste_pedido";
      break;
    }
    case "descartar":
      nova.estado = "descartada";
      break;
    case "tentarDeNovo":
      nova.estado = ETAPAS.includes(anim.estado_anterior ?? "") ? anim.estado_anterior! : "pedida";
      nova.motivo_falha = null;
      break;
  }
  return nova;
}

export type EstadoApostila = "pedida" | "rascunho" | "publicada" | "falhou";
export type AcaoApostila = "pedir" | "publicar" | "despublicar";

const APOSTILA: Record<AcaoApostila, { de: EstadoApostila[]; para: EstadoApostila }> = {
  pedir: { de: ["rascunho", "falhou"], para: "pedida" },
  publicar: { de: ["rascunho"], para: "publicada" },
  despublicar: { de: ["publicada"], para: "rascunho" },
};

export const podeApostila = (estado: EstadoApostila, acao: AcaoApostila) => APOSTILA[acao].de.includes(estado);

export function aplicarApostila(estado: EstadoApostila, acao: AcaoApostila): EstadoApostila {
  if (!podeApostila(estado, acao)) throw new Error(`não dá para fazer isso com a Apostila em "${estado}"`);
  return APOSTILA[acao].para;
}

// -- Roteiro -------------------------------------------------------------------

export const PALAVRAS_POR_MINUTO = 150;
/** 60 a 180 s, com a tolerância de 10% de worker/worker/config.py. */
export const DURACAO_MIN_S = 60 * 0.9;
export const DURACAO_MAX_S = 180 * 1.1;

export function duracaoSegundos(cenas: Cena[]): number {
  const palavras = cenas.reduce((n, c) => n + c.fala.split(/\s+/).filter(Boolean).length, 0);
  return (palavras / PALAVRAS_POR_MINUTO) * 60;
}

export const duracaoAceita = (s: number) => s >= DURACAO_MIN_S && s <= DURACAO_MAX_S;

// -- Fila ----------------------------------------------------------------------

export interface ItemFila {
  tipo: "animacao" | "apostila";
  id: string;
  caminho: string;
  titulo: string;
  estado: string;
  /** O que o worker fará (ou está fazendo). */
  acao: string;
  /** Data do último commit que tocou o arquivo (ms). */
  desde: number | null;
  acionavel: boolean;
  emAndamento: boolean;
  pausadaAte: string | null;
}

const ACOES: Record<string, string> = {
  pedida: "vai gerar o Roteiro",
  roteiro_aprovado: "vai produzir o vídeo e enviar ao Drive",
  ajuste_pedido: "vai ajustar o vídeo com o comentário",
  aprovada: "vai publicar a Animação no site",
};

const FAZENDO: Record<string, string> = {
  pedida: "gerando o Roteiro",
  roteiro_aprovado: "produzindo o vídeo",
  ajuste_pedido: "ajustando o vídeo",
  aprovada: "publicando",
};

export function itensFila(
  animacoes: { caminho: string; dados: AnimacaoDados }[],
  topicos: { caminho: string; id: string; dados: { titulo: string; apostila: string } }[],
  datas: Map<string, number>,
  agora: Date,
): ItemFila[] {
  const itens: ItemFila[] = [];
  for (const { caminho, dados: a } of animacoes) {
    const emAndamento = a.estado === "produzindo";
    if (!emAndamento && !ACIONAVEIS.includes(a.estado)) continue;
    const pausadaAte = a.estado === "pausada" ? (a.pausada_ate ?? null) : null;
    const anterior = a.estado_anterior ?? "pedida";
    let acao = ACOES[a.estado] ?? "";
    if (emAndamento) acao = `trabalhando agora: ${FAZENDO[anterior] ?? anterior}`;
    if (a.estado === "pausada") acao = `limite de uso; ${ACOES[anterior] ?? "vai retomar"} depois da pausa`;
    itens.push({
      tipo: "animacao",
      id: a.id,
      caminho,
      titulo: a.roteiro?.titulo || a.topico || a.id,
      estado: a.estado,
      acao,
      desde: datas.get(caminho) ?? null,
      acionavel: !emAndamento && (!pausadaAte || new Date(pausadaAte) <= agora),
      emAndamento,
      pausadaAte,
    });
  }
  for (const t of topicos) {
    if (t.dados.apostila !== "pedida") continue;
    itens.push({
      tipo: "apostila",
      id: t.id,
      caminho: t.caminho,
      titulo: t.dados.titulo,
      estado: "pedida",
      acao: "vai escrever o rascunho da Apostila",
      desde: datas.get(t.caminho) ?? null,
      acionavel: true,
      emAndamento: false,
      pausadaAte: null,
    });
  }
  // Mesma regra do worker: o mais antigo pelo último commit (sem data: agora); empate pelo caminho.
  const quando = (i: ItemFila) => i.desde ?? agora.getTime();
  return itens.sort((a, b) => quando(a) - quando(b) || a.caminho.localeCompare(b.caminho));
}

const ESPERA_MAX = 15 * 60_000;
/** Uma etapa de vídeo leva até ~25 min de Claude + render: com algo produzindo há menos que isso, o PC está ligado. */
const PRODUCAO_MAX = 60 * 60_000;

/** Algum item acionável parado há mais de 15 min, sem o worker ocupado com outro. */
export function pcParado(itens: ItemFila[], agora: Date): boolean {
  const t = agora.getTime();
  const ocupado = itens.some((i) => i.emAndamento && i.desde !== null && t - i.desde < PRODUCAO_MAX);
  if (ocupado) return false;
  return itens.some((i) => i.acionavel && i.desde !== null && t - i.desde > ESPERA_MAX);
}
