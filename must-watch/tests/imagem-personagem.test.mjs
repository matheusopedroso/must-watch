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

test('vários papéis no mesmo crédito: cada um com a sua imagem (o Borges não troca a do Capachão)', async () => {
  const { listaComImagemDoPapel, arquivoDoPapel } = await import('@/utils/imagemPersonagem')
  const { imagemDoPapelNoCredito } = await import('@/utils/papelDublador')
  const base = 'https://firebasestorage.googleapis.com/v0/b/x/o/personagens%2F'
  const credito = { personagem: 'Capachão / Borges', lista: [{ id: 99, nome: 'Mauro', imagem: `${base}a.webp` }] }
  const borges = listaComImagemDoPapel(credito, 'Borges', `${base}b.webp`)
  assert.equal(borges[0].imagem, `${base}a.webp`) // a do crédito (Capachão) fica
  assert.deepEqual(borges[0].imagensPorPapel, { borges: `${base}b.webp` })
  const capachao = listaComImagemDoPapel({ ...credito, lista: borges }, 'Capachão', `${base}c.webp`)
  assert.equal(capachao[0].imagem, `${base}c.webp`)
  assert.deepEqual(capachao[0].imagensPorPapel, { borges: `${base}b.webp`, capachao: `${base}c.webp` })
  // a leitura: cada papel com a sua; sem a própria, a do crédito só no primeiro
  assert.equal(imagemDoPapelNoCredito(capachao[0], 'Borges', 1, 2), `${base}b.webp`)
  assert.equal(imagemDoPapelNoCredito({ imagem: `${base}a.webp` }, 'Borges', 1, 2), null)
  assert.equal(imagemDoPapelNoCredito({ imagem: `${base}a.webp` }, 'Capachão', 0, 2), `${base}a.webp`)
  // um papel só: como antes
  assert.equal(listaComImagemDoPapel({ personagem: 'Quindim', lista: [{ id: 1 }] }, 'Quindim', `${base}q.webp`)[0].imagem, `${base}q.webp`)
  // o arquivo: um por papel quando são vários
  assert.equal(arquivoDoPapel('serie:1', '99', credito, 'Borges'), 'manual-serie-1-99-borges.webp')
  assert.equal(arquivoDoPapel('serie:1', '99', { personagem: 'Quindim' }, 'Quindim'), 'manual-serie-1-99.webp')
})
