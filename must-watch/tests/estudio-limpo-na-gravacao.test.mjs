/* Estúdio sem o lixo do modelo da wiki, já na gravação (21/12/2026: dezenas no índice) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { limparNomeEstudio, semLixoDeModelo } from '@/utils/nomeEstudio'
import { normalizarFicha } from '@/utils/fichaDublagem'

test('o resto do modelo da wiki sai do nome (casos reais do índice)', () => {
  assert.equal(semLixoDeModelo('Delart|direção_de_dublagem=Peterson Adriano|direção_musical='), 'Delart')
  assert.equal(semLixoDeModelo('Álamo}}A Cidade do Ouro Perdido é um filme norte-americano d'), 'Álamo')
  assert.equal(semLixoDeModelo('Som de Vera Cruz}}'), 'Som de Vera Cruz')
  assert.equal(semLixoDeModelo('Double Sound? - 3ª'), 'Double Sound - 3ª')
  assert.equal(semLixoDeModelo('AIC - redublagem: 1ª-2ª'), 'AIC - redublagem: 1ª-2ª') // a nota depois do " - " fica
  assert.equal(semLixoDeModelo('Voice Brazil / Gigavoxx'), 'Voice Brazil / Gigavoxx')
  assert.equal(semLixoDeModelo('  '), null)
})

test('limparNomeEstudio (o de exibir) também não cola o texto que vinha depois do "}}"', () => {
  assert.equal(limparNomeEstudio('Álamo}}A Cidade do Ouro Perdido é um filme'), 'Álamo')
})

test('a ficha gravada já sai com o estúdio limpo', () => {
  const ficha = normalizarFicha({ versoes: [{ estudio: 'Herbert Richers|estúdio_de_dublagem_2=Cinevídeo|direção_de_d', direcao: 'Fulano' }] })
  assert.equal(ficha.versoes[0].estudio, 'Herbert Richers')
})

test('o servidor (functions/vinculos.js) limpa igual ao app: o mesmo slug de estúdio', async () => {
  const { createRequire } = await import('node:module')
  const servidor = createRequire(import.meta.url)('../functions/vinculos.js')
  for (const nome of ['Delart|direção_de_dublagem=X', 'Álamo}}A Cidade do Ouro', 'Double Sound?', 'Double Sound? - 3ª', '?', '?-SP', 'Álamo - SP',
    'Tecniart 4ª Temporada', 'Dubbing Company (1ª-4ª)', '[[Megassom]]', 'VTI }}', 'Herbert Richers', 'AIC - redublagem: 1ª-2ª']) {
    assert.equal(servidor.limparNomeEstudio(nome), limparNomeEstudio(nome), nome)
  }
})
