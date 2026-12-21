import { describe, expect, it } from "vitest";
import { Conflito, GitHub, type Gravacao } from "./github";

type Rota = (corpo: any, url: string) => { status?: number; json?: unknown } | undefined;

/** fetch falso: cada rota é "MÉTODO caminho" (sem o prefixo do repo); guarda as chamadas. */
function falso(rotas: Record<string, Rota | Rota[]>) {
  const chamadas: { rota: string; corpo: any; auth: string | null }[] = [];
  const contagem = new Map<string, number>();
  const f = async (url: string | URL, init: RequestInit = {}) => {
    const u = new URL(String(url));
    const caminho = u.pathname.replace("/repos/L3-V1/teste", "") + u.search;
    const rota = `${init.method ?? "GET"} ${caminho}`;
    const corpo = init.body ? JSON.parse(String(init.body)) : undefined;
    chamadas.push({ rota, corpo, auth: new Headers(init.headers).get("Authorization") });
    let r = rotas[rota];
    if (Array.isArray(r)) {
      const n = contagem.get(rota) ?? 0;
      contagem.set(rota, n + 1);
      r = r[Math.min(n, r.length - 1)];
    }
    if (!r) return new Response(JSON.stringify({ message: `rota falsa ausente: ${rota}` }), { status: 599 });
    const { status = 200, json = {} } = r(corpo, String(url)) ?? {};
    return new Response(JSON.stringify(json), { status });
  };
  return { f: f as typeof fetch, chamadas };
}

const gh = (f: typeof fetch, token = "t1", renovar = async () => "t2") =>
  new GitHub({ repo: "L3-V1/teste", token: async () => token, renovar, fetch: f });

const gravacao: Gravacao = {
  mensagem: "chore(conteudo): cria o Tópico x [skip ci]",
  mudancas: [
    { caminho: "conteudo/trilhas/a/b/x.md", conteudo: "---\ntitulo: X\n---\n" },
    { caminho: "conteudo/aulas/img/x.jpg", conteudo: "AAAA", base64: true },
    { caminho: "conteudo/trilhas/a/b/velho.md", conteudo: null },
  ],
  esperado: {
    "conteudo/trilhas/a/b/x.md": null,
    "conteudo/aulas/img/x.jpg": null,
    "conteudo/trilhas/a/b/velho.md": "shaVelho",
  },
};

const comum: Record<string, Rota | Rota[]> = {
  "GET /git/commits/base1": () => ({ json: { sha: "base1", tree: { sha: "arv1" } } }),
  "POST /git/blobs": (c) => ({ status: 201, json: { sha: c.encoding === "base64" ? "blobImg" : "blobMd" } }),
  "POST /git/trees": (c) => ({ status: 201, json: { sha: `arvore-sobre-${c.base_tree}` } }),
  "POST /git/commits": (c) => ({ status: 201, json: { sha: `commit-sobre-${c.parents[0]}` } }),
};

