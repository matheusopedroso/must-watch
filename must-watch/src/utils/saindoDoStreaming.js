/*
 * "Saindo do streaming" (faixa da Início, components/SaindoDoStreaming.vue): os títulos do Quero
 * ver e das listas que saem de um catálogo de assinatura ou grátis nos próximos 30 dias. Os dos
 * últimos 3 dias também viram aviso (sininho e Ajustes → Avisos, stores/avisos.js), e o que ENTROU
 * num catálogo nos últimos 7 dias vira o aviso "Chegou no streaming".
 * O índice vem do servidor (indices/saindoDoStreaming, functions/saindoDoStreaming.js):
 *   itens:    { 'filme:123': [{ s: 'Netflix', d: '2026-11-02' }] }   d = o ÚLTIMO dia no catálogo
 *   chegadas: { 'filme:123': [{ s: 'Netflix', d: '2026-10-25' }] }   d = o dia em que entrou
 * O cruzamento é aqui, no aparelho: nada sobre as listas de ninguém sai dele.
 * Com "Meus streamings" marcados (Ajustes → Conteúdo), só contam os serviços da pessoa
 * (soNosMeusStreamings); sem nenhum marcado, todos.
 * Só regra; testes em tests/saindo-do-streaming.test.mjs.
 */
import { diasDesde } from '@/utils/inicio'
import { chaveDaMidia } from '@/utils/vozes'

export const MAX_SAINDO = 20

/*
 * O serviço da Streaming Availability (o `i` do índice) → os provedores do TMDB que são ele no
 * Brasil (os ids de "Meus streamings"): o app, o plano com anúncios e o canal dentro de outro app.
 * Conferido em /watch/providers (BR) em 27/10/2026.
 */
export const PROVEDORES_TMDB = {
  netflix: [8, 1796],
  prime: [119, 2100],
  disney: [337],
  hbo: [1899, 1825],
  apple: [350, 2243],
  paramount: [531, 582, 1853, 2303],
  mubi: [11, 201],
  curiosity: [190],
  plutotv: [300],
  crunchyroll: [283, 1968],
  globoplay: [307],
}

/*
 * Só as saídas/chegadas dos streamings da pessoa (`meus`: ids do TMDB). Sem nenhum marcado, tudo.
 * Serviço que o app não sabe relacionar (ou índice antigo, sem `i`) fica: na dúvida, avisa.
 */
export function soNosMeusStreamings(mapa, meus = []) {
  if (!mapa || typeof mapa !== 'object') return mapa || null
  const ids = new Set((meus || []).map(Number))
  if (!ids.size) return mapa
  const daPessoa = (x) => !x?.i || !PROVEDORES_TMDB[x.i] || PROVEDORES_TMDB[x.i].some((id) => ids.has(id))
  const saida = {}
  for (const [chave, lista] of Object.entries(mapa)) {
    const ficam = (Array.isArray(lista) ? lista : []).filter(daPessoa)
    if (ficam.length) saida[chave] = ficam
  }
  return saida
}

/* os títulos guardados, sem repetir (o primeiro que aparece vale: o Quero ver vem antes das listas) */
export function guardadosSemRepetir(...grupos) {
  const porChave = new Map()
  for (const item of grupos.flat()) {
    const chave = chaveDaMidia(item)
    if (chave && !porChave.has(chave)) porChave.set(chave, item)
  }
  return [...porChave.values()]
}

/*
 * → [{ ...item, saidas: [{ s, d }], ultimoDia, dias }], do que sai primeiro para o que sai depois.
 * Saída que já passou (o índice é da segunda) não conta; título sem nenhuma saída à frente some.
 */
