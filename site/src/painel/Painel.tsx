// Raiz do painel: login, conferência de permissão, carga do conteudo/ e as abas.
import { useEffect, useMemo, useState } from "preact/hooks";
import type { Gravar } from "./acoes";
import { concluirEntrada, configurado, entrar, logado, renovar, REPO, sair, token } from "./auth";
import { ContextoPainel, MSG_SITE, useRota, type Painel as TipoPainel } from "./contexto";
import { montarConteudo, precisaLer, type Conteudo } from "./conteudo";
import { Conflito, ErroApi, GitHub } from "./github";
import Animacoes from "./telas/Animacoes";
import Animacao from "./telas/Animacao";
import Aulas from "./telas/Aulas";
import Fila from "./telas/Fila";
import Topico from "./telas/Topico";
import Trilhas from "./telas/Trilhas";

type Sessao =
  | { fase: "carregando" }
  | { fase: "fora"; erro?: string }
  | { fase: "sem-permissao"; login?: string }
  | { fase: "dentro"; login: string; avatar: string };

interface Aviso {
  tipo: "ok" | "erro";
  texto: string;
  /** Conflito: o aviso oferece recarregar. */
  recarregar?: boolean;
}

const ABAS = [
  { rota: "trilhas", nome: "Trilhas", tambem: ["topico"] },
  { rota: "animacoes", nome: "Animações", tambem: ["animacao"] },
  { rota: "aulas", nome: "Aulas", tambem: [] },
  { rota: "fila", nome: "Fila", tambem: [] },
];

