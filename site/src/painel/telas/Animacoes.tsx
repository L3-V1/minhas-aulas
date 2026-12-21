// Lista das Animações por Tópico, com filtro por estado, e o pedido de uma nova.
import { useState } from "preact/hooks";
import { usePainel } from "../contexto";
import { NOMES_ESTADO } from "../estados";
import { Selo, Vazio } from "../ui";
import PedirAnimacao from "./PedirAnimacao";

export default function Animacoes() {
  const { c } = usePainel();
  const [filtro, setFiltro] = useState("");
  const lista = c.animacoes.filter((a) => !filtro || a.dados.estado === filtro);
  const porTopico = new Map<string, typeof lista>();
  for (const a of lista) {
    const k = a.dados.topico_id ?? "";
    porTopico.set(k, [...(porTopico.get(k) ?? []), a]);
  }
  const ordem = [...c.topicos.map((t) => t.id), ""];
  const grupos = [...porTopico.entries()].sort(([a], [b]) => ordem.indexOf(a) - ordem.indexOf(b));
  const estados = [...new Set(c.animacoes.map((a) => a.dados.estado))];

  return (
    <section>
      <h2>Animações</h2>
      <PedirAnimacao />
      <div class="filtro">
        <label for="filtro-estado">Mostrar</label>
        <select id="filtro-estado" value={filtro} onChange={(e) => setFiltro((e.target as HTMLSelectElement).value)}>
          <option value="">todas</option>
          {estados.map((e) => (
            <option key={e} value={e}>
              {NOMES_ESTADO[e] ?? e}
            </option>
          ))}
        </select>
      </div>
      {grupos.length === 0 && <Vazio>{filtro ? "Nenhuma Animação nesse estado." : "Nenhuma Animação ainda. Peça a primeira acima."}</Vazio>}
      {grupos.map(([topico, anims]) => (
        <section class="bloco" key={topico}>
          <h3>
            {topico ? (
              <a href={`#topico/${topico}`}>{c.topicos.find((t) => t.id === topico)?.dados.titulo ?? topico}</a>
            ) : (
              "Sem Tópico"
            )}
          </h3>
          <ul class="lista">
            {anims.map((a) => (
              <li key={a.id}>
                <a href={`#animacao/${a.id}`}>{a.dados.roteiro?.titulo || a.dados.topico || a.id}</a> <Selo estado={a.dados.estado} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
