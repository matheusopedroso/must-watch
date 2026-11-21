/*
 * O freio de custo na tela: o mesmo limite padrão do servidor (functions/freioDeCusto.js) e o texto
 * do último gasto que o orçamento do Google Cloud informou. Testes em tests/freio-de-custo.test.mjs.
 */
import { decimal } from '@/utils/numeros'

export const LIMITE_PADRAO = 30 // R$ (igual a functions/freioDeCusto.js)

export const LIMITE_DIA_PADRAO = 10 // R$ num só dia (igual a functions/freioDeCusto.js)
export const limiteDoDia = (freio) => (Number(freio?.limiteDia) > 0 ? Number(freio.limiteDia) : LIMITE_DIA_PADRAO)

export const limiteDoFreio = (freio) => (Number(freio?.limite) > 0 ? Number(freio.limite) : LIMITE_PADRAO)

/* "R$ 145,77" (a moeda da conta de faturamento; BRL vira R$) */
export function valorDoOrcamento(n, moeda = 'BRL') {
  const prefixo = moeda === 'BRL' ? 'R$' : moeda
  return `${prefixo} ${decimal(Number(n) || 0, 2)}`
}

/* a fração do limite já gasta no mês (0 a 1+), ou null sem aviso do orçamento ainda */
export const fracaoDoLimite = (freio) => (freio?.ultimo ? (Number(freio.ultimo.custo) || 0) / limiteDoFreio(freio) : null)
