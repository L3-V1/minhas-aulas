// Peças de interface reaproveitadas pelas telas: formulário com validação em português,
// botão com confirmação, selo de estado e botões de ordenar.
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { NOMES_ESTADO } from "./estados";

export interface Campo {
  nome: string;
  rotulo: string;
  multilinha?: boolean;
  obrigatorio?: boolean;
  tipo?: "text" | "url";
  dica?: string;
  linhas?: number;
}

export function Formulario({
  campos,
  inicial = {},
  enviar,
  rotuloEnviar = "Salvar",
  cancelar,
  limparDepois = false,
}: {
  campos: Campo[];
  inicial?: Record<string, string>;
  enviar: (valores: Record<string, string>) => Promise<boolean>;
  rotuloEnviar?: string;
  cancelar?: () => void;
  limparDepois?: boolean;
}) {
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(campos.map((c) => [c.nome, inicial[c.nome] ?? ""])),
  );
  const [erros, setErros] = useState<Record<string, string>>({});
  const [prefixo] = useState(() => Math.random().toString(36).slice(2, 8));

  async function aoEnviar(e: Event) {
    e.preventDefault();
    const novos: Record<string, string> = {};
    for (const c of campos) {
      const v = (valores[c.nome] ?? "").trim();
      if (c.obrigatorio && !v) novos[c.nome] = `Preencha o campo "${c.rotulo}".`;
      else if (c.tipo === "url" && v && !/^https?:\/\/\S+$/.test(v)) novos[c.nome] = "Cole o link completo, começando com https://";
    }
    setErros(novos);
    if (Object.keys(novos).length) return;
    const ok = await enviar(valores);
    if (ok && limparDepois) setValores(Object.fromEntries(campos.map((c) => [c.nome, ""])));
  }

  return (
    <form class="formulario" onSubmit={aoEnviar} noValidate>
      {campos.map((c) => {
        const id = `campo-${prefixo}-${c.nome}`;
        const props = {
          id,
          value: valores[c.nome],
          "aria-invalid": erros[c.nome] ? true : undefined,
          "aria-describedby": erros[c.nome] ? `${id}-erro` : undefined,
          onInput: (e: Event) => setValores({ ...valores, [c.nome]: (e.target as HTMLInputElement).value }),
        };
        return (
          <div class="campo" key={c.nome}>
            <label for={id}>
              {c.rotulo}
              {!c.obrigatorio && <span class="opcional"> (opcional)</span>}
            </label>
            {c.multilinha ? <textarea rows={c.linhas ?? 3} {...props} /> : c.tipo === "url" ? <input type="url" {...props} /> : <input type="text" {...props} />}
            {c.dica && <small class="dica">{c.dica}</small>}
            {erros[c.nome] && (
              <small class="erro-campo" id={`${id}-erro`}>
                {erros[c.nome]}
              </small>
            )}
          </div>
        );
      })}
      <div class="acoes">
        <button class="botao" type="submit">
          {rotuloEnviar}
        </button>
        {cancelar && (
          <button class="botao-texto" type="button" onClick={cancelar}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

/** Botão que pede um segundo clique ("Sim, excluir") antes de agir. */
export function Confirmar({
  rotulo,
  pergunta,
  confirmar,
  fazer,
  perigo = true,
}: {
  rotulo: string;
  pergunta: string;
  confirmar: string;
  fazer: () => void;
  perigo?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  if (!aberto)
    return (
      <button type="button" class={perigo ? "botao-texto perigo" : "botao-texto"} onClick={() => setAberto(true)}>
        {rotulo}
      </button>
    );
  return (
    <span class="confirmar" role="group" aria-label={pergunta}>
      <span>{pergunta}</span>
      <button
        type="button"
        class="botao botao--pequeno perigo"
        onClick={() => {
          setAberto(false);
          fazer();
        }}
      >
        {confirmar}
      </button>
      <button type="button" class="botao-texto" onClick={() => setAberto(false)}>
        Cancelar
      </button>
    </span>
  );
}

export function Selo({ estado }: { estado: string }) {
  return <span class={`selo selo--${estado}`}>{NOMES_ESTADO[estado] ?? estado}</span>;
}

export function Ordenar({ nome, primeiro, ultimo, mover }: { nome: string; primeiro: boolean; ultimo: boolean; mover: (s: -1 | 1) => void }) {
  return (
    <span class="ordenar">
      <button type="button" class="botao-icone" disabled={primeiro} onClick={() => mover(-1)} aria-label={`Subir ${nome}`} title="Subir">
        ↑
      </button>
      <button type="button" class="botao-icone" disabled={ultimo} onClick={() => mover(1)} aria-label={`Descer ${nome}`} title="Descer">
        ↓
      </button>
    </span>
  );
}

export function Vazio({ children }: { children: ComponentChildren }) {
  return <p class="vazio">{children}</p>;
}
