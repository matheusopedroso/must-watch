/*
 * Filtro de estúdio do Elenco (components/titulo/AbaElenco.vue): quando a dublagem do título passou
 * por mais de um estúdio (a original e a redublagem, um estúdio por temporada…), a aba mostra
 * "Todos · Estúdio 1 · Estúdio 2" e cada um deixa só os dubladores daquele estúdio.
 * Usa a dublagem já lida (o `estudio` de cada dublador, ou os `estudios` de quem gravou em mais
 * de um): nenhuma leitura a mais. Só regra; testes em tests/estudios-do-elenco.test.mjs.
 */
import { limparNomeEstudio } from '@/utils/nomeEstudio'

/* os estúdios de um dublador (ou de uma voz adicional): o principal e os outros, sem repetir */
export function estudiosDoDublador(d) {
  const nomes = [
    d?.estudio,
    ...(Array.isArray(d?.estudios) ? d.estudios.map((e) => (typeof e === 'string' ? e : e?.nome)) : []),
  ].map((n) => (n ? limparNomeEstudio(n) : '')).filter(Boolean)
  return [...new Set(nomes)]
}

export const ehDoEstudio = (d, estudio) => !estudio || estudiosDoDublador(d).includes(estudio)

/* os dubladores de um ator que gravaram no estúdio escolhido ('' = todos) */
export const doEstudio = (dubladores = [], estudio = '') =>
  (!estudio ? dubladores || [] : (dubladores || []).filter((d) => ehDoEstudio(d, estudio)))

/*
 * Os estúdios da obra, do que dublou mais personagens para o que dublou menos (empate: pelo nome).
 *   elenco         os atores (principais e demais; quem aparece nas duas listas conta uma vez)
 *   dubladoresDe   (ator) → a lista de dubladores dele
 *   vozes          as vozes adicionais (cada uma conta como um personagem do estúdio dela)
 * → [{ nome, total }]
 */
export function estudiosDoElenco(elenco = [], dubladoresDe = () => [], vozes = []) {
  const contagem = new Map()
  const somar = (nomes) => { for (const n of nomes) contagem.set(n, (contagem.get(n) || 0) + 1) }
  const vistos = new Set()
  for (const ator of elenco || []) {
    const id = ator?.id ?? ator?.nome
    if (!ator || vistos.has(id)) continue
    vistos.add(id)
    somar(new Set((dubladoresDe(ator) || []).flatMap(estudiosDoDublador)))
  }
  for (const v of vozes || []) somar(estudiosDoDublador(v))
  return [...contagem]
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
}
