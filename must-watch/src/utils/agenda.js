/*
 * A agenda da semana: um gênero por dia, que decide o que a Sessão do dia sorteia
 * (stores/sessao.js → generoDoDia). Era o único ajuste que o app guardava e nunca deixou
 * ninguém mexer — as funções existiam no store desde sempre, sem tela que as chamasse.
 *
 * O índice segue Date.getDay(): 0 = domingo. A ordem da lista é a ordem da semana.
 *
 * Testes em tests/agenda.test.mjs.
 */
import { pode } from './planos.js'

export const DIAS = [
  { sigla: 'dom', nome: 'domingo' },
  { sigla: 'seg', nome: 'segunda-feira' },
  { sigla: 'ter', nome: 'terça-feira' },
  { sigla: 'qua', nome: 'quarta-feira' },
  { sigla: 'qui', nome: 'quinta-feira' },
  { sigla: 'sex', nome: 'sexta-feira' },
  { sigla: 'sáb', nome: 'sábado' },
]

/* ids de gênero do TMDB (os mesmos do CATALOGO_GENEROS em stores/config.js) */
export const AGENDA_PADRAO = [
  { dia: 'dom', genero: 18, nome: 'Drama' },
  { dia: 'seg', genero: 878, nome: 'Ficção científica' },
  { dia: 'ter', genero: 53, nome: 'Suspense' },
  { dia: 'qua', genero: 35, nome: 'Comédia' },
  { dia: 'qui', genero: 27, nome: 'Terror' },
  { dia: 'sex', genero: 28, nome: 'Ação' },
  { dia: 'sáb', genero: 12, nome: 'Aventura' },
]

/*
 * A agenda que o app APLICA, já respeitando o plano: sem direito a mexer, vale a padrão.
 * O que a pessoa montou continua guardado e volta sozinho se ela assinar (utils/planos.js).
 */
export function agendaAplicada(agenda, plano = null) {
  if (plano && !pode(plano, 'agenda')) return AGENDA_PADRAO.map((d) => ({ ...d }))
  return Array.isArray(agenda) && agenda.length === 7 ? agenda : AGENDA_PADRAO.map((d) => ({ ...d }))
}

export const nomeDoDia = (sigla) => DIAS.find((d) => d.sigla === sigla)?.nome || sigla

/* quais dias estão diferentes do padrão — vira o selo do cartão de ajuste */
export function quantosTrocados(agenda) {
  if (!Array.isArray(agenda)) return 0
  return AGENDA_PADRAO.filter((p, i) => agenda[i]?.genero !== p.genero).length
}

export const ehPadrao = (agenda) => quantosTrocados(agenda) === 0

/*
 * O mesmo gênero em dois dias é permitido de propósito: quem só quer terror pode querer
 * terror a semana inteira. Isto aqui só diz quando isso acontece, para a tela avisar.
 */
export function diasRepetidos(agenda) {
  if (!Array.isArray(agenda)) return []
  const contagem = new Map()
  for (const d of agenda) {
    if (!d?.genero) continue
    contagem.set(d.genero, (contagem.get(d.genero) || 0) + 1)
  }
  return [...contagem.entries()].filter(([, n]) => n > 1).map(([genero]) => genero)
}
