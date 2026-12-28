/*
 * O apelido do dublador na importação (utils/apelidoDublador.js): ao salvar o "Conhecido como", o apelido passa a
 * apontar para a pessoa em indices/apelidosDublagem (a ficha com "Carlinhos Silveira" cai no Carlos Silveira).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mudancaDeApelido, quemEh } from '@/utils/apelidoDublador'

const carlos = quemEh('1398777', 'Carlos Silveira')
const norm = (t) => String(t || '').trim().toLowerCase()

test('quemEh: o id do TMDB vira número; o local vai em "local"', () => {
  assert.deepEqual(carlos, { id: 1398777, local: null, nome: 'Carlos Silveira' })
  assert.deepEqual(quemEh('mw-fulano-tal', 'Fulano Tal'), { id: null, local: 'mw-fulano-tal', nome: 'Fulano Tal' })
})

test('mudancaDeApelido: novo grava; trocado grava o novo e tira o antigo dele; apagado tira', () => {
  assert.deepEqual(mudancaDeApelido('', 'Carlinhos Silveira', carlos, {}, norm), { salvar: ['carlinhos silveira', carlos], remover: null })
  const atuais = { 'carlinhos': { id: 1398777, nome: 'Carlos Silveira' } }
  assert.deepEqual(mudancaDeApelido('Carlinhos', 'Carlinhos Silveira', carlos, atuais, norm), { salvar: ['carlinhos silveira', carlos], remover: 'carlinhos' })
  assert.deepEqual(mudancaDeApelido('Carlinhos', '', carlos, atuais, norm), { salvar: null, remover: 'carlinhos' })
})

test('mudancaDeApelido: não mexe no apelido de OUTRA pessoa, nem quando nada mudou, nem no próprio nome', () => {
  const deOutro = { 'carlinhos': { id: 5, nome: 'Carlos Outro' } }
  assert.deepEqual(mudancaDeApelido('Carlinhos', '', carlos, deOutro, norm), { salvar: null, remover: null })
  // o apelido já usado por outra pessoa não é tomado (a importação continuaria indo para ela): o admin resolve em Nomes dos dubladores
  assert.deepEqual(mudancaDeApelido('', 'Carlinhos', carlos, deOutro, norm), { salvar: null, remover: null, conflito: 'Carlos Outro' })
  assert.deepEqual(mudancaDeApelido('Carlinhos', 'carlinhos ', carlos, { carlinhos: carlos }, norm), { salvar: null, remover: null })
  // salvo antes de existir a ligação com a importação: salvar de novo, sem mudar, registra
  assert.deepEqual(mudancaDeApelido('Carlinhos', 'Carlinhos', carlos, {}, norm), { salvar: ['carlinhos', carlos], remover: null })
  assert.deepEqual(mudancaDeApelido('', 'Carlos Silveira', carlos, {}, norm), { salvar: null, remover: null })
})
