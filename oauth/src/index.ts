// Troca OAuth do painel (/minhas-aulas/painel/): o navegador não pode guardar o client_secret
// do GitHub App, então este Worker recebe o `code` (ou o refresh_token), acrescenta
// client_id/client_secret e repassa ao GitHub. Não guarda nada.
//   POST /token   {code}           -> {access_token, refresh_token, expires_in, ...}
//   POST /refresh {refresh_token}  -> idem
// Só aceita as origens do callback; qualquer outra recebe 403 sem chamar o GitHub.

export interface Env {
  CLIENT_ID: string;
  CLIENT_SECRET: string;
}

const ORIGENS = new Set(["https://l3-v1.github.io", "http://localhost:4321"]);
const GITHUB = "https://github.com/login/oauth/access_token";

function cors(origem: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origem,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(dados: unknown, status: number, cabecalhos: Record<string, string> = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json", ...cabecalhos },
  });
}

async function lerCorpo(pedido: Request): Promise<Record<string, unknown>> {
  try {
    const corpo = await pedido.json();
    return corpo && typeof corpo === "object" ? (corpo as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export default {
  async fetch(pedido: Request, env: Env): Promise<Response> {
    const origem = pedido.headers.get("Origin") ?? "";
    if (!ORIGENS.has(origem)) return json({ error: "origem_recusada" }, 403);
    const c = cors(origem);

    if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: c });

    const { pathname } = new URL(pedido.url);
    if (pathname !== "/token" && pathname !== "/refresh") return json({ error: "nao_encontrado" }, 404, c);
    if (pedido.method !== "POST") return json({ error: "metodo_nao_permitido" }, 405, { ...c, Allow: "POST, OPTIONS" });

    const corpo = await lerCorpo(pedido);
    const campo = pathname === "/token" ? "code" : "refresh_token";
    const valor = corpo[campo];
    if (typeof valor !== "string" || !valor) return json({ error: `falta_${campo}` }, 400, c);

    const params: Record<string, string> = { client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET };
    if (pathname === "/token") params.code = valor;
    else Object.assign(params, { grant_type: "refresh_token", refresh_token: valor });

    const resposta = await fetch(GITHUB, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    // O GitHub devolve 200 até nos erros ({"error": ...}); o painel olha o corpo.
    return new Response(await resposta.text(), {
      status: resposta.status,
      headers: { "Content-Type": "application/json", ...c },
    });
  },
};
