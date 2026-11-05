/*
 * Ver de novo um filme ("Vi de novo", no ⋮ Mais da página do filme). Duas fontes falam das
 * mesmas vezes:
 *   - o app: a primeira vez em `quando` e cada revisão em `revisoes` ([ms]);
 *   - o Trakt: todas as reproduções em `reproducoesTrakt` ([ms], gravadas pela função
 *     traktSync — functions/traktHistorico.js).
 *   - o Letterboxd: os dias do diário de quem importou (`reproducoesLetterboxd`, ao meio-dia:
 *     o diário só tem o dia — utils/letterboxd.js).
 * Quem marca no app com o Trakt ligado manda a vez para lá também; por isso as listas se
 * juntam sem repetir: uma reprodução do Trakt a menos de 3 h de uma vez do app é a mesma; um
 * dia do Letterboxd em que já há outra vez (de qualquer fonte) também. E um
 * dia corrigido no lápis ("Visto em…") guarda o antigo em `substituidas`, para a reprodução do
 * Trakt daquele dia não voltar como uma vez a mais.
 * Só regra; testes em tests/revisoes.test.mjs.
 *
 *   sessoesDoItem(item)            → [ms]: todas as vezes com data, sem repetir, em ordem
 *   datasDoItem(item)              → as vezes + a última do Trakt, se for outra
 *   ultimaVez(item)                → ms da vez mais recente (ou null)
 *   vezesQueViu(item)              → quantas vezes (0 sem item; "já tinha visto" sem data conta 1)
 *   comRevisao(item, agora)        → o item com mais uma vez
 *   semRevisao(item, ms)           → o item sem aquela revisão (o Desfazer)
 *   trocarUltimaVez(item, quando)  → o dia corrigido vai para a vez mais recente
 */
const MESMA_VEZ_MS = 3 * 60 * 60 * 1000
const datas = (lista) => (Array.isArray(lista) ? lista.map(Number).filter((n) => n > 0) : [])
const ordenar = (lista) => [...lista].sort((a, b) => a - b)
const perto = (lista, ms) => lista.some((d) => Math.abs(d - ms) <= MESMA_VEZ_MS)
const diaDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }
const mesmoDia = (lista, ms) => lista.some((d) => diaDe(d) === diaDe(ms))

const doApp = (item) => {
  const primeira = Number(item?.quando || 0) || Number(item?.ultimaAssistidaEm || 0)
  return [...(primeira ? [primeira] : []), ...datas(item?.revisoes)]
}

export function sessoesDoItem(item) {
  const app = doApp(item)
  const ignorar = [...app, ...datas(item?.substituidas)]
  const doTrakt = datas(item?.reproducoesTrakt).filter((ms) => !perto(ignorar, ms))
  const jaTem = [...ignorar, ...doTrakt]
  const doLetterboxd = datas(item?.reproducoesLetterboxd).filter((ms) => !mesmoDia(jaTem, ms))
  return ordenar([...app, ...doTrakt, ...doLetterboxd])
}

/* as vezes + a última do Trakt (ultimaAssistidaEm; pode ser a de um "terminado no meio"), menos a de um dia corrigido */
export function datasDoItem(item) {
  const sessoes = sessoesDoItem(item)
  const ultimaTrakt = Number(item?.ultimaAssistidaEm || 0)
  const extra = ultimaTrakt && !perto([...sessoes, ...datas(item?.substituidas)], ultimaTrakt) ? [ultimaTrakt] : []
  return ordenar([...sessoes, ...extra])
}

export function ultimaVez(item) {
  const todas = datasDoItem(item)
  // a mesma vez nas duas fontes (perto): vale a data maior, como sempre foi
  const ultimaTrakt = Number(item?.ultimaAssistidaEm || 0)
  if (ultimaTrakt && !perto(datas(item?.substituidas), ultimaTrakt)) todas.push(ultimaTrakt)
  return todas.length ? Math.max(...todas) : null
}

export const vezesQueViu = (item) => (item ? Math.max(1 + datas(item.revisoes).length, sessoesDoItem(item).length) : 0)

export function comRevisao(item, agora = Date.now()) {
  return { ...item, revisoes: ordenar([...datas(item?.revisoes), agora]), atualizadoEm: agora }
}

export function semRevisao(item, ms, agora = Date.now()) {
  const revisoes = datas(item?.revisoes)
  const i = revisoes.lastIndexOf(Number(ms))
  if (i < 0) return item
  revisoes.splice(i, 1)
  return { ...item, revisoes, atualizadoEm: agora }
}

/* o dia corrigido: sem revisões, é a primeira vez; com elas, a mais recente. O antigo fica em `substituidas` */
export function trocarUltimaVez(item, quando) {
  const antiga = ultimaVez(item)
  const substituidas = antiga ? ordenar([...new Set([...datas(item?.substituidas), antiga])]) : datas(item?.substituidas)
  const revisoes = datas(item?.revisoes)
  if (!revisoes.length) return { ...item, visto: 'hoje', quando: Number(quando), ...(substituidas.length ? { substituidas } : {}) }
  const ordenadas = ordenar(revisoes)
  ordenadas[ordenadas.length - 1] = Number(quando)
  return { ...item, revisoes: ordenar(ordenadas), ...(substituidas.length ? { substituidas } : {}) }
}
