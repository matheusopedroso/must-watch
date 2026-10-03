/*
 * Descrições geradas a partir dos dados cadastrados no app (sem IA e sem texto
 * de terceiros): atores dublados, títulos, estúdios e dubladores. Sem números
 * e sem citar o app, porque a base não cobre todos os títulos.
 * As frases variam pelo nome (sempre a mesma variação para a mesma pessoa).
 */

// escolha estável entre variações (o mesmo nome sempre gera o mesmo texto)
function escolher(nome, opcoes) {
  let h = 0
  for (const c of String(nome || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return opcoes[h % opcoes.length]
}

// "A, B e C"
function juntar(itens) {
  const lista = itens.filter(Boolean)
  if (lista.length <= 1) return lista[0] || ''
  return `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`
}



// mais frequentes primeiro (desempate: mais recente)
function maisFrequentes(itens, chaveDe, max) {
  const conta = new Map()
  for (const item of itens) {
    const chave = chaveDe(item)
    if (!chave) continue
    const atual = conta.get(chave) || { chave, total: 0, item }
    atual.total++
    if (Number(item.ano || 0) > Number(atual.item.ano || 0)) atual.item = item
    conta.set(chave, atual)
  }
  return [...conta.values()]
    .sort((a, b) => b.total - a.total || Number(b.item.ano || 0) - Number(a.item.ano || 0))
    .slice(0, max)
}

/*
 * Dublador. obras: entradas do índice dubladores/{id}
 *   { chave, tipo, titulo, ano, atorNome, personagem, estudio }
 * Sem contagens nem período: a base não cobre todos os títulos, então números
 * passariam a ideia errada de "carreira completa".
 */
export function descricaoDublador(nome, obras = []) {
  if (!nome || !obras.length) return ''
  const frases = []

  // papéis: um título por ator, priorizando quem a pessoa dublou mais vezes
  const papeis = maisFrequentes(obras, (o) => o.atorNome, 3)
    .map(({ item }) => `${item.atorNome}${item.personagem ? ` (${item.personagem})` : ''} em ${item.titulo}`)
  if (papeis.length) {
    frases.push(escolher(nome, [
      `${nome} é uma das vozes da dublagem brasileira. Entre seus trabalhos, deu voz a ${juntar(papeis)}.`,
      `Na dublagem brasileira, ${nome} deu voz a ${juntar(papeis)}, entre outros trabalhos.`,
    ]))
  } else {
    // sem ator ligado: só os títulos
    const titulos = [...new Set(obras.map((o) => o.titulo))].slice(0, 3)
    frases.push(`${nome} é uma das vozes da dublagem brasileira, com trabalhos em ${juntar(titulos)}.`)
  }

  const repetido = maisFrequentes(obras, (o) => o.atorNome, 1)[0]
  if (repetido?.total > 1) frases.push(`É a voz brasileira recorrente de ${repetido.chave}.`)

  const estudios = maisFrequentes(obras, (o) => o.estudio, 3).map((e) => e.chave)
  if (estudios.length) {
    frases.push(estudios.length === 1
      ? `Trabalhou no estúdio ${estudios[0]}.`
      : `Trabalhou em estúdios como ${juntar(estudios)}.`)
  }
  return frases.join(' ')
}

/*
 * Estúdio. obras: títulos do estúdio { chave, tipo, titulo, ano }
 * dubladores: [{ nome, obras: [chave] }] (mais frequentes primeiro)
 */
export function descricaoEstudio(nome, obras = [], dubladores = []) {
  if (!nome || !obras.length) return ''
  const recentes = [...obras].sort((a, b) => Number(b.ano || 0) - Number(a.ano || 0)).slice(0, 3).map((o) => o.titulo)
  const frases = [escolher(nome, [
    `${nome} é um estúdio de dublagem. Entre os títulos dublados por lá estão ${juntar(recentes)}.`,
    `O estúdio de dublagem ${nome} tem no currículo títulos como ${juntar(recentes)}.`,
  ])]

  const vozes = dubladores.slice(0, 4).map((d) => d.nome)
  if (vozes.length) {
    frases.push(escolher(nome + 'v', [
      `Entre as vozes que trabalharam no estúdio estão ${juntar(vozes)}.`,
      `${juntar(vozes)} estão entre os dubladores que passaram pelo estúdio.`,
    ]))
  }
  return frases.join(' ')
}
