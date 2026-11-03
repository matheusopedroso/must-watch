/* A faixa do tema na Início: as regras (utils/faixaTema.js), a posição (utils/secoesInicio.js) e o ano do Oscar */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  dubladosPrimeiro, infoDoOscar, intercalar, obrasDoOscar, seloDoOscar, temVencedores, tituloDoOscar,
} from '@/utils/faixaTema'
import { comFaixaDoTema, SECAO_ESPECIAL, SECAO_TEMA } from '@/utils/secoesInicio'
import { TEMAS, anoDoOscar } from '@/utils/temas'

const dia = (texto, hora = 12) => { const [a, m, d] = texto.split('-').map(Number); return new Date(a, m - 1, d, hora).getTime() }
const m = (n) => ({ chave: `filme:${n}`, poster: `/p${n}.jpg` })

test('intercalar: uma de cada, sem repetir e sem buracos', () => {
  assert.deepEqual(intercalar([m(1), m(2), m(3)], [m(9), m(2)]).map((x) => x.chave), ['filme:1', 'filme:9', 'filme:2', 'filme:3'])
  assert.deepEqual(intercalar([], [m(1)]).map((x) => x.chave), ['filme:1'])
  assert.deepEqual(intercalar(), [])
})

test('dublados primeiro, mantendo a ordem de cada grupo; sem o índice, igual', () => {
  const lista = [m(1), m(2), m(3), m(4)]
  const dublado = (x) => ['filme:2', 'filme:4'].includes(x.chave)
  assert.deepEqual(dubladosPrimeiro(lista, dublado).map((x) => x.chave), ['filme:2', 'filme:4', 'filme:1', 'filme:3'])
  assert.equal(dubladosPrimeiro(lista, null), lista)
})

const EDICAO = {
  obras: [
    { ...m(1), titulo: 'Muitas indicações' },
    { ...m(2), titulo: 'Melhor filme indicado' },
    { titulo: 'Sem TMDB' },
    { ...m(4), titulo: 'Venceu Melhor filme' },
    { ...m(5), titulo: 'Sem indicação' },
    { chave: 'filme:6', poster: null, titulo: 'Sem pôster' },
  ],
  categorias: [
    { chave: 'filme', indicados: [{ o: 1 }, { o: 3, v: 1 }] },
    { chave: 'direcao', indicados: [{ o: 0, p: 'Fulano', v: 1 }, { o: 3, p: 'Ciclano' }, { o: 2 }, { o: 5 }] },
    { chave: 'roteiro-original', indicados: [{ o: 0 }, { o: 1 }] },
    { chave: 'montagem', indicados: [{ o: 0 }, { o: 99 }] },
  ],
}

test('Oscar: Melhor filme primeiro (o vencedor na frente), depois vitórias e indicações; só com TMDB e pôster', () => {
  const obras = obrasDoOscar(EDICAO)
  assert.deepEqual(obras.map((o) => o.titulo), ['Venceu Melhor filme', 'Melhor filme indicado', 'Muitas indicações'])
  assert.deepEqual(
    obras.map(({ indicacoes, vitorias, melhorFilme, venceuMelhorFilme }) => [indicacoes, vitorias, melhorFilme, venceuMelhorFilme]),
    [[2, 1, true, true], [2, 0, true, false], [3, 1, false, false]],
  )
  assert.deepEqual(obrasDoOscar(null), [])
  assert.deepEqual(obrasDoOscar({ obras: [], categorias: [] }), [])
})

test('Oscar: selo só de quem venceu; a linha de baixo com prêmios e indicações', () => {
  const [vencedor, indicado, outro] = obrasDoOscar(EDICAO)
  assert.deepEqual(seloDoOscar(vencedor), { selo: 'Venceu', seloClasse: 'novo' })
  assert.deepEqual(seloDoOscar(outro), { selo: 'Venceu', seloClasse: 'novo' })
  assert.deepEqual(seloDoOscar(indicado), { selo: '', seloClasse: '' })
  assert.equal(infoDoOscar(vencedor), 'Melhor filme · 1 prêmio')
  assert.equal(infoDoOscar(outro), '1 prêmio · 3 indicações')
  assert.equal(infoDoOscar(indicado), 'Melhor filme · 2 indicações')
  assert.equal(infoDoOscar({ indicacoes: 1, vitorias: 0 }), '1 indicação')
  assert.equal(infoDoOscar({ indicacoes: 5, vitorias: 3 }), '3 prêmios · 5 indicações')
})

test('Oscar: o título muda quando saem os vencedores', () => {
  assert.equal(temVencedores(EDICAO), true)
  assert.equal(temVencedores({ categorias: [{ chave: 'filme', indicados: [{ o: 0 }] }] }), false)
  assert.equal(tituloDoOscar(2027, false), 'Indicados ao Oscar 2027')
  assert.equal(tituloDoOscar(2026, true), 'Vencedores do Oscar 2026')
})

test('o ano do Oscar: o deste ano até o dia seguinte à cerimônia; depois, o do ano que vem', () => {
  assert.equal(anoDoOscar(dia('2026-11-03')), 2027)
  assert.equal(anoDoOscar(dia('2027-01-21')), 2027)
  assert.equal(anoDoOscar(dia('2027-03-15', 23)), 2027)
  assert.equal(anoDoOscar(dia('2027-03-16')), 2028)
  // ano fora da tabela: o fim de março
  assert.equal(anoDoOscar(dia('2030-02-10')), 2030)
  assert.equal(anoDoOscar(dia('2030-04-02')), 2031)
})

test('a faixa entra logo depois das Sugestões (ou no começo, com as Sugestões em banner) e só com tema', () => {
  const ids = ['hoje', 'continuar', 'sugestoes', 'porque']
  assert.deepEqual(comFaixaDoTema(ids, true), ['hoje', 'continuar', 'sugestoes', SECAO_TEMA, 'porque'])
  assert.deepEqual(comFaixaDoTema(['hoje', 'porque'], true), [SECAO_TEMA, 'hoje', 'porque'])
  assert.equal(comFaixaDoTema(ids, false), ids)
  // o especial em destaque (Admin → Especiais) vem antes da faixa do tema
  assert.deepEqual(comFaixaDoTema(ids, true, true), ['hoje', 'continuar', 'sugestoes', SECAO_ESPECIAL, SECAO_TEMA, 'porque'])
  assert.deepEqual(comFaixaDoTema(ids, false, true), ['hoje', 'continuar', 'sugestoes', SECAO_ESPECIAL, 'porque'])
})

test('todo tema tem título e descrição da faixa e uma figura que existe', () => {
  const figuras = readFileSync(new URL('../src/components/tema/FiguraTema.vue', import.meta.url), 'utf8')
  for (const tema of TEMAS) {
    assert.ok(tema.faixa?.titulo && tema.faixa?.rotulo, tema.id)
    assert.ok(figuras.includes(`nome === '${tema.enfeite}'`), tema.enfeite)
  }
})

test('a faixa não lê o Firestore e não entra nas Seções da Início', () => {
  const servico = readFileSync(new URL('../src/services/faixaTema.js', import.meta.url), 'utf8')
  assert.doesNotMatch(servico, /['"]@\/(services\/firebase|repositorios)/)
  const home = readFileSync(new URL('../src/views/HomeView.vue', import.meta.url), 'utf8')
  assert.match(home, /comFaixaDoTema\(/)
  assert.match(home, /import\('@\/components\/tema\/FaixaTema\.vue'\)/)
})