export function saidasDosGuardados(itens, guardados = [], agora = Date.now()) {
  if (!itens || typeof itens !== 'object') return []
  const saida = []
  for (const item of guardados) {
    const saidas = (itens[chaveDaMidia(item)] || []).filter((x) => x?.s && (diasDesde(x.d, agora) ?? -1) >= 0)
    if (!saidas.length) continue
    const ultimoDia = saidas.map((x) => x.d).sort()[0]
    saida.push({ ...item, saidas, ultimoDia, dias: diasDesde(ultimoDia, agora) })
  }
  return saida.sort((a, b) => a.dias - b.dias || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-BR'))
}

const diaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/* o selo do cartão: "Último dia", "Até amanhã", "Até sexta"… e, mais longe, "Até 14/11" */
export function seloDaSaida(dias, ultimoDia) {
  if (dias === 0) return 'Último dia'
  if (dias === 1) return 'Até amanhã'
  if (dias > 1 && dias < 7 && ultimoDia) {
    const semana = new Date(`${ultimoDia}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0]
    return `Até ${semana}`
  }
  return ultimoDia ? `Até ${diaMes(ultimoDia)}` : ''
}

/* a linha embaixo do título: de onde sai ("Netflix", "Netflix · Prime Video") — sem artigo: "da" ou "do" depende do serviço */
export const infoDaSaida = (saidas = []) => [...new Set(saidas.map((x) => x.s))].join(' · ')

/*
 * Aviso (sininho e Ajustes → Avisos) dos que estão nos ÚLTIMOS dias: do último dia até `janela`
 * dias antes (a faixa da Início mostra os 30). A chave leva o dia: se a data mudar, é aviso novo.
 *   saindo: saidasDosGuardados(…) → [{ chave, tipo, id, titulo, poster, fundo, saidas, ultimoDia, dias }]
 */
export const JANELA_AVISO_SAINDO = 3
export const avisosDeSaida = (saindo = [], janela = JANELA_AVISO_SAINDO) => saindo
  .filter((m) => m.dias >= 0 && m.dias <= janela)
  .map((m) => {
    const [tipo, id] = String(m.chave || chaveDaMidia(m)).split(':')
    return {
      chave: `saindo:${tipo}:${id}:${m.ultimoDia}`,
      tipo: 'saindo',
      chaveTitulo: `${tipo}:${id}`,
      id: Number(id) || null,
      midiaTipo: tipo,
      titulo: m.titulo || '',
      rotulo: `Sai do catálogo: ${infoDaSaida(m.saidas.filter((x) => x.d === m.ultimoDia))}`,
      data: m.ultimoDia,
      dias: m.dias,
      imagem: m.fundo || m.poster || null,
    }
  })

/*
 * "Chegou no streaming": os guardados que entraram num catálogo nos últimos `janela` dias
 * → avisos, um por título (os serviços do dia mais recente juntos). Chave com o dia: se o título
 * sair e voltar, é aviso novo.
 */
export const JANELA_AVISO_CHEGADA = 7
export function avisosDeChegada(chegadas, guardados = [], agora = Date.now(), janela = JANELA_AVISO_CHEGADA) {
  if (!chegadas || typeof chegadas !== 'object') return []
  const saida = []
  for (const item of guardados) {
    const chave = chaveDaMidia(item)
    const recentes = (chegadas[chave] || []).filter((x) => {
      const dias = diasDesde(x?.d, agora)
      return x?.s && dias !== null && dias <= 0 && dias >= -janela
    })
    if (!recentes.length) continue
    const dia = recentes.map((x) => x.d).sort().at(-1)
    const [tipo, id] = chave.split(':')
    saida.push({
      chave: `chegou:${chave}:${dia}`,
      tipo: 'chegou',
      chaveTitulo: chave,
      id: Number(id) || null,
      midiaTipo: tipo,
      titulo: item.titulo || '',
      rotulo: `Chegou ao catálogo: ${infoDaSaida(recentes.filter((x) => x.d === dia))}`,
      data: dia,
      dias: diasDesde(dia, agora),
      imagem: item.fundo || item.poster || null,
    })
  }
  return saida
}

/*
 * Para o aviso no celular do último dia (avisosPush/{uid}.saindo, functions/notificacoes.js): os
 * que saem nos próximos 30 dias, enxutos. Muda pouco (o índice é semanal), então o aparelho só
 * regrava quando a lista muda (services/saindoPush.js).
 *   saindo: saidasDosGuardados(…) → [{ c, t, d, s, p }]
 */
export const MAX_SAINDO_PUSH = 30
export const listaParaPush = (saindo = []) => saindo.slice(0, MAX_SAINDO_PUSH).map((m) => ({
  c: m.chave || chaveDaMidia(m),
  t: String(m.titulo || '').slice(0, 80),
  d: m.ultimoDia,
  s: infoDaSaida(m.saidas.filter((x) => x.d === m.ultimoDia)).slice(0, 80),
  p: m.poster || null,
}))

/*
 * O selo no cartão de uma lista sua (ListaDetalheView → GradeMidias → CartaoMidia): só quando a
 * saída está perto (até JANELA_SELO_LISTA dias) — ali é alerta, não agenda.
 *   saidas: o índice já filtrado (soNosMeusStreamings) → { texto: 'Até sexta', info: 'Netflix' } ou null
 */
export const JANELA_SELO_LISTA = 7
export function seloNaLista(saidas, chave, agora = Date.now()) {
  const proximas = (saidas?.[chave] || [])
    .map((x) => ({ ...x, dias: diasDesde(x?.d, agora) }))
    .filter((x) => x.s && x.dias !== null && x.dias >= 0)
  if (!proximas.length) return null
  const dias = Math.min(...proximas.map((x) => x.dias))
  if (dias > JANELA_SELO_LISTA) return null
  const doDia = proximas.filter((x) => x.dias === dias)
  return { texto: seloDaSaida(dias, doDia[0].d), info: infoDaSaida(doDia) }
}
