/*
 * O status de um título para quem olha (a lista aberta e Perfil → Filmes / Séries): a bolinha do
 * chip e a moldura colorida em volta do pôster. Só regra; testes em tests/status-titulo.test.mjs.
 *
 *   para-assistir  ainda não viu nada
 *   assistindo     série com episódio marcado e ainda faltando episódio que já foi ao ar
 *   em-dia         série em exibição com tudo que já foi ao ar visto
 *   assistidos     filme visto, série marcada inteira, ou série encerrada com tudo visto
 *   pausadas       série pausada (fora do Continuar Assistindo)
 *
 * As cores ficam no CSS (--status-<id>, assets/base/_variaveis.scss). O total de episódios vem do
 * resumo da série no TMDB (em cache); sem ele ainda, a série com episódio marcado fica em
 * "assistindo", sem a barra de progresso.
 */
import { progressoSerie } from '@/utils/progressoSerie'

// a ordem dos chips: o que está em andamento primeiro
export const STATUS_TITULO = [
  { id: 'assistindo', rotulo: 'Assistindo' },
  { id: 'para-assistir', rotulo: 'Para assistir' },
  { id: 'em-dia', rotulo: 'Em dia' },
  { id: 'assistidos', rotulo: 'Assistidos' },
  { id: 'pausadas', rotulo: 'Em pausa' },
]
export const IDS_STATUS = STATUS_TITULO.map((s) => s.id)

const ENCERRADAS = new Set(['Ended', 'Canceled'])

/*
 * { item, visto (o item do histórico ou null), episodios (quantos marcados), pausada, resumo }
 *   → { id, fracao } — fracao (0–1) só quando há progresso de episódios para mostrar
 */
export function statusDoTitulo({ item, visto = null, episodios = 0, pausada = false, resumo = null } = {}) {
  const serie = item?.tipo === 'serie'
  const p = serie && episodios ? progressoSerie(resumo, episodios) : null
  const fracao = p ? p.fracao : null
  if (serie && pausada) return { id: 'pausadas', fracao }
  // série marcada inteira à mão (não só pelos episódios): vista
  if (visto && (!serie || visto.origem !== 'episodio')) return { id: 'assistidos', fracao: null }
  if (serie && episodios) {
    if (!p || p.fracao < 1) return { id: 'assistindo', fracao }
    return { id: ENCERRADAS.has(resumo?.status) ? 'assistidos' : 'em-dia', fracao: null }
  }
  if (visto) return { id: 'assistidos', fracao: null }
  return { id: 'para-assistir', fracao: null }
}

/* quantos de cada status: { 'para-assistir': 3, … } (zerados também) */
export function contarPorStatus(itens, statusDe) {
  const contagem = Object.fromEntries(IDS_STATUS.map((id) => [id, 0]))
  for (const i of itens || []) {
    const id = statusDe(i)?.id
    if (id in contagem) contagem[id]++
  }
  return contagem
}

/*
 * os chips: "Todos" + os status que têm alguém (o escolhido aparece mesmo zerado).
 * `rotulos` troca o nome de algum ({ assistidos: 'Concluídas' } nas Séries).
 */
export function opcoesDeStatus(contagem, total, escolhido = 'todos', rotulos = {}) {
  return [
    { id: 'todos', rotulo: 'Todos', total },
    ...STATUS_TITULO.filter((s) => contagem[s.id] || s.id === escolhido)
      .map((s) => ({ ...s, rotulo: rotulos[s.id] || s.rotulo, total: contagem[s.id] || 0, cor: s.id })),
  ]
}

export const filtrarPorStatus = (itens, status, statusDe) =>
  (!status || status === 'todos' ? itens : (itens || []).filter((i) => statusDe(i)?.id === status))
