// Consultas ao conteúdo usadas pelas páginas. A visibilidade é derivada, sem flag extra:
// um Tópico aparece se tem Apostila publicada ou alguma Animação publicada;
// Módulo e Trilha aparecem se têm algum Tópico visível.
import { getCollection, getEntry, type CollectionEntry } from "astro:content";

export type Aula = CollectionEntry<"aulas">;
export type Topico = CollectionEntry<"topicos">;
export type Animacao = CollectionEntry<"animacoes">;
export type Modulo = CollectionEntry<"modulos">;
export type Trilha = CollectionEntry<"trilhas">;

/** BASE_URL sempre terminado em "/" ("/minhas-aulas/"). */
export const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");

/** Página de uma Trilha, Módulo ou Tópico pelo id ("1-serie", "1-serie/cinematica/mru"). */
export const urlTrilhas = (id = "") => `${base}trilhas/${id ? id + "/" : ""}`;
export const urlImprimir = (id: string) => `${base}trilhas/${id}/imprimir/`;
export const urlPdf = (id: string) => `${base}trilhas/${id}/apostila.pdf`;

const porOrdem = <T extends { data: { ordem: number } }>(a: T, b: T) => a.data.ordem - b.data.ordem;

/** "1-serie/cinematica/mru" -> { trilha: "1-serie", modulo: "1-serie/cinematica" } */
export function partes(topicoId: string) {
  const [trilha, modulo] = topicoId.split("/");
  return { trilha: trilha!, modulo: `${trilha}/${modulo}` };
}

export async function professor() {
  const entrada = await getEntry("professor", "professor");
  if (!entrada) throw new Error("conteudo/professor.yaml não foi lido: confira a sintaxe do YAML.");
  return entrada.data;
}

/** Aulas em ordem crescente de `ordem`; a última é a Aula em destaque. */
export async function aulasOrdenadas() {
  return (await getCollection("aulas")).sort(porOrdem);
}

export async function animacoesPublicadas() {
  const todas = await getCollection("animacoes");
  return todas.filter((a) => a.data.estado === "publicada" && a.data.drive_id);
}

/** Confere as referências entre arquivos, para o build falhar com uma mensagem clara. */
async function conferirReferencias() {
  const [topicos, modulos, trilhas, aulas, animacoes] = await Promise.all([
    getCollection("topicos"),
    getCollection("modulos"),
    getCollection("trilhas"),
    getCollection("aulas"),
    getCollection("animacoes"),
  ]);
  const ids = (lista: { id: string }[]) => new Set(lista.map((e) => e.id));
  const [idsTopicos, idsModulos, idsTrilhas, idsAulas, idsAnimacoes] = [topicos, modulos, trilhas, aulas, animacoes].map(ids);
  const erros: string[] = [];

  for (const t of topicos) {
    const { trilha, modulo } = partes(t.id);
    if (!idsTrilhas.has(trilha)) erros.push(`Tópico ${t.id}: falta conteudo/trilhas/${trilha}/trilha.md`);
    if (!idsModulos.has(modulo)) erros.push(`Tópico ${t.id}: falta conteudo/trilhas/${modulo}/modulo.md`);
    for (const a of t.data.aulas) if (!idsAulas.has(a)) erros.push(`Tópico ${t.id}: Aula "${a}" não existe em conteudo/aulas/`);
    for (const a of t.data.animacoes_citadas)
      if (!idsAnimacoes.has(a)) erros.push(`Tópico ${t.id}: Animação citada "${a}" não existe em conteudo/animacoes/`);
  }
  for (const a of animacoes) {
    const dono = a.data.topico_id;
    if (dono && !idsTopicos.has(dono)) erros.push(`Animação ${a.id}: topico_id "${dono}" não é um Tópico existente`);
  }
  if (erros.length) throw new Error("Referências quebradas no conteúdo:\n- " + erros.join("\n- "));
}

let conferido: Promise<void> | undefined;

export async function topicosVisiveis() {
  conferido ??= conferirReferencias();
  await conferido;
  const [topicos, publicadas] = await Promise.all([getCollection("topicos"), animacoesPublicadas()]);
  const comAnimacao = new Set(publicadas.map((a) => a.data.topico_id));
  return topicos.filter((t) => t.data.apostila === "publicada" || comAnimacao.has(t.id)).sort(porOrdem);
}

/** Trilhas visíveis, cada uma com os seus Módulos visíveis e os Tópicos visíveis de cada Módulo. */
export async function arvoreDeTrilhas() {
  const [trilhas, modulos, topicos] = await Promise.all([
    getCollection("trilhas"),
    getCollection("modulos"),
    topicosVisiveis(),
  ]);
  return trilhas
    .sort(porOrdem)
    .map((trilha) => ({
      trilha,
      modulos: modulos
        .filter((m) => m.id.split("/")[0] === trilha.id)
        .sort(porOrdem)
        .map((modulo) => ({ modulo, topicos: topicos.filter((t) => partes(t.id).modulo === modulo.id) }))
        .filter((m) => m.topicos.length > 0),
    }))
    .filter((t) => t.modulos.length > 0);
}

/** Animações publicadas que pertencem ao Tópico e as que ele cita de outros. */
export async function animacoesDoTopico(topico: Topico) {
  const publicadas = await animacoesPublicadas();
  const proprias = publicadas.filter((a) => a.data.topico_id === topico.id);
  const citadas = topico.data.animacoes_citadas
    .map((id) => publicadas.find((a) => a.id === id))
    .filter((a): a is Animacao => a !== undefined && a.data.topico_id !== topico.id);
  return { proprias, citadas };
}

export async function aulasDoTopico(topico: Topico) {
  const aulas = await aulasOrdenadas();
  return topico.data.aulas.map((id) => aulas.find((a) => a.id === id)).filter((a): a is Aula => a !== undefined);
}

export async function topicosComApostila() {
  return (await topicosVisiveis()).filter((t) => t.data.apostila === "publicada");
}
