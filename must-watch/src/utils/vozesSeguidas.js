/*
 * As vozes que a pessoa segue (VozesSeguidasView e o atalho em Perfil → Avisos), na parte que é
 * só REGRA: ordem, o resumo do teto do plano e o "desde quando". Os dados vêm do
 * stores/acompanhamento.js ({ id, nome, foto, em }). Testes em tests/vozes-seguidas.test.mjs.
 */
import { nomeDoPlano, textoDoLimite } from '@/utils/planos'

export const ORDENS_VOZES = [
  { id: 'nome', rotulo: 'Nome A → Z', icone: 'az' },
  { id: 'recentes', rotulo: 'Seguidas por último', icone: 'relogio' },
]

/* 'nome' (A–Z) ou 'recentes' (seguida por último primeiro; sem data, no fim) — sem mexer na lista */
export function ordenarSeguidas(lista = [], ordem = 'nome') {
  const porNome = (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
  return [...lista].sort(ordem === 'recentes' ? (a, b) => (b.em || 0) - (a.em || 0) || porNome(a, b) : porNome)
}

/* "3 · sem limite no plano Cinéfilo" / "3 de 5 no plano Grátis" */
export function resumoDoTeto(total, teto, plano) {
  return teto === null || teto === undefined
    ? `${total} · sem limite no plano ${nomeDoPlano(plano)}`
    : `${total} de ${textoDoLimite('dubladores', teto)} no plano ${nomeDoPlano(plano)}`
}

/* "Desde 12 de out. de 2026" (sem data, nada) — curto, para caber embaixo do nome no celular */
export function desdeQuando(em) {
  if (!em) return ''
  const data = new Date(em)
  if (Number.isNaN(data.getTime())) return ''
  return `Desde ${data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })}`
}

/* os rostos do atalho: as seguidas por último primeiro, até `max` */
export const rostosDoAtalho = (lista = [], max = 5) => ordenarSeguidas(lista, 'recentes').slice(0, max)
