/* Completar versões pela wiki (utils/completarVersoes.js, mapearVersoes) e a fila do servidor (functions/estudiosVersoes.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { completarVersoes } from '@/utils/completarVersoes'
import { comIds, mapearVersoes } from '@/utils/versoesDublagem'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { estudiosDoInfobox, lerFichaDublagem } from '@/services/dublagemWiki/infobox'
import { cortarProximoCampo } from '@/services/dublagemWiki/marcacao'

const require = createRequire(import.meta.url)
const servidor = require('../functions/estudiosVersoes.js')
const JACK_WIKI = readFileSync(new URL('./fixtures/wiki/o-estranho-mundo-de-jack.txt', import.meta.url), 'utf8')

test('mapearVersoes: pelo estúdio (o ano desempata); sem estúdio, pela posição', () => {
  const wiki = [{ id: 'v1', estudio: 'Megassom' }, { id: 'v2', estudio: 'Double Sound' }, { id: 'v3', estudio: 'Delart', ano: '2011' }]
  // ficha editada pelo admin: outra ordem e ids
  const gravadas = [{ id: 'v1', estudio: 'Delart', ano: '2011' }, { id: 'v2', estudio: 'Megassom' }, { id: 'v4', estudio: 'Double Sound - 1ª' }]
  assert.deepEqual([...mapearVersoes(wiki, gravadas)], [['v1', 'v2'], ['v2', 'v4'], ['v3', 'v1']])
  // dois Delart: o ano decide
  assert.deepEqual([...mapearVersoes([{ id: 'v2', estudio: 'Delart', ano: '2015' }], [{ id: 'v1', estudio: 'Delart', ano: '1997' }, { id: 'v2', estudio: 'Delart', ano: '2015' }])], [['v2', 'v2']])
  // sem estúdio dos dois lados: mesma posição
  assert.deepEqual([...mapearVersoes([{ id: 'v1' }, { id: 'v2' }], [{ id: 'v1' }, { id: 'v2' }])], [['v1', 'v1'], ['v2', 'v2']])
  // estúdio que a ficha gravada não tem: fica de fora
  assert.deepEqual([...mapearVersoes([{ id: 'v1', estudio: 'Álamo' }], [{ id: 'v1', estudio: 'Delart' }])], [])
})

test('completarVersoes: marca a versão das vozes já cadastradas, sem tirar nem pôr ninguém', () => {
  const elenco = [
    { id: 11, nome: 'Chris Sarandon', personagem: 'Jack Skellington' },
    { id: 12, nome: "Catherine O'Hara", personagem: 'Sally' },
    { id: 13, nome: 'Randy Crenshaw', personagem: 'Behemoth' },
  ]
  const atores = {
    11: [{ id: 1, nome: 'Nelson Machado', estudio: 'Megassom' }, { id: 2, nome: 'Marcelo Coutinho', estudio: null }],
    // marcado à mão: fica como está
    12: [{ id: 3, nome: 'Sylvia Salustti', estudio: 'Double Sound', versoes: ['v2'] }],
    // quem a wiki não tem para este ator: fica sem versão
    13: [{ id: 4, nome: 'Alguém Que Não Está', estudio: 'Delart' }],
  }
  const gravadas = [{ id: 'v1', estudio: 'Megassom', ano: '1995' }, { id: 'v2', estudio: 'Double Sound', ano: '1998' }, { id: 'v3', estudio: 'Delart', ano: '2011' }]
  const r = completarVersoes({
    atores,
    linhas: interpretarWikitexto(JACK_WIKI).linhas,
    elenco,
    versoesWiki: comIds(lerFichaDublagem(JACK_WIKI).versoes),
    versoesGravadas: gravadas,
  })
  assert.equal(r.marcadas, 2)
  assert.equal(r.semPar, 1)
  assert.deepEqual(r.mudancas.map((m) => m.atorId), ['11'])
  assert.deepEqual(r.mudancas[0].lista.map((d) => `${d.nome}@${d.estudio}:${d.versoes.join('+')}`), [
    'Nelson Machado@Megassom:v1',
    'Marcelo Coutinho@Double Sound:v2+v3', // estúdio vazio: o da 1ª versão dele
  ])
})

test('fila do servidor: obras com 2+ dublagens, página ligada e voz sem versão; a maior primeiro', () => {
  const doc = (id, dados) => ({ id, data: () => dados })
  const JACK = [{ id: 'v1', estudio: 'Megassom' }, { id: 'v2', estudio: 'Double Sound' }]
  const dublagens = [
    doc('filme:1', { chave: 'filme:1', fonte: { url: 'https://dublagem.fandom.com/wiki/O_Estranho_Mundo_de_Jack' }, ficha: { versoes: JACK }, atores: { 5: { lista: [{ id: 1, nome: 'A' }, { id: 2, nome: 'B', versoes: ['v1'] }] } } }),
    doc('filme:2', { chave: 'filme:2', fonte: { titulo: 'Outro', url: 'https://dublagem.fandom.com/wiki/Outro_(filme)' }, ficha: { versoes: JACK }, atores: { 5: { lista: [{ id: 1, nome: 'A' }, { id: 3, nome: 'C' }] } } }),
    doc('filme:3', { chave: 'filme:3', ficha: { versoes: JACK }, atores: { 5: { lista: [{ id: 1, nome: 'A' }] } } }), // sem página
    doc('filme:4', { chave: 'filme:4', fonte: { titulo: 'Uma' }, ficha: { versoes: [JACK[0]] }, atores: { 5: { lista: [{ id: 1, nome: 'A' }] } } }), // uma dublagem
    doc('filme:5', { chave: 'filme:5', fonte: { titulo: 'Feita' }, ficha: { versoes: JACK }, atores: { 5: { lista: [{ id: 1, nome: 'A', versoes: ['v2'] }] } } }), // tudo marcado
    // a ficha colada trocou a da wiki: os dubladores da Delart apontam para a versão da UniDub
    doc('filme:6', { chave: 'filme:6', ficha: { versoes: [{ id: 'v1', estudio: 'UniDub' }] }, atores: { 5: { lista: [{ id: 1, nome: 'A', estudio: 'Delart', versoes: ['v1'] }] } } }),
    // veio do DubLanet (o lote, dez/2026): o título da fonte é o do TÓPICO, não página da wiki → fica de fora
    doc('filme:7', { chave: 'filme:7', fonte: { nome: 'DubLanet', titulo: '007 Contra Goldfinger', url: 'https://www.dublanet.com.br/comunidade/showthread.php?tid=1234' }, ficha: { versoes: JACK }, atores: { 5: { lista: [{ id: 1, nome: 'A' }] } } }),
  ]
  const dubladores = [doc('1', { obras: { 'filme:1|5': { chave: 'filme:1', titulo: 'O Estranho Mundo de Jack' } } })]
  assert.deepEqual(servidor.listaDePendentes(dublagens, dubladores), {
    // sem página (filme:3, sem fonte; filme:7, do DubLanet): entram com p vazio — a ferramenta procura pelo título
    obras: [
      { c: 'filme:2', t: 'filme:2', p: 'Outro', s: 2, n: 2 },
      { c: 'filme:1', t: 'O Estranho Mundo de Jack', p: 'O Estranho Mundo de Jack', s: 1, n: 2 },
      { c: 'filme:3', t: 'filme:3', p: '', s: 1, n: 1 },
      { c: 'filme:7', t: 'filme:7', p: '', s: 1, n: 1 },
    ],
    semPagina: 2,
    trocadas: [{ c: 'filme:6', t: 'filme:6', e: ['Delart'], n: 1 }],
  })
})

test('infobox: link com "]]" errado não engole o campo seguinte', () => {
  const casos = [
    '{{Infobox de obra\n|estúdio_de_dublagem=[[Scriptus Comunicações]|direção_de_dublagem=[[Paula Amorim]]\n|mídia=TV\n}}',
    '{{Infobox de obra\n|estúdio_de_dublagem=[[Scriptus Comunicações|direção_de_dublagem=Paula Amorim\n|mídia=TV\n}}',
  ]
  for (const c of casos) {
    assert.deepEqual(estudiosDoInfobox(c).map((e) => e.nome), ['Scriptus Comunicações'])
    const [v] = lerFichaDublagem(c).versoes
    assert.deepEqual([v.estudio, v.direcao, v.midia], ['Scriptus Comunicações', 'Paula Amorim', 'TV'])
  }
  // link de arquivo continua inteiro (o "|alt=" é dele) e o apelido do link some
  const ok = '{{Infobox de obra\n|imagem=[[Arquivo:X.jpg|200px|alt=Cartaz]]|estúdio_de_dublagem=[[Delart|Delart Rio]]\n}}'
  assert.deepEqual(estudiosDoInfobox(ok).map((e) => e.nome), ['Delart'])
  assert.equal(cortarProximoCampo('[[Arquivo:X.jpg|200px|alt=Cartaz]]|status=Ativo'), '[[Arquivo:X.jpg|200px|alt=Cartaz]]')
})

test('a página é a da obra só se traz todas as dublagens que ela guarda (pelo estúdio)', async () => {
  const { mesmasDublagens } = await import('../src/utils/completarVersoes.js')
  const gravadas = [{ id: 'v1', estudio: 'Herbert Richers' }, { id: 'v2', estudio: 'Delart' }]
  assert.equal(mesmasDublagens([{ estudio: 'Herbert Richers' }, { estudio: 'Delart' }], gravadas), true)
  // a página tem uma dublagem a mais (acrescentada na wiki depois): confere
  assert.equal(mesmasDublagens([{ estudio: 'Delart' }, { estudio: 'Herbert Richers' }, { estudio: 'Unidub' }], gravadas), true)
  // outra obra de mesmo nome: outros estúdios
  assert.equal(mesmasDublagens([{ estudio: 'Herbert Richers' }, { estudio: 'Álamo' }], gravadas), false)
  // estúdio composto ("Voice Brazil / Gigavoxx") e acento/caixa não atrapalham
  assert.equal(mesmasDublagens([{ estudio: 'herbert richers' }, { estudio: 'Delart / Unidub' }], gravadas), true)
  // a obra não guarda 2 estúdios: não dá para conferir
  assert.equal(mesmasDublagens([], [{ estudio: 'Delart' }, { estudio: '' }]), null)
})
