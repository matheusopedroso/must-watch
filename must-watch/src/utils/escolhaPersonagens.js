/*
 * Escolher personagens de uma voz (Cartões → Uma voz e o gerador de mensagem dos Contatos): a lista
 * vem por ano, e cortar nos N primeiros deixava de fora os mais conhecidos. Aqui: os já escolhidos
 * sempre à vista, na frente; depois os que batem com a busca pela OBRA ou pelo personagem
 * ("one piece", "zoro"); sem busca, os primeiros da lista. Testes em tests/escolha-personagens.test.mjs.
 *   lista: [{ titulo, personagem, … }]   idDe(item) → o id usado em `escolhidos`
 */
const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function personagensVisiveis(lista = [], { busca = '', escolhidos = [], idDe = (o) => o.chave, max = 12 } = {}) {
  const marcados = new Set(escolhidos)
  const termo = normal(busca).trim()
  const primeiro = lista.filter((o) => marcados.has(idDe(o)))
  const resto = lista
    .filter((o) => !marcados.has(idDe(o)))
    .filter((o) => !termo || normal(`${o.titulo} ${o.personagem}`).includes(termo))
  return [...primeiro, ...resto.slice(0, Math.max(0, max - (termo ? 0 : primeiro.length)))]
}

/* quantos a busca achou (para o "12 de 87") */
export const totalDaBusca = (lista = [], busca = '') => {
  const termo = normal(busca).trim()
  return termo ? lista.filter((o) => normal(`${o.titulo} ${o.personagem}`).includes(termo)).length : lista.length
}
