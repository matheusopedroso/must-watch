/*
 * A melhor imagem de um personagem que aparece em várias obras (o card na página do dublador): a
 * escolhida à mão pelo admin (Trocar imagem → personagens/manual-… no Storage) ganha da que veio da
 * Dublagem Wiki, seja qual for o filme — antes valia a primeira achada, e a da wiki (às vezes um logo)
 * tapava a escolhida em outro filme. Empate: fica a primeira (a ordem das obras).
 * Sem imports: a cadeia do servidor (paginaServidor.js) carrega este arquivo. Testes em
 * tests/imagem-personagem.test.mjs.
 */
export function pesoDaImagem(url) {
  const u = String(url || '')
  if (!u) return 0
  if (/personagens%2Fmanual-/.test(u)) return 2
  return 1
}

/* a nova é melhor que a atual? (só troca quando é estritamente melhor) */
export const imagemMelhor = (nova, atual) => pesoDaImagem(nova) > pesoDaImagem(atual)
