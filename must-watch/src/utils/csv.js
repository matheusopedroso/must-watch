/*
 * CSV (RFC 4180): vírgula, aspas duplas ("" dentro de aspas é uma aspa), quebra de linha dentro
 * de aspas, \r\n ou \n, e o BOM do começo. A primeira linha é o cabeçalho.
 *
 *   lerCsv('Name,Year\n"Up, Again",2009')   // [{ Name: 'Up, Again', Year: '2009' }]
 *
 * Testes em tests/zip-csv.test.mjs.
 */

/* as linhas como listas de campos */
export function linhasCsv(texto) {
  const s = String(texto || '').replace(/^\uFEFF/, '')
  const linhas = []
  let linha = []
  let campo = ''
  let aspas = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (aspas) {
      if (c === '"' && s[i + 1] === '"') { campo += '"'; i++ }
      else if (c === '"') aspas = false
      else campo += c
    } else if (c === '"') aspas = true
    else if (c === ',') { linha.push(campo); campo = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      linha.push(campo); linhas.push(linha); linha = []; campo = ''
    } else campo += c
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha) }
  return linhas.filter((l) => l.some((x) => x !== ''))
}

/* as linhas como objetos, pelos nomes do cabeçalho */
export function lerCsv(texto) {
  const [cabecalho, ...linhas] = linhasCsv(texto)
  if (!cabecalho) return []
  const nomes = cabecalho.map((n) => n.trim())
  return linhas.map((l) => Object.fromEntries(nomes.map((n, i) => [n, l[i] ?? ''])))
}

/*
 * Escrever: linhas (listas de valores) → texto CSV, com o BOM no começo (o Excel abre os acentos
 * certos) e \r\n entre as linhas. Campo com vírgula, aspas ou quebra de linha vai entre aspas.
 */
const campoCsv = (v) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const escreverCsv = (linhas = [], { bom = true } = {}) => `${bom ? '\uFEFF' : ''}${linhas.map((l) => l.map(campoCsv).join(',')).join('\r\n')}\r\n`
