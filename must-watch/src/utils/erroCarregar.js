/*
 * O erro de uma página que não carregou (components/ErroCarregar.vue), na parte que é só regra:
 * de que tipo é e o que dizer. Três casos, cada um com a saída certa:
 *   'nao-existe'  o endereço não leva a nada (TMDB 404, pessoa sem dados): tentar de novo não adianta
 *   'sem-rede'    o aparelho está sem internet: a página carrega sozinha quando a conexão volta
 *   'falha'       o resto (servidor fora, tempo esgotado): "Tentar de novo"
 * Os composables das páginas guardam 'nao-existe' ou 'falha' em `erro`; o "sem rede" é decidido
 * na hora pela tela (a conexão pode voltar com o aviso aberto). Testes em tests/erro-carregar.test.mjs.
 */

/* o tipo guardado pelo composable: o 404 vem do TMDB (services/tmdb/cliente.js → err.status) */
export const tipoDoErro = (e) => (e?.status === 404 ? 'nao-existe' : 'falha')

/* um erro com cara de 404, para quem descobre sozinho que não existe (ex.: pessoa sem dados) */
export const erroNaoExiste = (mensagem = 'Não encontrado') => Object.assign(new Error(mensagem), { status: 404 })

/* o que a tela mostra: o tipo guardado + se o aparelho está com internet agora */
export const estadoDoErro = (tipo, online = true) => {
  if (tipo === 'nao-existe') return 'nao-existe'
  return online ? 'falha' : 'sem-rede'
}

/* os textos; `oQue` com o artigo: "o episódio", "a temporada" */
export function textosDoErro(estado, oQue = 'a página') {
  if (estado === 'nao-existe') {
    return { emoji: '🔎', titulo: `Não encontramos ${oQue}`, texto: 'O link pode estar incompleto ou ter saído do ar.' }
  }
  if (estado === 'sem-rede') {
    return { emoji: '📡', titulo: 'Você está sem internet', texto: 'Assim que a conexão voltar, a página carrega sozinha.' }
  }
  return { emoji: '', titulo: `Não deu para carregar ${oQue}`, texto: 'Pode ter sido uma falha passageira. Tente de novo.' }
}
