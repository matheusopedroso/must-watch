/* Leitor de ZIP (utils/zip.js) e CSV (utils/csv.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { entradasDoZip, lerZip, zipSuportado } from '@/utils/zip'
import { lerCsv, linhasCsv } from '@/utils/csv'

/* monta um ZIP de verdade: [{ nome, texto, guardado? }] (guardado = sem compressão) */
function montarZip(arquivos, comentario = '') {
  const partes = []
  const central = []
  let pos = 0
  for (const a of arquivos) {
    const nome = Buffer.from(a.nome)
    const original = Buffer.from(a.texto ?? '')
    const dados = a.guardado ? original : deflateRawSync(original)
    const metodo = a.guardado ? 0 : 8
    const extraLocal = Buffer.from([0xfe, 0xca, 2, 0, 1, 2]) // extra só no local: o leitor tem de usar o tamanho do local
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(metodo, 8)
    local.writeUInt32LE(dados.length, 18); local.writeUInt32LE(original.length, 22)
    local.writeUInt16LE(nome.length, 26); local.writeUInt16LE(extraLocal.length, 28)
    const cd = Buffer.alloc(46)
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(metodo, 10)
    cd.writeUInt32LE(dados.length, 20); cd.writeUInt32LE(original.length, 24)
    cd.writeUInt16LE(nome.length, 28); cd.writeUInt32LE(pos, 42)
    partes.push(local, nome, extraLocal, dados)
    central.push(cd, nome)
    pos += 30 + nome.length + extraLocal.length + dados.length
  }
  const cdBuf = Buffer.concat(central)
  const coment = Buffer.from(comentario)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10)
  fim.writeUInt32LE(cdBuf.length, 12); fim.writeUInt32LE(pos, 16); fim.writeUInt16LE(coment.length, 20)
  const tudo = Buffer.concat([...partes, cdBuf, fim, coment])
  return tudo.buffer.slice(tudo.byteOffset, tudo.byteOffset + tudo.byteLength)
}

test('zip: lista as entradas (sem pastas) e lê comprimido e guardado', async () => {
  assert.ok(zipSuportado())
  const zip = montarZip([
    { nome: 'watched.csv', texto: 'Date,Name\n2020-01-01,Ação & Cia' },
    { nome: 'profile.csv', texto: 'Username\nfulano', guardado: true },
    { nome: 'deleted/', texto: '', guardado: true },
    { nome: 'deleted/watched.csv', texto: 'apagado' },
  ], 'comentário do zip')
  assert.deepEqual(entradasDoZip(zip).map((e) => e.nome), ['watched.csv', 'profile.csv', 'deleted/watched.csv'])
  const textos = await lerZip(zip, (n) => !n.startsWith('deleted/'))
  assert.equal(textos.get('watched.csv'), 'Date,Name\n2020-01-01,Ação & Cia')
  assert.equal(textos.get('profile.csv'), 'Username\nfulano')
  assert.equal(textos.has('deleted/watched.csv'), false)
})

test('zip: arquivo que não é ZIP dá erro claro', () => {
  assert.throws(() => entradasDoZip(new TextEncoder().encode('isto não é um zip, só texto qualquer aqui').buffer), /Não é um arquivo ZIP/)
})

test('csv: aspas, vírgula e quebra de linha dentro de aspas, \\r\\n e BOM', () => {
  const texto = '\uFEFFName,Year,Tags\r\n"Up, Again",2009,"a ""b"""\r\n"Duas\nlinhas",,x\r\n\r\n'
  assert.deepEqual(linhasCsv(texto), [['Name', 'Year', 'Tags'], ['Up, Again', '2009', 'a "b"'], ['Duas\nlinhas', '', 'x']])
  assert.deepEqual(lerCsv(texto)[0], { Name: 'Up, Again', Year: '2009', Tags: 'a "b"' })
})

test('csv: vazio, só cabeçalho e linha curta', () => {
  assert.deepEqual(lerCsv(''), [])
  assert.deepEqual(lerCsv('Name,Year'), [])
  assert.deepEqual(lerCsv('Name,Year\nAlien'), [{ Name: 'Alien', Year: '' }])
  assert.deepEqual(lerCsv('Name\nsem quebra no fim'), [{ Name: 'sem quebra no fim' }])
})
