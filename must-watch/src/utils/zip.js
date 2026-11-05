/*
 * ZIP mínimo, sem biblioteca. Ler (lerZip): lê o diretório central e descompacta com o
 * DecompressionStream do próprio navegador (Chrome 80+, Safari 16.4+, Firefox 113+; Node 18+).
 * Basta para arquivos exportados por sites (ex.: Letterboxd): sem ZIP64, sem senha.
 *
 *   const textos = await lerZip(await arquivo.arrayBuffer(), (nome) => nome.endsWith('.csv'))
 *   textos.get('watched.csv')   // string (UTF-8)
 * Escrever (criarZip, no fim do arquivo): sem compressão, para o "Baixar meus dados" (utils/exportarDados.js).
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

/* ─── escrever ──────────────────────────────────────────────────────────────── */

/* CRC-32 (o mesmo do ZIP e do gzip), com a tabela montada na primeira vez */
let tabelaCrc = null
function crc32(bytes) {
  if (!tabelaCrc) {
    tabelaCrc = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      tabelaCrc[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = tabelaCrc[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/*
 * Um ZIP com os arquivos guardados sem compressão (os CSVs de "Baixar meus dados" são pequenos;
 * assim não depende do CompressionStream). Nomes em UTF-8 (bit 11). → Uint8Array
 *   criarZip([{ nome: 'historico.csv', texto: '…' }])
 */
export function criarZip(arquivos = [], agora = new Date()) {
  const codificar = new TextEncoder()
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | Math.floor(agora.getSeconds() / 2)
  const dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate()
  const partes = []
  const centrais = []
  let pos = 0
  for (const { nome, texto } of arquivos) {
    const nomeB = codificar.encode(nome)
    const dados = codificar.encode(String(texto ?? ''))
    const crc = crc32(dados)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, ASSINATURA_LOCAL, true)
    local.setUint16(4, 20, true) // versão para extrair
    local.setUint16(6, 0x0800, true) // nome em UTF-8
    local.setUint16(8, GUARDADO, true)
    local.setUint16(10, hora, true)
    local.setUint16(12, dia, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, dados.length, true)
    local.setUint32(22, dados.length, true)
    local.setUint16(26, nomeB.length, true)
    local.setUint16(28, 0, true)
    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0, ASSINATURA_CENTRAL, true)
    central.setUint16(4, 20, true) // feito por
    central.setUint16(6, 20, true)
    central.setUint16(8, 0x0800, true)
    central.setUint16(10, GUARDADO, true)
    central.setUint16(12, hora, true)
    central.setUint16(14, dia, true)
    central.setUint32(16, crc, true)
    central.setUint32(20, dados.length, true)
    central.setUint32(24, dados.length, true)
    central.setUint16(28, nomeB.length, true)
    central.setUint32(42, pos, true) // onde começa o cabeçalho local
    partes.push(new Uint8Array(local.buffer), nomeB, dados)
    centrais.push(new Uint8Array(central.buffer), nomeB)
    pos += 30 + nomeB.length + dados.length
  }
  const tamCentral = centrais.reduce((t, p) => t + p.length, 0)
  const fim = new DataView(new ArrayBuffer(22))
  fim.setUint32(0, ASSINATURA_FIM, true)
  fim.setUint16(8, arquivos.length, true)
  fim.setUint16(10, arquivos.length, true)
  fim.setUint32(12, tamCentral, true)
  fim.setUint32(16, pos, true)
  const tudo = [...partes, ...centrais, new Uint8Array(fim.buffer)]
  const saida = new Uint8Array(tudo.reduce((t, p) => t + p.length, 0))
  let i = 0
  for (const p of tudo) { saida.set(p, i); i += p.length }
  return saida
}
