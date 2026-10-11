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



/*
 * A matriz que o admin montou (indices/planos) manda nos minutos, se existir. O servidor lê o
 * MESMO documento que o app, mas não confia no app: quem diz o plano é a claim do token, e o
 * número vem daqui. Documento ausente, corrompido ou fora da faixa → vale a tabela acima.
 *
 * Cache de VALIDADE_MS no módulo: sincronização já é limitada, mas a instância quente não
 * precisa reler o documento a cada chamada.
 */
const VALIDADE_MS = 5 * 60_000
let cache = { em: 0, minutos: null }

const minutoValido = (v) => Number.isInteger(v) && v >= 1 && v <= 1440

async function minutosDaMatriz(db) {
  if (cache.minutos && Date.now() - cache.em < VALIDADE_MS) return cache.minutos
  const minutos = { ...MINUTOS_ENTRE_SINCRONIZACOES }
  try {
    const snap = await db.collection('indices').doc('planos').get()
    const limites = snap.exists ? snap.data()?.limites : null
    for (const plano of PLANOS_VALIDOS) {
      const v = limites?.[plano]?.traktMinutos
      if (minutoValido(v)) minutos[plano] = v
    }
  } catch {
    // sem o documento (ou sem permissão): a tabela do código já está em `minutos`
  }
  cache = { em: Date.now(), minutos }
  return minutos
}

/* a espera, já consultando a matriz. `db` é o Firestore do Admin SDK. */
async function esperaRestanteComMatriz(db, plano, ultima, agora = Date.now()) {
  const minutos = await minutosDaMatriz(db)
  const janela = (minutos[plano] ?? minutos[PLANO_PADRAO]) * 60_000
  const desde = agora - Number(ultima || 0)
  if (!ultima || desde >= janela) return { espera: 0, minutos: minutos[plano] ?? minutos[PLANO_PADRAO] }
  return {
    espera: Math.max(1, Math.ceil((janela - desde) / 60_000)),
    minutos: minutos[plano] ?? minutos[PLANO_PADRAO],
  }
}

module.exports = {
  MINUTOS_ENTRE_SINCRONIZACOES,
  PLANOS_VALIDOS,
  PLANO_PADRAO,
  esperaRestante,
  esperaRestanteComMatriz,
  minutosEntreSincronizacoes,
  minutosDaMatriz,
  planoDoPedido,
  limparCacheDaMatriz: () => { cache = { em: 0, minutos: null } },
}
