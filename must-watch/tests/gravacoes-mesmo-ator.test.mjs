import { test } from 'node:test'
import assert from 'node:assert/strict'
import { juntarEntradasDoMesmoAtor, montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { entradasDaImportacao } from '@/utils/listaImportacao'

const teo = { id: 1387126, nome: 'Teo Yoo', personagem: 'Hae Sung' }
const linha = (ator, dub, personagem = null) => ({ ator, linha: { personagem, original: 'x' }, existentes: [], dubladores: [{ id: null, nome: dub }], novos: [{ id: null, nome: dub }], origem: 'dublanet' })
const obra = { tipo: 'filme', id: 666277, titulo: 'Vidas Passadas' }
const listaNaObra = (gravacoes, atorId) => gravacoes.find(([c]) => c === 'dublagens/filme:666277')[1].atores[String(atorId)]

test('gravação: duas linhas no mesmo ator não apagam a 1ª voz da obra (Vidas Passadas)', () => {
  const { entradas } = entradasDaImportacao([linha(teo, 'Raphael Rossatto', 'Hae Sung'), linha(teo, 'Angélica Santos', 'Mãe do Hae Sung')])
  const { gravacoes } = montarGravacoesDublagem('filme:666277', entradas, obra, {})
  assert.deepEqual(listaNaObra(gravacoes, 1387126).lista.map((d) => d.nome), ['Raphael Rossatto', 'Angélica Santos'])
  assert.equal(listaNaObra(gravacoes, 1387126).personagem, undefined) // "Mãe do Hae Sung" não vira o nome do Hae Sung
  // o índice de cada um aponta para a obra, e a obra tem os dois: nada fica solto
  assert.ok(gravacoes.some(([c]) => c === 'dubladores/mw-raphael-rossatto'))
  assert.ok(gravacoes.some(([c]) => c === 'dubladores/mw-angelica-santos'))
})

test('gravação: juntar não repete quem já está (mesmo id, mesmo id do app ou mesmo nome) e o personagem fica o da 1ª', () => {
  const r = juntarEntradasDoMesmoAtor([
    { ator: { id: 1, personagemBr: null }, lista: [{ id: 10, nome: 'A' }, { id: null, nome: 'Bê Silva' }], anteriores: [{ id: 10, nome: 'A' }] },
    { ator: { id: 2 }, lista: [{ id: 20, nome: 'C' }] },
    { ator: { id: 1, personagemBr: 'Outro' }, lista: [{ id: 10, nome: 'A' }, { id: null, nome: 'Bê Silva' }, { id: 11, nome: 'D' }], anteriores: [{ id: 10, nome: 'A' }, { id: 12, nome: 'E' }] },
  ])
  assert.equal(r.length, 2)
  assert.deepEqual(r[0].lista.map((d) => d.nome), ['A', 'Bê Silva', 'D'])
  assert.deepEqual(r[0].anteriores.map((d) => d.nome), ['A', 'E'])
  assert.equal(r[0].ator.personagemBr, null) // o da 2ª linha pode ser de outro personagem
  assert.deepEqual(r[1].lista.map((d) => d.nome), ['C'])
})

test('gravação: atores diferentes continuam separados (nada muda no caso comum)', () => {
  const outro = { id: 1260481, nome: 'Greta Lee', personagem: 'Nora' }
  const { entradas } = entradasDaImportacao([linha(teo, 'Raphael Rossatto'), linha(outro, 'Samira Fernandes')])
  const { gravacoes } = montarGravacoesDublagem('filme:666277', entradas, obra, {})
  assert.deepEqual(listaNaObra(gravacoes, 1387126).lista.map((d) => d.nome), ['Raphael Rossatto'])
  assert.deepEqual(listaNaObra(gravacoes, 1260481).lista.map((d) => d.nome), ['Samira Fernandes'])
})
