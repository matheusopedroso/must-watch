/*
 * Ano da dublagem no índice do dublador (docs/superpowers/specs/2026-12-18-ano-da-dublagem-design.md, na raiz do repositório):
 * quem está numa redublagem leva o ano dela; o "Mais recente" da ficha usa esse ano.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { anoDaDublagem, versoesParaOAno } from '@/utils/versoesDublagem'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { compactarIndiceDublador, entradaDoIndice } from '@/utils/indiceCompacto'
import { fichaDaPessoa, tituloMaisRecente } from '@/utils/detalhesPessoa'

const require = createRequire(import.meta.url)
const { alteracoes } = require('../functions/vinculos.js')

const VERSOES = [{ id: 'v1', estudio: 'Herbert Richers', ano: '1985' }, { id: 'v2', estudio: 'Delart', ano: '2020' }, { id: 'v3', estudio: 'Unidub', ano: '2005–2010' }]

test('a regra: o maior ano das versões do dublador, só quando passa do lançamento (pelo ano, não pela ordem)', () => {
  assert.equal(anoDaDublagem(['v2'], VERSOES, '1984'), '2020')
  assert.equal(anoDaDublagem(['v1', 'v2'], VERSOES, '1984'), '2020') // nas duas: a redublagem
  assert.equal(anoDaDublagem(['v3'], VERSOES, '1984'), '2005') // "2005–2010": o primeiro ano
  assert.equal(anoDaDublagem(['v1'], VERSOES, '1985'), null) // dublada no ano do lançamento: não grava
  assert.equal(anoDaDublagem(['v1'], VERSOES, '1984'), '1985') // dublada depois do lançamento: o ano da dublagem
  // Procurando Nemo de verdade (18/12/2026): a v1 é a redublagem de 2012, a v2 (Delart) não tem ano
  const nemo = [{ id: 'v1', estudio: 'Double Sound', ano: '2012' }, { id: 'v2', estudio: 'Delart' }]
  assert.equal(anoDaDublagem(['v1'], nemo, '2003'), '2012')
  assert.equal(anoDaDublagem(['v2'], nemo, '2003'), null)
  assert.equal(anoDaDublagem(['v2'], VERSOES, '2021'), null) // não passa do lançamento
  assert.equal(anoDaDublagem([], VERSOES, '1984'), null) // não marcado em versão nenhuma
  assert.equal(anoDaDublagem(['v9'], VERSOES, '1984'), null) // versão sem ficha
  assert.equal(anoDaDublagem(['v2'], [VERSOES[0], { id: 'v2', estudio: 'Delart' }], '1984'), null) // versão sem ano
})

test('as versões para o ano: gravada e importada juntas por id; mesmo id não perde o ano', () => {
  const r = versoesParaOAno([{ id: 'v1', ano: '1985' }, { id: 'v2', ano: '2020' }], [{ id: 'v2', ano: null }, { id: 'v3', ano: '2023' }])
  assert.deepEqual(r, [{ id: 'v1', ano: '1985' }, { id: 'v2', ano: '2020' }, { id: 'v3', ano: '2023' }])
  // só a importada (obra nova): a ordem dela
  assert.deepEqual(versoesParaOAno([], [{ id: 'v1', ano: '1990' }]).map((v) => v.id), ['v1'])
  // a gravada sem ano, a importada com: fica o da importada
  assert.equal(versoesParaOAno([{ id: 'v2' }], [{ id: 'v2', ano: '2020' }])[0].ano, '2020')
})

const obra = { tipo: 'filme', id: 105, titulo: 'De Volta para o Futuro', ano: '1985-07-03' } // v1 dublada em 1985: igual ao lançamento
const indiceDe = (gravacoes, id, ator = 1) => gravacoes.find(([c]) => c === `dubladores/${id}`)?.[1]?.obras?.[`filme:105|${ator}`]

test('gravação: quem está na redublagem leva o ano dela; quem está na dublagem do ano do lançamento, não', () => {
  const entradas = [
    { ator: { id: 1, nome: 'Michael J. Fox' }, lista: [{ id: 20, nome: 'Fulano de Tal', versoes: ['v2'] }] },
    { ator: { id: 2, nome: 'Christopher Lloyd' }, lista: [{ id: 10, nome: 'Carlos Seidl', versoes: ['v1'] }] },
  ]
  const { gravacoes } = montarGravacoesDublagem('filme:105', entradas, obra, { ficha: { versoes: VERSOES } }, { agora: 1 })
  assert.equal(indiceDe(gravacoes, 20).anoDublagem, '2020')
  assert.deepEqual(indiceDe(gravacoes, 10, 2).anoDublagem, { __apagar: true }) // vazio não é gravado (e apaga o antigo)
})

test('gravação: a versão do tópico do DubLanet (mesmo id da gravada, sem ano) não perde o ano da gravada', () => {
  const entradas = [{ ator: { id: 1, nome: 'Michael J. Fox' }, lista: [{ id: 30, nome: 'Beltrano Souza', versoes: ['v1', 'v2'] }] }]
  const extras = { ficha: { versoes: [{ ...VERSOES[1], ano: '' }] }, versoesDaObra: VERSOES.slice(0, 2) } // o tópico mandou a v2 sem ano
  const { gravacoes } = montarGravacoesDublagem('filme:105', entradas, obra, extras, { agora: 1 })
  assert.equal(indiceDe(gravacoes, 30).anoDublagem, '2020')
})

test('índice: campo opcional — some na compactação quando vazio e volta como null na leitura', () => {
  const { obras } = compactarIndiceDublador({ nome: 'X', obras: { 'filme:105|1': { chave: 'filme:105', titulo: 'T', anoDublagem: null } } }, 1)
  assert.equal('anoDublagem' in obras['filme:105|1'], false)
  assert.equal(entradaDoIndice({}).anoDublagem, null)
})

test('gatilho espelharVinculos: ganhar o ano da dublagem não mexe em vínculo nem no resumo do estúdio', () => {
  const entrada = { chave: 'filme:105', tipo: 'filme', id: 105, atorId: 1, titulo: 'T', ano: '1985', estudio: 'Delart', personagem: 'Marty', atualizadoEm: 1 }
  const antes = { nome: 'Fulano', obras: { 'filme:105|1': entrada } }
  const depois = { nome: 'Fulano', obras: { 'filme:105|1': { ...entrada, anoDublagem: '2020', atualizadoEm: 2 } } }
  assert.deepEqual(alteracoes('20', antes, depois), [])
})

test('"Mais recente": o ano da dublagem vale sobre o do lançamento, e a ficha diz que é o da dublagem', () => {
  const t = (chave, ano, anoDublagem = null) => ({ chave, tipo: 'filme', id: 1, titulo: `T${chave}`, ano, anoDublagem, atores: [{ id: 1 }] })
  const titulos = [t('f1', '2019'), t('f2', '1984', '2020'), t('f3', '2018')]
  assert.equal(tituloMaisRecente(titulos).chave, 'f2')
  const linha = fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens: [], titulos, totalTitulos: 3 }).find((l) => l.acao === 'titulo-recente')
  assert.equal(linha.valor, 'Tf2 (dublagem de 2020)')
  const semRedub = fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens: [], titulos: [t('f1', '2019')], totalTitulos: 1 }).find((l) => l.acao === 'titulo-recente')
  assert.equal(semRedub.valor, 'Tf1 (2019)')
})

/*
 * O estúdio de cada versão no índice (20/12/2026): a importação de UM tópico de versão do DubLanet manda só a versão
 * nova em extras.ficha; o índice levava só o estúdio dela e a rotina de domingo "acertava" 2.213 entradas (e os
 * gatilhos dos estúdios regravavam tudo de novo). As versões gravadas e a importada entram juntas, por id.
 */
test('índice: quem está na versão gravada e na nova leva os dois estúdios', () => {
  const entradas = [{ ator: { id: 1, nome: 'Michael J. Fox' }, lista: [{ id: 30, nome: 'Beltrano Souza', estudio: 'Delart', versoes: ['v1', 'v2'] }] }]
  const extras = { ficha: { versoes: [VERSOES[1]] }, versoesDaObra: [VERSOES[0]] } // o tópico mandou só a v2 (Delart)
  const { gravacoes } = montarGravacoesDublagem('filme:105', entradas, obra, extras, { agora: 1 })
  const e = indiceDe(gravacoes, 30)
  assert.deepEqual([...(e.estudios || [])].sort(), ['Delart', 'Herbert Richers'])
})