describe("gravar", () => {
  it("faz um commit atômico: blobs, tree sobre o main lido, commit e PATCH sem force", async () => {
    const { f, chamadas } = falso({ ...comum, "PATCH /git/refs/heads/main": () => ({ json: {} }) });
    const sha = await gh(f).gravar(gravacao, "base1");
    expect(sha).toBe("commit-sobre-base1");

    const blobs = chamadas.filter((c) => c.rota === "POST /git/blobs").map((c) => c.corpo);
    expect(blobs).toEqual([
      { content: "---\ntitulo: X\n---\n", encoding: "utf-8" },
      { content: "AAAA", encoding: "base64" },
    ]);
    const arvore = chamadas.find((c) => c.rota === "POST /git/trees")!.corpo;
    expect(arvore).toEqual({
      base_tree: "arv1",
      tree: [
        { path: "conteudo/trilhas/a/b/x.md", mode: "100644", type: "blob", sha: "blobMd" },
        { path: "conteudo/aulas/img/x.jpg", mode: "100644", type: "blob", sha: "blobImg" },
        { path: "conteudo/trilhas/a/b/velho.md", mode: "100644", type: "blob", sha: null },
      ],
    });
    const commit = chamadas.find((c) => c.rota === "POST /git/commits")!.corpo;
    expect(commit).toEqual({ message: gravacao.mensagem, tree: "arvore-sobre-arv1", parents: ["base1"] });
    const patch = chamadas.find((c) => c.rota === "PATCH /git/refs/heads/main")!.corpo;
    expect(patch).toEqual({ sha: "commit-sobre-base1", force: false });
    expect(chamadas.every((c) => c.auth === "Bearer t1")).toBe(true);
  });

  const andou = {
    "GET /git/ref/heads/main": () => ({ json: { object: { sha: "base2" } } }),
    "GET /git/commits/base2": () => ({ json: { sha: "base2", tree: { sha: "arv2" } } }),
  };

  it("se o ref andou e os arquivos não mudaram, refaz sobre o main novo", async () => {
    const { f, chamadas } = falso({
      ...comum,
      ...andou,
      "PATCH /git/refs/heads/main": [() => ({ status: 422, json: { message: "Update is not a fast forward" } }), () => ({ json: {} })],
      "GET /git/trees/arv2?recursive=1": () => ({
        json: { tree: [{ path: "conteudo/trilhas/a/b/velho.md", sha: "shaVelho", type: "blob" }, { path: "outro", sha: "z", type: "blob" }] },
      }),
    });
    const sha = await gh(f).gravar(gravacao, "base1");
    expect(sha).toBe("commit-sobre-base2");
    expect(chamadas.filter((c) => c.rota === "POST /git/blobs")).toHaveLength(2); // blobs não são reenviados
    expect(chamadas.filter((c) => c.rota === "POST /git/trees").map((c) => c.corpo.base_tree)).toEqual(["arv1", "arv2"]);
  });

  it("se um arquivo tocado mudou de sha, avisa e não sobrescreve", async () => {
    const { f, chamadas } = falso({
      ...comum,
      ...andou,
      "PATCH /git/refs/heads/main": () => ({ status: 422, json: {} }),
      "GET /git/trees/arv2?recursive=1": () => ({
        json: { tree: [{ path: "conteudo/trilhas/a/b/velho.md", sha: "shaMudou", type: "blob" }] },
      }),
    });
    await expect(gh(f).gravar(gravacao, "base1")).rejects.toBeInstanceOf(Conflito);
    expect(chamadas.filter((c) => c.rota === "PATCH /git/refs/heads/main")).toHaveLength(1);
  });

  it("arquivo novo que apareceu no main também é conflito", async () => {
    const { f } = falso({
      ...comum,
      ...andou,
      "PATCH /git/refs/heads/main": () => ({ status: 422, json: {} }),
      "GET /git/trees/arv2?recursive=1": () => ({
        json: { tree: [{ path: "conteudo/trilhas/a/b/x.md", sha: "deOutro", type: "blob" }, { path: "conteudo/trilhas/a/b/velho.md", sha: "shaVelho", type: "blob" }] },
      }),
    });
    await expect(gh(f).gravar(gravacao, "base1")).rejects.toThrow(/Recarregue/);
  });

  it("desiste depois de 3 tentativas", async () => {
    const { f, chamadas } = falso({
      ...comum,
      ...andou,
      "PATCH /git/refs/heads/main": () => ({ status: 422, json: {} }),
      "GET /git/trees/arv2?recursive=1": () => ({ json: { tree: [{ path: "conteudo/trilhas/a/b/velho.md", sha: "shaVelho", type: "blob" }] } }),
    });
    await expect(gh(f).gravar(gravacao, "base1")).rejects.toThrow(/tente de novo/);
    expect(chamadas.filter((c) => c.rota === "PATCH /git/refs/heads/main")).toHaveLength(3);
  });
});

describe("pedidos", () => {
  it("num 401 renova o token e tenta uma vez de novo", async () => {
    const { f, chamadas } = falso({
      "GET ": [() => ({ status: 401, json: {} }), () => ({ json: { full_name: "L3-V1/teste", permissions: { push: true } } })],
    });
    const repo = await gh(f).repositorio();
    expect(repo.permissions?.push).toBe(true);
    expect(chamadas.map((c) => c.auth)).toEqual(["Bearer t1", "Bearer t2"]);
  });

  it("lê a árvore da main só com conteudo/ e decodifica blobs em UTF-8, com cache por sha", async () => {
    const texto = "título: Á\n";
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(texto)));
    const { f, chamadas } = falso({
      "GET /commits/main": () => ({ json: { sha: "c1", commit: { tree: { sha: "arv" } } } }),
      "GET /git/trees/arv?recursive=1": () => ({
        json: {
          tree: [
            { path: "conteudo", type: "tree", sha: "d" },
            { path: "conteudo/aulas/x.md", type: "blob", sha: "s1" },
            { path: "site/index.astro", type: "blob", sha: "s2" },
          ],
        },
      }),
      "GET /git/blobs/s1": () => ({ json: { content: b64.slice(0, 4) + "\n" + b64.slice(4), encoding: "base64" } }),
    });
    const g = gh(f);
    expect(await g.lerArvore()).toEqual({ base: "c1", entradas: [{ caminho: "conteudo/aulas/x.md", sha: "s1" }] });
    expect(await g.lerTexto("s1")).toBe(texto);
    await g.lerTexto("s1");
    expect(chamadas.filter((c) => c.rota === "GET /git/blobs/s1")).toHaveLength(1);
  });
});
