/*
 * Os limites de plano que o SERVIDOR cobra.
 *
 * O cliente tem a tabela inteira em src/utils/planos.js — mas cliente não é lugar de confiar
 * para o que custa dinheiro. Aqui ficam só os números que a function verifica sozinha, lendo
 * a claim `plano` do token (claim escrita só pelo Admin SDK; ninguém se promove).
 *
 * Se mudar os minutos aqui, mude também em src/utils/planos.js (LIMITES.*.traktMinutos) —
 * o cliente usa os mesmos números para dizer "volte em X minutos" antes de chamar à toa.
 * São dois arquivos de propósito: functions/ é CommonJS e src/ é ESM, e um módulo
 * compartilhado entre os dois exigiria um passo de build só para três números.
 */
const MINUTOS_ENTRE_SINCRONIZACOES = {
  gratis: 60,
  pro: 15,
  cinefilo: 5,
}

const PLANO_PADRAO = 'gratis'
const PLANOS_VALIDOS = Object.keys(MINUTOS_ENTRE_SINCRONIZACOES)

/* o plano do token; admin vale como o melhor plano (para conferir sem assinar) */
function planoDoPedido(request) {
  const token = request?.auth?.token || {}
  if (token.admin === true) return 'cinefilo'
  const plano = typeof token.plano === 'string' ? token.plano : ''
  return plano in MINUTOS_ENTRE_SINCRONIZACOES ? plano : PLANO_PADRAO
}

const minutosEntreSincronizacoes = (plano) =>
  MINUTOS_ENTRE_SINCRONIZACOES[plano] ?? MINUTOS_ENTRE_SINCRONIZACOES[PLANO_PADRAO]

/*
 * Quanto falta para a próxima sincronização, em MINUTOS arredondados para cima (0 = pode já).
 * `ultima` é o ultimaSincronizacao gravado na integração.
 */
function esperaRestante(plano, ultima, agora = Date.now()) {
  const janela = minutosEntreSincronizacoes(plano) * 60_000
  const desde = agora - Number(ultima || 0)
  if (!ultima || desde >= janela) return 0
  return Math.max(1, Math.ceil((janela - desde) / 60_000))
}

module.exports = { MINUTOS_ENTRE_SINCRONIZACOES, PLANOS_VALIDOS, PLANO_PADRAO, esperaRestante, minutosEntreSincronizacoes, planoDoPedido }
