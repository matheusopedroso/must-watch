/*
 * A edição de uma premiação para a tela Indicados (views/PremiosView.vue): o JSON pronto da
 * função do servidor (functions/premios.js), em /api/premios/<premio>/<ano>. O CDN guarda a
 * resposta (dias) e o navegador também (horas); aqui, um pedido por edição na sessão.
 * Edição que ainda não aconteceu (ou sem indicados na fonte) → null.
 */
/*
 * A versão do formato: o CDN guarda cada endereço por até 30 dias, então quando o JSON ganha
 * campo novo (v2: a foto da pessoa, `f`), o número muda e o CDN busca de novo. A função ignora.
 */
const VERSAO = 2
const pedidos = new Map()

export function carregarEdicao(premio, ano) {
  const chave = `${premio}/${ano}`
  if (!pedidos.has(chave)) {
    const pedido = fetch(`/api/premios/${encodeURIComponent(premio)}/${Number(ano)}?v=${VERSAO}`, { headers: { accept: 'application/json' } })
      .then(async (r) => {
        if (r.status === 404) return null
        if (!r.ok) throw new Error(`premios ${r.status}`)
        return r.json()
      })
      .catch((erro) => {
        pedidos.delete(chave) // sem rede ou erro do servidor: tenta de novo na próxima vez
        throw erro
      })
    pedidos.set(chave, pedido)
  }
  return pedidos.get(chave)
}
