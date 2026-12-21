// Login do painel com o GitHub App "Minhas Aulas painel". O navegador manda o usuário ao
// GitHub com um `state` aleatório, recebe o `code` de volta nesta mesma página e o troca
// pelo token no Cloudflare Worker (oauth/), que guarda o client_secret. O token de usuário
// expira em 8 h: é renovado sozinho antes disso e num 401.

export const REPO: string = import.meta.env.PUBLIC_REPO || "L3-V1/minhas-aulas";
const CLIENT_ID: string = import.meta.env.PUBLIC_GITHUB_CLIENT_ID ?? "";
const OAUTH_URL: string = (import.meta.env.PUBLIC_OAUTH_URL ?? "").replace(/\/$/, "");

const CHAVE_TOKEN = "painel:token";
const CHAVE_STATE = "painel:state";
/** Renova com esta folga antes de expirar. */
const FOLGA_MS = 5 * 60_000;

interface Token {
  access: string;
  refresh: string | null;
  /** ms desde 1970; null se o token não expira. */
  expira: number | null;
}

export const configurado = () => Boolean(CLIENT_ID && OAUTH_URL);

function ler(): Token | null {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_TOKEN) ?? "null");
  } catch {
    return null;
  }
}

function guardar(r: { access_token: string; refresh_token?: string; expires_in?: number }) {
  const t: Token = {
    access: r.access_token,
    refresh: r.refresh_token ?? null,
    expira: r.expires_in ? Date.now() + r.expires_in * 1000 : null,
  };
  localStorage.setItem(CHAVE_TOKEN, JSON.stringify(t));
  return t;
}

export function sair() {
  localStorage.removeItem(CHAVE_TOKEN);
  sessionStorage.removeItem(CHAVE_STATE);
}

export const logado = () => ler() !== null;

/** Endereço desta página sem query nem hash: é o callback cadastrado no GitHub App. */
const callback = () => location.origin + location.pathname;

export function entrar() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const state = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(CHAVE_STATE, state);
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", CLIENT_ID);
  url.searchParams.set("redirect_uri", callback());
  url.searchParams.set("state", state);
  location.assign(url.toString());
}

async function trocar(rota: "token" | "refresh", corpo: Record<string, string>) {
  const r = await fetch(`${OAUTH_URL}/${rota}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Error(j.error_description || j.error || `o servidor de login respondeu ${r.status}`);
  }
  return guardar(j);
}

/**
 * Na volta do GitHub (?code=...&state=...): confere o state, troca o code e limpa o endereço.
 * Devolve false se não era uma volta de login.
 */
export async function concluirEntrada(): Promise<boolean> {
  const params = new URLSearchParams(location.search);
  const code = params.get("code");
  const state = params.get("state");
  const erro = params.get("error_description") ?? params.get("error");
  if (!code && !erro) return false;
  history.replaceState(null, "", callback() + location.hash);
  const esperado = sessionStorage.getItem(CHAVE_STATE);
  sessionStorage.removeItem(CHAVE_STATE);
  if (erro) throw new Error(`O GitHub não autorizou: ${erro}`);
  if (!esperado || state !== esperado) throw new Error("O login não pôde ser conferido (state diferente). Tente entrar de novo.");
  await trocar("token", { code: code! });
  return true;
}

let renovando: Promise<string> | null = null;

/** Renova o token agora (num 401 ou perto de expirar). Sem refresh possível, sai. */
export function renovar(): Promise<string> {
  renovando ??= (async () => {
    const t = ler();
    if (!t?.refresh) {
      sair();
      throw new Error("A sessão expirou. Entre de novo.");
    }
    try {
      return (await trocar("refresh", { refresh_token: t.refresh })).access;
    } catch (e) {
      sair();
      throw new Error(`A sessão expirou (${(e as Error).message}). Entre de novo.`);
    }
  })().finally(() => {
    renovando = null;
  });
  return renovando;
}

/** Token válido para a próxima chamada, renovando antes de expirar. */
export async function token(): Promise<string> {
  const t = ler();
  if (!t) throw new Error("Entre com o GitHub para continuar.");
  if (t.expira !== null && t.expira - Date.now() < FOLGA_MS) return renovar();
  return t.access;
}
