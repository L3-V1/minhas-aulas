import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "./index";

const env = { CLIENT_ID: "Iv1.abc", CLIENT_SECRET: "segredo" };
const URL_BASE = "https://oauth.exemplo.workers.dev";

function pedido(caminho: string, { origem = "https://l3-v1.github.io", metodo = "POST", corpo }: { origem?: string | null; metodo?: string; corpo?: unknown } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (origem) headers.Origin = origem;
  return new Request(URL_BASE + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
}

function githubDevolve(resposta: unknown, status = 200) {
  const falso = vi.fn(async () => new Response(JSON.stringify(resposta), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", falso);
  return falso;
}

afterEach(() => vi.unstubAllGlobals());

describe("POST /token", () => {
  it("troca o code no GitHub com client_id e client_secret e devolve o JSON", async () => {
    const falso = githubDevolve({ access_token: "ghu_x", refresh_token: "ghr_y", expires_in: 28800 });
    const r = await worker.fetch(pedido("/token", { corpo: { code: "c123" } }), env);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ access_token: "ghu_x", refresh_token: "ghr_y", expires_in: 28800 });
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe("https://l3-v1.github.io");

    const [url, init] = falso.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://github.com/login/oauth/access_token");
    expect(new Headers(init.headers).get("Accept")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ client_id: "Iv1.abc", client_secret: "segredo", code: "c123" });
  });

  it("recusa corpo sem code", async () => {
    const falso = githubDevolve({});
    const r = await worker.fetch(pedido("/token", { corpo: {} }), env);
    expect(r.status).toBe(400);
    expect(falso).not.toHaveBeenCalled();
  });
});

describe("POST /refresh", () => {
  it("renova com grant_type=refresh_token", async () => {
    const falso = githubDevolve({ access_token: "ghu_novo" });
    const r = await worker.fetch(pedido("/refresh", { origem: "http://localhost:4321", corpo: { refresh_token: "ghr_y" } }), env);
    expect(r.status).toBe(200);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:4321");
    const [, init] = falso.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      client_id: "Iv1.abc",
      client_secret: "segredo",
      grant_type: "refresh_token",
      refresh_token: "ghr_y",
    });
  });
});

describe("CORS", () => {
  it("responde ao preflight das origens permitidas", async () => {
    const r = await worker.fetch(pedido("/token", { metodo: "OPTIONS" }), env);
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe("https://l3-v1.github.io");
    expect(r.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    expect(r.headers.get("Access-Control-Allow-Headers")).toContain("Content-Type");
  });

  it("recusa outra origem sem chamar o GitHub", async () => {
    const falso = githubDevolve({ access_token: "x" });
    const r = await worker.fetch(pedido("/token", { origem: "https://malicioso.example", corpo: { code: "c" } }), env);
    expect(r.status).toBe(403);
    expect(r.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(falso).not.toHaveBeenCalled();
  });

  it("recusa pedido sem Origin", async () => {
    const r = await worker.fetch(pedido("/token", { origem: null, corpo: { code: "c" } }), env);
    expect(r.status).toBe(403);
  });

  it("recusa preflight de outra origem", async () => {
    const r = await worker.fetch(pedido("/token", { metodo: "OPTIONS", origem: "https://l3-v1.github.io.malicioso.example" }), env);
    expect(r.status).toBe(403);
  });
});

describe("rotas", () => {
  it("404 em caminho desconhecido e 405 em GET", async () => {
    expect((await worker.fetch(pedido("/outro", { corpo: {} }), env)).status).toBe(404);
    expect((await worker.fetch(pedido("/token", { metodo: "GET" }), env)).status).toBe(405);
  });

  it("repassa o status de erro do GitHub", async () => {
    githubDevolve({ error: "bad_verification_code" }, 200);
    const r = await worker.fetch(pedido("/token", { corpo: { code: "velho" } }), env);
    expect(await r.json()).toEqual({ error: "bad_verification_code" });
  });
});
