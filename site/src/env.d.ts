interface ImportMetaEnv {
  /** Repositório que o painel lê e grava ("dono/nome"); no desenvolvimento, o repo de teste. */
  readonly PUBLIC_REPO?: string;
  /** Client ID do GitHub App "Minhas Aulas painel". */
  readonly PUBLIC_GITHUB_CLIENT_ID?: string;
  /** Endereço do Cloudflare Worker de oauth/ (https://minhas-aulas-oauth.<conta>.workers.dev). */
  readonly PUBLIC_OAUTH_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
