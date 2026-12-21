// Formulário de pedido de Animação: vira um JSON `pedida` em conteudo/animacoes/.
import { useState } from "preact/hooks";
import * as acoes from "../acoes";
import { MSG_FILA, usePainel } from "../contexto";
import { modulosDe, topicosDe } from "../conteudo";

export default function PedirAnimacao({ topicoFixo }: { topicoFixo?: string }) {
  const { c, gravar } = usePainel();
  const [aberto, setAberto] = useState(false);
  const [v, setV] = useState({ topico: topicoFixo ?? "", titulo: "", objetivo: "", publico: "Alunos do ensino médio", minutos: "2" });
  const [erros, setErros] = useState<Record<string, string>>({});
  const campo = (nome: keyof typeof v) => ({
    value: v[nome],
    "aria-invalid": erros[nome] ? true : undefined,
    onInput: (e: Event) => setV({ ...v, [nome]: (e.target as HTMLInputElement).value }),
  });

  if (!aberto)
    return (
      <button type="button" class="botao-texto novo" onClick={() => setAberto(true)}>
        + Pedir Animação
      </button>
    );

  async function enviar(e: Event) {
    e.preventDefault();
    const novos: Record<string, string> = {};
    if (!v.topico) novos.topico = "Escolha o Tópico.";
    if (!v.titulo.trim()) novos.titulo = 'Preencha o campo "Assunto da Animação".';
    if (!v.objetivo.trim()) novos.objetivo = 'Preencha o campo "Objetivo".';
    if (!v.publico.trim()) novos.publico = 'Preencha o campo "Público".';
    setErros(novos);
    if (Object.keys(novos).length) return;
    const ok = await gravar(
      (c) => acoes.pedirAnimacao(c, { ...v, minutos: Number(v.minutos) as 1 | 2 | 3 }, new Date()),
      MSG_FILA,
    );
    if (ok) {
      setAberto(false);
      setV({ ...v, titulo: "", objetivo: "" });
    }
  }

  const erro = (nome: string) => erros[nome] && <small class="erro-campo">{erros[nome]}</small>;

  return (
    <form class="formulario novo-formulario" onSubmit={enviar} noValidate>
      <h4>Pedir Animação</h4>
      {!topicoFixo && (
        <div class="campo">
          <label for="pa-topico">Tópico</label>
          <select id="pa-topico" {...campo("topico")} onChange={campo("topico").onInput}>
            <option value="">Escolha...</option>
            {c.trilhas.map((t) =>
              modulosDe(c, t.id).map((m) => (
                <optgroup key={m.id} label={`${t.dados.titulo} › ${m.dados.titulo}`}>
                  {topicosDe(c, m.id).map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.dados.titulo}
                    </option>
                  ))}
                </optgroup>
              )),
            )}
          </select>
          {erro("topico")}
        </div>
      )}
      <div class="campo">
        <label for="pa-titulo">Assunto da Animação</label>
        <input id="pa-titulo" {...campo("titulo")} />
        <small class="dica">Ex.: "Gráfico v × t no MRU". Vira o nome do arquivo, que não muda depois.</small>
        {erro("titulo")}
      </div>
      <div class="campo">
        <label for="pa-objetivo">Objetivo</label>
        <textarea id="pa-objetivo" rows={3} {...campo("objetivo")} />
        <small class="dica">O que o aluno deve entender no fim.</small>
        {erro("objetivo")}
      </div>
      <div class="campo">
        <label for="pa-publico">Público</label>
        <input id="pa-publico" {...campo("publico")} />
        {erro("publico")}
      </div>
      <div class="campo">
        <label for="pa-minutos">Duração</label>
        <select id="pa-minutos" {...campo("minutos")} onChange={campo("minutos").onInput}>
          <option value="1">1 min</option>
          <option value="2">2 min</option>
          <option value="3">3 min</option>
        </select>
      </div>
      <div class="acoes">
        <button class="botao" type="submit">
          Pedir
        </button>
        <button class="botao-texto" type="button" onClick={() => setAberto(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
