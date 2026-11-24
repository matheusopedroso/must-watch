/*
 * A melhor imagem de um personagem que aparece em várias obras (o card na página do dublador e o
 * rosto da página do personagem), seja qual for o filme:
 *   2  a escolhida à mão pelo admin (Trocar imagem → personagens/manual-… no Storage)
 *   1  a da Dublagem Wiki, de obra já lançada
 *   ½  a da wiki de obra que ainda não lançou (costuma ser logo ou arte provisória: o Knuckles do Sonic 4)
 *   0  nenhuma (o card cai no rosto do ator ou no pôster)
 * Empate: fica a primeira (a ordem das obras). Antes valia a primeira achada, e a da wiki tapava a
 * escolhida em outro filme.
 * Sem imports: a cadeia do servidor (paginaServidor.js) carrega este arquivo. Testes em
 * tests/imagem-personagem.test.mjs.
 */

/* a obra já lançou? (pelo ano; sem ano, conta como lançada) */
export function obraLancada(ano, agora = new Date()) {
  const n = Number(String(ano ?? '').slice(0, 4))
  return !n || n <= agora.getFullYear()
}

export function pesoDaImagem(url, { lancada = true } = {}) {
  const u = String(url || '')
  if (!u) return 0
  if (/personagens%2Fmanual-/.test(u)) return 2
  return lancada ? 1 : 0.5
}
