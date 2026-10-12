/*
 * Leitor de ZIP mínimo, sem biblioteca: lê o diretório central e descompacta com o
 * DecompressionStream do próprio navegador (Chrome 80+, Safari 16.4+, Firefox 113+; Node 18+).
 * Basta para arquivos exportados por sites (ex.: Letterboxd): sem ZIP64, sem senha.
 *
 *   const textos = await lerZip(await arquivo.arrayBuffer(), (nome) => nome.endsWith('.csv'))
 *   textos.get('watched.csv')   // string (UTF-8)
 *
 * Testes em tests/zip-csv.test.mjs.
 */

const ASSINATURA_FIM = 0x06054b50     // fim do diretório central
const ASSINATURA_CENTRAL = 0x02014b50 // entrada do diretório central
const ASSINATURA_LOCAL = 0x04034b50   // cabeçalho local de cada arquivo
const GUARDADO = 0                    // sem compressão
const DEFLATE = 8

export const zipSuportado = () => typeof DecompressionStream === 'function'

/* o "fim do diretório central" fica nos últimos 22 bytes + até 64 KB de comentário */
function acharFim(dv) {
  const minimo = Math.max(0, dv.byteLength - 22 - 0xffff)
  for (let i = dv.byteLength - 22; i >= minimo; i--) {
    if (dv.getUint32(i, true) === ASSINATURA_FIM) return i
  }
  return -1
}

async function descompactar(bytes) {
  const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(fluxo).arrayBuffer())
}

/* as entradas do ZIP: { nome, metodo, tamanho, inicio } (inicio: onde começam os dados) */
export function entradasDoZip(buffer) {
  const dv = new DataView(buffer)
  const fim = acharFim(dv)
  if (fim < 0) throw new Error('Não é um arquivo ZIP')
  const total = dv.getUint16(fim + 10, true)
  let pos = dv.getUint32(fim + 16, true)
  const decodificar = new TextDecoder()
  const entradas = []
  for (let n = 0; n < total; n++) {
    if (dv.getUint32(pos, true) !== ASSINATURA_CENTRAL) throw new Error('ZIP corrompido')
    const metodo = dv.getUint16(pos + 10, true)
    const tamanho = dv.getUint32(pos + 20, true)
    const tamNome = dv.getUint16(pos + 28, true)
    const tamExtra = dv.getUint16(pos + 30, true)
    const tamComentario = dv.getUint16(pos + 32, true)
    const local = dv.getUint32(pos + 42, true)
    const nome = decodificar.decode(new Uint8Array(buffer, pos + 46, tamNome))
    if (dv.getUint32(local, true) !== ASSINATURA_LOCAL) throw new Error('ZIP corrompido')
    // o cabeçalho local tem nome e "extra" próprios (o extra pode ser diferente do central)
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true)
    if (!nome.endsWith('/')) entradas.push({ nome, metodo, tamanho, inicio })
    pos += 46 + tamNome + tamExtra + tamComentario
  }
  return entradas
}

/* os arquivos escolhidos por `querer(nome)`, como texto UTF-8 */
export async function lerZip(buffer, querer = () => true) {
  const textos = new Map()
  const decodificar = new TextDecoder()
  for (const e of entradasDoZip(buffer).filter((x) => querer(x.nome))) {
    const bruto = new Uint8Array(buffer, e.inicio, e.tamanho)
    if (e.metodo === GUARDADO) textos.set(e.nome, decodificar.decode(bruto))
    else if (e.metodo === DEFLATE) textos.set(e.nome, decodificar.decode(await descompactar(bruto)))
    // outros métodos (raros) ficam de fora
  }
  return textos
}
