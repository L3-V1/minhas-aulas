// Camada de dados do painel sobre a API REST do GitHub. Leitura: a árvore da main numa
// chamada e os blobs sob demanda (cache por sha). Escrita: um commit atômico pela Git Data
// API (blobs → tree sobre a main → commit → PATCH do ref sem force). Se a main andou no meio
// (o worker commitou), refaz sobre a nova só se nenhum arquivo tocado mudou; senão, Conflito.
import type { Entrada } from "./conteudo";

const API = "https://api.github.com";
const RAMO = "main";
const TENTATIVAS = 3;

export class ErroApi extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export class Conflito extends Error {
  constructor() {
    super("Este item foi atualizado (pelo worker ou por outra pessoa). Recarregue para ver a versão nova.");
  }
}

export interface Mudanca {
  caminho: string;
  /** Texto do arquivo (ou base64, com `base64: true`); null apaga o arquivo. */
  conteudo: string | null;
  base64?: boolean;
}

export interface Gravacao {
  mudancas: Mudanca[];
  mensagem: string;
  /** sha de cada arquivo tocado quando foi lido (null: não existia). */
  esperado: Record<string, string | null>;
}

export interface UltimoCommit {
  sha: string;
  mensagem: string;
  data: string;
  autor: string;
}

interface Opcoes {
  repo: string;
  token: () => Promise<string>;
  /** Chamado num 401: renova e devolve o token novo. */
  renovar: () => Promise<string>;
  fetch?: typeof fetch;
}

function decodificar(base64: string): string {
  const bin = atob(base64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export class GitHub {
  private blobs = new Map<string, Promise<string>>();
  private f: typeof fetch;

  constructor(private op: Opcoes) {
    this.f = op.fetch ?? ((...a) => fetch(...a));
  }

  get repo() {
    return this.op.repo;
  }

  private async chamar(url: string, init: RequestInit, token: string) {
    return this.f(url, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  }

  /** Pedido à API; caminho relativo ao repositório se começa com "/" ou "?", absoluto se com "!". */
  async pedirResposta(caminho: string, metodo = "GET", corpo?: unknown): Promise<Response> {
    const url = caminho.startsWith("!") ? API + caminho.slice(1) : `${API}/repos/${this.op.repo}${caminho}`;
    const init: RequestInit = { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) };
    let r = await this.chamar(url, init, await this.op.token());
    if (r.status === 401) r = await this.chamar(url, init, await this.op.renovar());
    return r;
  }

  async pedir<T = any>(caminho: string, metodo = "GET", corpo?: unknown): Promise<T> {
    const r = await this.pedirResposta(caminho, metodo, corpo);
    if (!r.ok) {
      const msg = await r.json().then((j: any) => j?.message, () => "");
      throw new ErroApi(r.status, `GitHub respondeu ${r.status}${msg ? `: ${msg}` : ""}`);
    }
    return r.json() as Promise<T>;
  }

  repositorio() {
    return this.pedir<{ full_name: string; permissions?: { push?: boolean } }>("");
  }

  usuario() {
    return this.pedir<{ login: string; name: string | null; avatar_url: string }>("!/user");
  }

  /** Commit atual da main e os arquivos de conteudo/. */
  async lerArvore(): Promise<{ base: string; entradas: Entrada[] }> {
    const commit = await this.pedir(`/commits/${RAMO}`);
    const arvore = await this.pedir(`/git/trees/${commit.commit.tree.sha}?recursive=1`);
    const entradas = (arvore.tree as { path: string; type: string; sha: string }[])
      .filter((e) => e.type === "blob" && e.path.startsWith("conteudo/"))
      .map((e) => ({ caminho: e.path, sha: e.sha }));
    return { base: commit.sha, entradas };
  }

  /** Texto de um blob (UTF-8), com cache por sha: o mesmo sha é sempre o mesmo conteúdo. */
  lerTexto(sha: string): Promise<string> {
    let p = this.blobs.get(sha);
    if (!p) {
      p = this.pedir(`/git/blobs/${sha}`).then((b) => decodificar(b.content));
      p.catch(() => this.blobs.delete(sha));
      this.blobs.set(sha, p);
    }
    return p;
  }

  private async arvoreDe(commit: string): Promise<string> {
    return (await this.pedir(`/git/commits/${commit}`)).tree.sha;
  }

  /** Grava a Gravacao num só commit sobre `base` (o commit lido); devolve o sha do commit novo. */
  async gravar(g: Gravacao, base: string): Promise<string> {
    let pai = base;
    let arvorePai = await this.arvoreDe(pai);

    const shas: (string | null)[] = [];
    for (const m of g.mudancas) {
      if (m.conteudo === null) {
        shas.push(null);
        continue;
      }
      const blob = await this.pedir("/git/blobs", "POST", { content: m.conteudo, encoding: m.base64 ? "base64" : "utf-8" });
      shas.push(blob.sha);
    }
    const entradas = g.mudancas.map((m, i) => ({ path: m.caminho, mode: "100644", type: "blob", sha: shas[i] }));

    for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
      const arvore = await this.pedir("/git/trees", "POST", { base_tree: arvorePai, tree: entradas });
      const commit = await this.pedir("/git/commits", "POST", { message: g.mensagem, tree: arvore.sha, parents: [pai] });
      const r = await this.pedirResposta(`/git/refs/heads/${RAMO}`, "PATCH", { sha: commit.sha, force: false });
      if (r.ok) return commit.sha;
      if (r.status !== 422) throw new ErroApi(r.status, `GitHub recusou a gravação (${r.status})`);

      // A main andou: só segue se os arquivos tocados estão como foram lidos.
      pai = (await this.pedir(`/git/ref/heads/${RAMO}`)).object.sha;
      arvorePai = await this.arvoreDe(pai);
      const atual = await this.pedir(`/git/trees/${arvorePai}?recursive=1`);
      const agora = new Map((atual.tree as { path: string; sha: string }[]).map((e) => [e.path, e.sha]));
      for (const [caminho, sha] of Object.entries(g.esperado)) {
        if ((agora.get(caminho) ?? null) !== sha) throw new Conflito();
      }
    }
    throw new Error("A main mudou várias vezes seguidas enquanto gravava; tente de novo em instantes.");
  }

  /** Último commit que tocou o arquivo (a data é a que o worker usa para ordenar a Fila). */
  async ultimoCommit(caminho: string): Promise<UltimoCommit | null> {
    const lista = await this.pedir<any[]>(`/commits?sha=${RAMO}&per_page=1&path=${encodeURIComponent(caminho)}`);
    return lista[0] ? paraUltimo(lista[0]) : null;
  }

  /** Último commit do worker (autor `worker`, e-mail worker@minhas-aulas.invalid). */
  async ultimoDoWorker(): Promise<UltimoCommit | null> {
    const lista = await this.pedir<any[]>(`/commits?sha=${RAMO}&per_page=1&author=worker%40minhas-aulas.invalid`);
    return lista[0] ? paraUltimo(lista[0]) : null;
  }
}

function paraUltimo(c: any): UltimoCommit {
  return { sha: c.sha, mensagem: c.commit.message, data: c.commit.committer?.date ?? c.commit.author?.date, autor: c.commit.author?.name };
}
