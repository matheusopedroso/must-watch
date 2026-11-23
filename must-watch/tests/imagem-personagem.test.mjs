import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listaComImagem, nomeDoArquivoDoPersonagem, opcoesDaObra } from '@/utils/imagemPersonagem'

const STORAGE = 'https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2Fmanual-filme-263115-2.webp?alt=media&token=abc&v=1'

test('o arquivo: um por papel, só letras, números e hífen (a regra do Storage)', () => {
  assert.equal(nomeDoArquivoDoPersonagem('filme:263115', 2), 'manual-filme-263115-2.webp')
  assert.match(nomeDoArquivoDoPersonagem('serie:4608', 'mw-fulano_de_tal'), /^manual-[a-z0-9-]+\.webp$/)
  assert.equal(nomeDoArquivoDoPersonagem('', 2), null)
})

test('a imagem vai para todos os dubladores do papel; link de fora não grava nada', () => {
  const lista = [{ nome: 'A', imagem: null }, { nome: 'B' }]
  assert.deepEqual(listaComImagem(lista, STORAGE).map((d) => d.imagem), [STORAGE, STORAGE])
  assert.equal(listaComImagem(lista, 'https://exemplo.com/x.jpg'), null)
  assert.equal(listaComImagem([], STORAGE), null)
})

test('as opções da obra: o pôster e as cenas, sem repetir', () => {
  assert.deepEqual(opcoesDaObra({ poster: '/p.jpg', galeria: ['/a.jpg', '/p.jpg', 'x'] }), ['/p.jpg', '/a.jpg'])
})

test('origemDaImagem e o arquivo do envio', async () => {
  const { nomeDoArquivoDoPersonagem, origemDaImagem } = await import('@/utils/imagemPersonagem')
  assert.equal(nomeDoArquivoDoPersonagem('serie:1', '99', { envio: true }), 'manual-serie-1-99-envio.webp')
  const base = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2F'
  assert.equal(origemDaImagem(`${base}manual-serie-1-99-envio.webp?alt=media`), 'Enviada do aparelho')
  assert.equal(origemDaImagem(`${base}manual-serie-1-99.webp?alt=media`), 'Escolhida do TMDB')
  assert.equal(origemDaImagem(`${base}e24dd1c585.webp?alt=media`), 'Da Dublagem Wiki')
  assert.equal(origemDaImagem(''), '')
})
