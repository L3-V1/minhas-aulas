import { createContext } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import type { Gravar } from "./acoes";
import type { Conteudo } from "./conteudo";
import type { GitHub } from "./github";

export interface Painel {
  c: Conteudo;
  gh: GitHub;
  /** Monta a gravação com o conteúdo atual, grava num commit e recarrega; false se falhou. */
  gravar: (fazer: (c: Conteudo) => Gravar, sucesso?: string) => Promise<boolean>;
  recarregar: () => Promise<void>;
  ocupado: boolean;
}

export const ContextoPainel = createContext<Painel | null>(null);

export function usePainel(): Painel {
  const p = useContext(ContextoPainel);
  if (!p) throw new Error("fora do painel");
  return p;
}

/** Rota atual pelo hash: "#topico/1-serie/cinematica/mru" -> ["topico", "1-serie/cinematica/mru"]. */
export function useRota(): [string, string] {
  const ler = (): [string, string] => {
    const h = decodeURIComponent(location.hash.replace(/^#/, ""));
    const i = h.indexOf("/");
    return i < 0 ? [h || "trilhas", ""] : [h.slice(0, i), h.slice(i + 1)];
  };
  const [rota, setRota] = useState(ler);
  useEffect(() => {
    const mudou = () => {
      setRota(ler());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", mudou);
    return () => removeEventListener("hashchange", mudou);
  }, []);
  return rota;
}

export const MSG_FILA = "Gravado. O worker atende o pedido no próximo ciclo (a cada 5 min, com o PC do Levi ligado).";
export const MSG_SITE = "Gravado. O site atualiza em 1 a 2 min.";

const formato = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
export const dataHora = (iso: string | number) => formato.format(new Date(iso));

export function haQuanto(ms: number, agora = Date.now()): string {
  const min = Math.round((agora - ms) / 60_000);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
  const d = Math.floor(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}
