/*
 * Vozes adicionais ("Outras vozes" da ficha / DubLanet, "Vozes adicionais" da wiki):
 * ler os nomes, somar às da obra (pela pessoa, com a versão), gravar e a legenda da aba.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { juntarVozes, legendaDaVoz, limparVoz, limparVozes, pessoaDaVoz, semAVoz } from '@/utils/vozesAdicionais'
import { nomesDasOutrasVozes } from '@/utils/outrasVozes'
import { entradasDaImportacao } from '@/utils/listaImportacao'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { dublagemParaHtml } from '@/utils/dadosIniciais'
import { fichaDoArquivoDublanet } from '@/utils/fichaDublanet'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'

test('os nomes de "Outras vozes" (vírgula, "e", ponto final, "entre outros")', () => {
  assert.deepEqual(nomesDasOutrasVozes('Bruna Matta, Denise Reis e Thiago Córdova.'), ['Bruna Matta', 'Denise Reis', 'Thiago Córdova'])
  assert.deepEqual(nomesDasOutrasVozes('Ana (2ª temp.); Ana, Bia / Caio entre outros.'), ['Ana', 'Bia', 'Caio'])
  assert.deepEqual(nomesDasOutrasVozes(''), [])
})

test('o leitor de fichas guarda as vozes adicionais (na mesma linha ou na de baixo)', () => {
  assert.deepEqual(interpretarTextoSimples('ESTÚDIO: X\nAtor (P): Dublador\nOutras vozes: Bruna Matta, Denise Reis.').adicionais, ['Bruna Matta', 'Denise Reis'])
  const html = readFileSync(fileURLToPath(new URL('./fixtures/dublanet-vidas-passadas.html', import.meta.url)), 'utf8')
  const lido = interpretarTextoSimples(fichaDoArquivoDublanet(html).ficha)
  assert.equal(lido.adicionais.length, 12)
  assert.equal(lido.adicionais[0], 'Angélica Santos')
  assert.equal(lido.linhas.length, 10) // as linhas de elenco continuam iguais
})

test('limpar e somar: pela pessoa, sem repetir, com a versão da ficha importada', () => {
  assert.equal(limparVoz({ nome: '  ' }), null)
  assert.deepEqual(limparVoz({ id: '7', nome: 'Ana', versoes: ['v1', 'x'], origem: 'dublanet', lixo: 1 }), { id: 7, local: null, nome: 'Ana', foto: null, estudio: null, versoes: ['v1'], origem: 'dublanet' })
  assert.equal(limparVoz({ nome: 'Bia Souza' }).local, 'mw-bia-souza')
  const atuais = [{ id: 7, nome: 'Ana', versoes: ['v1'] }, { nome: 'Bia Souza', versoes: [] }]
  // a 2ª dublagem (v2 na ficha final): Ana ganha a v2, Bia continua valendo para todas, Caio entra na v2
  const r = juntarVozes(atuais, [{ id: 7, nome: 'Ana' }, { nome: 'Bia Souza' }, { nome: 'Caio' }], { mapa: { v1: 'v2' }, unica: 'v2' })
  assert.deepEqual(r.map((v) => [v.nome, v.versoes]), [['Ana', ['v1', 'v2']], ['Bia Souza', []], ['Caio', ['v2']]])
  assert.deepEqual(semAVoz(r, pessoaDaVoz({ id: 7 })).map((v) => v.nome), ['Bia Souza', 'Caio'])
  assert.equal(limparVozes(Array.from({ length: 90 }, (_, i) => ({ nome: `Pessoa ${i}` }))).length, 80)
})

test('importação: as vozes vão junto, somadas às da obra e com o estúdio da prévia', () => {
  const atual = { versoes: [{ id: 'v1', estudio: 'Delart' }] }
  const r = entradasDaImportacao([], 'UniDub', { versoes: [{ id: 'v1', estudio: 'UniDub' }] }, atual, { vozes: [{ nome: 'Caio' }], vozesAtuais: [{ nome: 'Ana', versoes: ['v1'] }] })
  assert.deepEqual(r.vozesAdicionais.map((v) => [v.nome, v.versoes, v.estudio]), [['Ana', ['v1'], null], ['Caio', ['v2'], 'UniDub']])
  assert.equal(entradasDaImportacao([], null, null, null).vozesAdicionais, null) // sem vozes: não mexe
})

test('gravação, HTML do servidor e a legenda da aba', () => {
  const { gravacoes } = montarGravacoesDublagem('filme:1', [], { id: 1, tipo: 'filme' }, { vozesAdicionais: [{ nome: 'Caio', versoes: ['v2'] }] })
  const obra = gravacoes.find(([caminho]) => caminho === 'dublagens/filme:1')[1]
  assert.deepEqual(obra.vozesAdicionais.map((v) => v.nome), ['Caio'])
  assert.deepEqual(dublagemParaHtml({ chave: 'filme:1', vozesAdicionais: [{ nome: 'Caio' }], escolhas: {} }), { chave: 'filme:1', vozesAdicionais: [{ nome: 'Caio' }] })
  const versoes = [{ id: 'v1', rotulo: 'Delart · 2011' }, { id: 'v2', rotulo: 'UniDub · 2020' }]
  assert.equal(legendaDaVoz({ versoes: ['v2'] }, versoes), 'UniDub · 2020')
  assert.equal(legendaDaVoz({ versoes: [], estudio: 'Delart' }, versoes), 'Delart')
  assert.equal(legendaDaVoz({ versoes: ['v1'] }, [versoes[0]]), 'Vozes adicionais')
})
