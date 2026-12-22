/*
 * O ator que a ficha cita e o elenco do TMDB do título não tem (série com centenas de participações:
 * Um Maluco na TV): a importação liga ao ator do TMDB pelo nome, a obra guarda nome e foto dele
 * (o elenco da página mostra), e o "Só LOCAL" antigo de mesmo nome passa para ele.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { rotuloDoCasamento } from '@/utils/correspondenciaWiki'

const obra = { tipo: 'serie', id: 4608, titulo: 'Um Maluco na TV' }
const doc = (gravacoes) => gravacoes.find(([c]) => c === 'dublagens/serie:4608')[1]

test('gravação: o ator do TMDB fora do elenco leva nome, foto e personagem na obra', () => {
  const ator = { id: 119592, nome: 'Aubrey Plaza', foto: '/aubrey.jpg', personagem: 'Assistente', foraDoElenco: true }
  const { gravacoes } = montarGravacoesDublagem('serie:4608', [{ ator, lista: [{ nome: 'Fulana de Tal' }] }], obra, {}, { agora: 1 })
  const a = doc(gravacoes).atores['119592']
  assert.equal(a.foraDoElenco, true)
  assert.equal(a.nome, 'Aubrey Plaza')
  assert.equal(a.foto, '/aubrey.jpg')
  assert.equal(a.personagem, 'Assistente')
})

test('gravação: o ator do elenco não ganha campos a mais (o elenco do TMDB já tem nome e foto)', () => {
  const { gravacoes } = montarGravacoesDublagem('serie:4608', [{ ator: { id: 5, nome: 'Tina Fey' }, lista: [{ nome: 'Fulana de Tal' }] }], obra, {}, { agora: 1 })
  const a = doc(gravacoes).atores['5']
  assert.equal(a.foraDoElenco, undefined)
  assert.equal(a.nome, undefined)
})

test('gravação: lista vazia apaga o "Só LOCAL" substituído', () => {
  const anteriores = [{ nome: 'Fulana de Tal' }]
  const { gravacoes } = montarGravacoesDublagem('serie:4608', [{ ator: { id: 'mw-aubrey-plaza', nome: 'aubrey plaza' }, lista: [], anteriores }], obra, {}, { agora: 1 })
  assert.deepEqual(doc(gravacoes).atores['mw-aubrey-plaza'], { __apagar: true })
})

test('rótulo: fora do elenco não pede conferência; homônimo pede', () => {
  assert.deepEqual(rotuloDoCasamento({ como: 'nome', jeito: 'fora-do-elenco' }), { texto: 'No TMDB, fora do elenco do título', conferir: false })
  assert.equal(rotuloDoCasamento({ como: 'nome', jeito: 'homonimo' }).conferir, true)
})

test('o elenco da série vem inteiro (o corte em 200 deixava de fora as participações)', () => {
  const fonte = readFileSync(join(import.meta.dirname, '..', 'src', 'services', 'tmdb', 'detalhes.js'), 'utf8')
  assert.doesNotMatch(fonte, /castSerie\.slice\(10, 200\)/)
})

test('só o modal procura fora do elenco (a escolha do tópico e o lote não)', () => {
  const raiz = join(import.meta.dirname, '..', 'src')
  // a montagem das linhas mora no motor (utils/motorDeImportacao.js, o mesmo do servidor)
  const servico = readFileSync(join(raiz, 'utils', 'motorDeImportacao.js'), 'utf8')
  const lote = readFileSync(join(raiz, 'services', 'importacaoEmLote.js'), 'utf8')
  // o modal em etapas (22/12/2026): a prévia monta (usePreviaDaImportacao), a fonte lê (useFontesDaImportacao)
  const modal = readFileSync(join(raiz, 'composables', 'usePreviaDaImportacao.js'), 'utf8') + readFileSync(join(raiz, 'composables', 'useFontesDaImportacao.js'), 'utf8')
  assert.match(servico, /foraDoElenco = false/)
  // o modal procura (o padrão de montarPrevia); a ficha do AniList não (centenas de linhas: services/anilist.js)
  assert.match(modal, /foraDoElenco = true/)
  assert.match(modal, /'anilist', \{ foraDoElenco: false[,}]/)
  assert.doesNotMatch(lote, /foraDoElenco/)
})