export default function Painel() {
  const [sessao, setSessao] = useState<Sessao>({ fase: "carregando" });
  const [c, setC] = useState<Conteudo | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [rota, parametro] = useRota();
  const gh = useMemo(() => new GitHub({ repo: REPO, token, renovar }), []);

  // O aviso da última ação vale para a tela em que ela foi feita.
  useEffect(() => setAviso((a) => (a?.tipo === "ok" ? null : a)), [rota, parametro]);

  async function carregar() {
    const { base, entradas } = await gh.lerArvore();
    const lidas = await Promise.all(
      entradas.filter((e) => precisaLer(e.caminho)).map(async (e) => [e.caminho, await gh.lerTexto(e.sha)] as const),
    );
    setC(montarConteudo(base, entradas, new Map(lidas)));
  }

  useEffect(() => {
    (async () => {
      try {
        await concluirEntrada();
      } catch (e) {
        setSessao({ fase: "fora", erro: (e as Error).message });
        return;
      }
      if (!logado()) return setSessao({ fase: "fora" });
      try {
        const [repo, usuario] = await Promise.all([gh.repositorio(), gh.usuario()]);
        if (!repo.permissions?.push) {
          sair();
          return setSessao({ fase: "sem-permissao", login: usuario.login });
        }
        setSessao({ fase: "dentro", login: usuario.login, avatar: usuario.avatar_url });
        await carregar();
      } catch (e) {
        // 404: o App não está instalado no repositório ou a conta não tem acesso a ele.
        if (e instanceof ErroApi && (e.status === 404 || e.status === 403)) {
          sair();
          return setSessao({ fase: "sem-permissao" });
        }
        setSessao({ fase: "fora", erro: (e as Error).message });
      }
    })();
  }, []);

  async function gravar(fazer: (c: Conteudo) => Gravar, sucesso?: string): Promise<boolean> {
    if (!c) return false;
    setOcupado(true);
    setAviso(null);
    try {
      const g = fazer(c);
      if (!g.mudancas.length) {
        setAviso({ tipo: "ok", texto: "Nada mudou." });
        return true;
      }
      await gh.gravar(g, c.base);
      await carregar();
      setAviso({ tipo: "ok", texto: sucesso ?? (g.pular ? "Gravado." : MSG_SITE) });
      return true;
    } catch (e) {
      setAviso({ tipo: "erro", texto: (e as Error).message, recarregar: e instanceof Conflito });
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function recarregar() {
    setOcupado(true);
    try {
      await carregar();
      setAviso(null);
    } catch (e) {
      setAviso({ tipo: "erro", texto: `Não consegui recarregar: ${(e as Error).message}` });
    } finally {
      setOcupado(false);
    }
  }

  if (sessao.fase === "carregando") return <p class="painel-carregando">Carregando o painel...</p>;

  if (sessao.fase === "fora" || sessao.fase === "sem-permissao")
    return (
      <main class="painel-entrada">
        <h1>Painel</h1>
        {sessao.fase === "sem-permissao" ? (
          <div class="aviso-painel erro" role="alert">
            <p>
              <strong>Esta conta {sessao.login ? `(${sessao.login}) ` : ""}não tem permissão para editar o site.</strong>
            </p>
            <p>
              Peça ao Levi para convidar a sua conta como colaboradora do repositório {REPO}. Para entrar com outra conta, saia do
              GitHub em github.com antes.
            </p>
          </div>
        ) : (
          <p class="apresentacao">Aqui o Professor e o Levi montam as Trilhas, pedem Apostilas e Animações e cadastram Aulas.</p>
        )}
        {sessao.fase === "fora" && sessao.erro && (
          <p class="aviso-painel erro" role="alert">
            {sessao.erro}
          </p>
        )}
        {configurado() ? (
          <p class="capa-acoes">
            <button type="button" class="botao" onClick={entrar}>
              Entrar com GitHub
            </button>
          </p>
        ) : (
          <p class="aviso-painel erro">
            Painel sem configuração: faltam PUBLIC_GITHUB_CLIENT_ID e PUBLIC_OAUTH_URL (ver site/.env.example).
          </p>
        )}
      </main>
    );

  const aba = ABAS.find((a) => a.rota === rota || a.tambem.includes(rota)) ?? ABAS[0]!;
  const contexto: TipoPainel | null = c ? { c, gh, gravar, recarregar, ocupado } : null;

  return (
    <>
      <header class="painel-topo">
        <div class="painel-marca">
          <strong>Painel</strong>
          <span class="painel-repo">{REPO}</span>
        </div>
        <nav aria-label="Seções do painel">
          <ul class="painel-abas">
            {ABAS.map((a) => (
              <li key={a.rota}>
                <a href={`#${a.rota}`} aria-current={a === aba ? "page" : undefined}>
                  {a.nome}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div class="painel-usuario">
          <img src={sessao.avatar} alt="" width={28} height={28} />
          <span>{sessao.login}</span>
          <button
            type="button"
            class="botao-texto"
            onClick={() => {
              sair();
              location.reload();
            }}
          >
            Sair
          </button>
        </div>
      </header>

      <main class="painel-corpo">
        <ul class="avisos-fixos">
          <li>A geração de Apostilas e Animações roda no PC do Levi: só anda com ele ligado.</li>
          <li>Depois de publicar, o site leva 1 a 2 min para atualizar.</li>
        </ul>

        <div class="painel-status" aria-live="polite">
          {ocupado && <p class="aviso-painel">Gravando...</p>}
          {aviso && (
            <p class={`aviso-painel ${aviso.tipo}`} role={aviso.tipo === "erro" ? "alert" : "status"}>
              <span>{aviso.texto}</span>
              {aviso.recarregar && (
                <button type="button" class="botao botao--pequeno" onClick={recarregar}>
                  Recarregar
                </button>
              )}
              <button type="button" class="botao-texto" onClick={() => setAviso(null)} aria-label="Fechar aviso">
                ×
              </button>
            </p>
          )}
        </div>

        {!contexto ? (
          <p class="painel-carregando">Lendo o conteúdo do repositório...</p>
        ) : (
          <ContextoPainel.Provider value={contexto}>
            {contexto.c.erros.length > 0 && (
              <div class="aviso-painel erro">
                <p>Arquivos com erro (o painel não os mostra; corrija no GitHub):</p>
                <ul>
                  {contexto.c.erros.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            <fieldset class="painel-tela" disabled={ocupado}>
              {rota === "topico" ? (
                <Topico id={parametro} />
              ) : rota === "animacao" ? (
                <Animacao id={parametro} />
              ) : aba.rota === "animacoes" ? (
                <Animacoes />
              ) : aba.rota === "aulas" ? (
                <Aulas />
              ) : aba.rota === "fila" ? (
                <Fila />
              ) : (
                <Trilhas />
              )}
            </fieldset>
          </ContextoPainel.Provider>
        )}
      </main>
    </>
  );
}
