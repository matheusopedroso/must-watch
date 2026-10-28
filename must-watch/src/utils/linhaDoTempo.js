/*
 * A linha do tempo da dublagem de uma pessoa (components/pessoa/ModalLinhaDoTempo.vue, aberto pela
 * linha "Na dublagem" da ficha): quantos títulos por ano, pelo ANO DE LANÇAMENTO do título (o app
 * não sabe o ano da dublagem). Sai das dublagens que a página já carregou: nada é lido.
 * Testes em tests/linha-do-tempo.test.mjs.
 */

/* 1999 de "1999", "1999-05-02" ou 1999 (o mesmo de utils/detalhesPessoa.js, que importa daqui) */
const anoDe = (valor) => {
  const ano = Number(String(valor ?? '').slice(0, 4))
  return ano >= 1880 && ano <= 2100 ? ano : null
}

// menos que isso não vale um gráfico (a linha da ficha nem vira botão)
export const MIN_TITULOS_LINHA = 5

/* [{ chave, ano }] → [{ ano, total }] de ponta a ponta, com os anos vazios no meio (títulos sem repetir) */
export function titulosPorAno(dublagens = []) {
  const porAno = new Map()
  const vistos = new Set()
  for (const d of dublagens) {
    const ano = anoDe(d?.ano)
    if (!ano || !d.chave || vistos.has(d.chave)) continue
    vistos.add(d.chave)
    porAno.set(ano, (porAno.get(ano) || 0) + 1)
  }
  if (!porAno.size) return []
  const anos = [...porAno.keys()]
  const inicio = Math.min(...anos)
  const fim = Math.max(...anos)
  return Array.from({ length: fim - inicio + 1 }, (_, i) => ({ ano: inicio + i, total: porAno.get(inicio + i) || 0 }))
}

/* o resumo em cima do gráfico: o ano com mais títulos e a década mais forte */
export function resumoDaLinha(anos = []) {
  const comTitulo = anos.filter((a) => a.total)
  if (!comTitulo.length) return null
  const pico = comTitulo.reduce((m, a) => (a.total > m.total ? a : m))
  const decadas = new Map()
  for (const a of comTitulo) {
    const d = Math.floor(a.ano / 10) * 10
    decadas.set(d, (decadas.get(d) || 0) + a.total)
  }
  const [decada, totalDecada] = [...decadas].reduce((m, d) => (d[1] > m[1] ? d : m))
  return {
    inicio: comTitulo[0].ano,
    fim: comTitulo.at(-1).ano,
    total: comTitulo.reduce((n, a) => n + a.total, 0),
    pico,
    decada: { decada, total: totalDecada, texto: `Anos ${decada}` }, // "Anos 10" seria 1910 ou 2010
  }
}

/* as marcas do eixo: o primeiro e o último ano e as viradas de década entre eles */
export function marcasDoEixo(anos = []) {
  if (!anos.length) return []
  const marcas = anos.filter((a, i) => i === 0 || i === anos.length - 1 || a.ano % 10 === 0).map((a) => a.ano)
  // as pontas muito perto de uma década encavalam o texto: a década sai
  return marcas.filter((ano, i) => i === 0 || i === marcas.length - 1
    || (ano - marcas[0] >= 4 && marcas.at(-1) - ano >= 4))
}
