/*
 * Descobrir → Cinema: as semanas de estreia no Brasil (os filmes estreiam às quintas) e os três
 * blocos da aba. Só regra: as datas saem daqui, a consulta é services/tmdb/descoberta.js
 * (estreiasNosCinemas). Testes em tests/cinema.test.mjs.
 *
 *   Estreias da semana  quinta → quarta desta semana
 *   Em cartaz           as SEMANAS_EM_CARTAZ anteriores (estrearam há pouco: quase sempre em cartaz)
 *   Em breve            uma faixa por quinta das próximas SEMANAS_EM_BREVE semanas
 */
import { dataLocal } from '@/utils/descobrir'

export const SEMANAS_EM_CARTAZ = 4
export const SEMANAS_EM_BREVE = 4
const QUINTA = 4

/* meio-dia (longe da troca de dia em qualquer fuso), n dias depois */
function somarDias(d, n) {
  const x = new Date(d)
  x.setHours(12, 0, 0, 0)
  x.setDate(x.getDate() + n)
  return x
}

/* a quinta que abre a semana de cinema de `hoje` (a própria quinta, ou a anterior) */
export const inicioDaSemana = (hoje = new Date()) => somarDias(hoje, -((hoje.getDay() - QUINTA + 7) % 7))

/* "29 de out" */
export const diaCurto = (d) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')

/* → [{ id, rotulo, periodos: [{ chave, nome, inicio, fim, selo }] }]  (datas AAAA-MM-DD) */
export function blocosDoCinema(hoje = new Date(), { emCartaz = SEMANAS_EM_CARTAZ, emBreve = SEMANAS_EM_BREVE } = {}) {
  const quinta = inicioDaSemana(hoje)
  const periodo = (inicio, fim, nome, selo) => ({ chave: `${dataLocal(inicio)}_${dataLocal(fim)}`, nome, inicio: dataLocal(inicio), fim: dataLocal(fim), selo })
  return [
    { id: 'semana', rotulo: 'Estreias da semana', periodos: [periodo(quinta, somarDias(quinta, 6), `Desde quinta, ${diaCurto(quinta)}`, 'Estreia')] },
    { id: 'cartaz', rotulo: 'Em cartaz', periodos: [periodo(somarDias(quinta, -7 * emCartaz), somarDias(quinta, -1), `Estrearam nas últimas ${emCartaz} semanas`, 'Em cartaz')] },
    {
      id: 'breve',
      rotulo: 'Em breve',
      periodos: Array.from({ length: emBreve }, (_, i) => {
        const inicio = somarDias(quinta, 7 * (i + 1))
        return periodo(inicio, somarDias(inicio, 6), `${i === 0 ? 'Próxima quinta' : 'Quinta'}, ${diaCurto(inicio)}`, diaCurto(inicio))
      }),
    },
  ]
}
