// Aulas do portfólio: cadastrar (imagem reduzida no navegador, no mesmo commit), editar e
// ordenar. A de maior `ordem` é a Aula em destaque.
import { useState } from "preact/hooks";
import * as acoes from "../acoes";
import { usePainel } from "../contexto";
import type { Arquivo, AulaDados } from "../conteudo";
import { reduzirImagem } from "../imagem";
import { Ordenar, Vazio } from "../ui";

function FormAula({ aula, fechar }: { aula: Arquivo<AulaDados> | null; fechar: () => void }) {
  const { gravar } = usePainel();
  const [v, setV] = useState({
    titulo: aula?.dados.titulo ?? "",
    descricao: aula?.dados.descricao ?? "",
    video: aula?.dados.video ?? "",
  });
  const [imagem, setImagem] = useState<{ base64: string; url: string } | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const id = aula?.id ?? "nova";

  async function escolher(e: Event) {
    const arq = (e.target as HTMLInputElement).files?.[0];
    if (!arq) return;
    try {
      setImagem(await reduzirImagem(arq));
      setErros({ ...erros, imagem: "" });
    } catch (err) {
      setErros({ ...erros, imagem: (err as Error).message });
    }
  }

  async function enviar(e: Event) {
    e.preventDefault();
    const novos: Record<string, string> = {};
    if (!v.titulo.trim()) novos.titulo = 'Preencha o campo "Título".';
    if (!v.descricao.trim()) novos.descricao = 'Preencha o campo "Descrição".';
    if (!/^https?:\/\/\S+$/.test(v.video.trim())) novos.video = "Cole o link completo do vídeo, começando com https://";
    if (!aula && !imagem) novos.imagem = "Escolha uma imagem.";
    setErros(novos);
    if (Object.values(novos).some(Boolean)) return;
    const ok = await gravar((c) => acoes.salvarAula(c, aula?.id ?? null, { ...v, imagem: imagem?.base64 }));
    if (ok) fechar();
  }

  const campo = (nome: keyof typeof v) => ({
    id: `aula-${id}-${nome}`,
    value: v[nome],
    "aria-invalid": erros[nome] ? true : undefined,
    onInput: (e: Event) => setV({ ...v, [nome]: (e.target as HTMLInputElement).value }),
  });
  const erro = (nome: string) => erros[nome] && <small class="erro-campo">{erros[nome]}</small>;

  return (
    <form class="formulario novo-formulario" onSubmit={enviar} noValidate>
      <h4>{aula ? `Editar "${aula.dados.titulo}"` : "Nova Aula"}</h4>
      <div class="campo">
        <label for={`aula-${id}-titulo`}>Título</label>
        <input {...campo("titulo")} />
        <small class="dica">O contexto da Aula: uma feira, um itinerário, um projeto.</small>
        {erro("titulo")}
      </div>
      <div class="campo">
        <label for={`aula-${id}-descricao`}>Descrição</label>
        <textarea rows={2} {...campo("descricao")} />
        <small class="dica">Uma frase sobre o experimento feito.</small>
        {erro("descricao")}
      </div>
      <div class="campo">
        <label for={`aula-${id}-video`}>Link do vídeo</label>
        <input type="url" {...campo("video")} />
        <small class="dica">No Google Drive, compartilhe como "Qualquer pessoa com o link".</small>
        {erro("video")}
      </div>
      <div class="campo">
        <label for={`aula-${id}-imagem`}>{aula ? "Trocar a imagem (opcional)" : "Imagem"}</label>
        <input id={`aula-${id}-imagem`} type="file" accept="image/*" onChange={escolher} />
        <small class="dica">Reduzida para até 1200 px antes de enviar.</small>
        {imagem && <img class="miniatura" src={imagem.url} alt="Prévia da imagem escolhida" />}
        {erro("imagem")}
      </div>
      <div class="acoes">
        <button class="botao" type="submit">
          {aula ? "Salvar" : "Cadastrar"}
        </button>
        <button class="botao-texto" type="button" onClick={fechar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export default function Aulas() {
  const { c, gravar } = usePainel();
  const [editando, setEditando] = useState<string | null>(null);

  return (
    <section>
      <h2>Aulas</h2>
      <p class="subtitulo-painel">Em ordem de exibição; a última é a Aula em destaque, como a mais recente.</p>
      {editando === "nova" ? (
        <FormAula aula={null} fechar={() => setEditando(null)} />
      ) : (
        <button type="button" class="botao-texto novo" onClick={() => setEditando("nova")}>
          + Cadastrar Aula
        </button>
      )}
      {c.aulas.length === 0 && <Vazio>Nenhuma Aula cadastrada.</Vazio>}
      <ol class="arvore">
        {c.aulas.map((a, i) => (
          <li key={a.id}>
            {editando === a.id ? (
              <FormAula aula={a} fechar={() => setEditando(null)} />
            ) : (
              <div class="item">
                <div class="item-texto">
                  <span class="item-titulo">{a.dados.titulo}</span>
                  {i === c.aulas.length - 1 && <span class="selo selo--publicada">em destaque</span>}
                  <p class="item-descricao">{a.dados.descricao}</p>
                </div>
                <div class="item-acoes">
                  <Ordenar
                    nome={a.dados.titulo}
                    primeiro={i === 0}
                    ultimo={i === c.aulas.length - 1}
                    mover={(s) => gravar((c) => acoes.mover(c, "aula", a.id, s))}
                  />
                  <button type="button" class="botao-texto" onClick={() => setEditando(a.id)}>
                    Editar
                  </button>
                  <a class="botao-texto" href={a.dados.video} target="_blank" rel="noopener">
                    Vídeo
                  </a>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
