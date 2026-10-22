/*
 * Rotas das páginas de pessoa e de estúdio, só quando há id. Sem id, o vue-router quebra ao
 * desenhar o link ("Missing required param id", no Sentry) e a tela toda cai; com estas
 * funções o link vira texto (v-if) e o clique não faz nada. Testes em tests/rotas-pessoa.test.mjs.
 */
const idDaRota = (id) => {
  const texto = id == null ? '' : String(id).trim()
  return texto && texto !== 'null' && texto !== 'undefined' && texto !== 'NaN' && texto !== '0' ? texto : ''
}

/* papel: 'ator' (dublador e ator usam a mesma página) ou 'diretor' */
export function rotaPessoa(id, query = null, papel = 'ator') {
  const valor = idDaRota(id)
  if (!valor) return null
  return { name: papel === 'diretor' ? 'diretor' : 'ator', params: { id: valor }, ...(query ? { query } : {}) }
}

export function rotaEstudio(id) {
  const valor = idDaRota(id)
  return valor ? { name: 'estudio', params: { id: valor } } : null
}

/* router.push só quando a rota existe (para os cliques) */
export function irPara(router, rota, trocar = false) {
  if (!rota) return false
  router[trocar ? 'replace' : 'push'](rota)
  return true
}
