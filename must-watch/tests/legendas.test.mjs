import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deslocar, escreverTempo, escreverVtt, lerLegenda, lerTempo, srtParaVtt } from '../src/utils/legendas.js'

const SRT = '﻿1\r\n00:00:01,500 --> 00:00:03,000\r\n<font color="#fff">Olá,</font> <i>Hildy</i>.\r\n\r\n2\r\n00:01:02,000 --> 00:01:04,250\r\n{\\an8}Linha um\r\nLinha dois\r\n\r\n3\r\n00:01:10,000 --> 00:01:09,000\r\nTempo invertido\r\n\r\n00:02:00,000 --> 00:02:01,000\r\nSem número\r\n'

test('lerTempo / escreverTempo', () => {
  assert.equal(lerTempo('00:01:02,345'), 62.345)
  assert.equal(lerTempo('01:02.5'), 62.5)
  assert.equal(lerTempo('1:00:00,000'), 3600)
  assert.equal(lerTempo('x'), null)
  assert.equal(escreverTempo(62.345), '00:01:02.345')
  assert.equal(escreverTempo(3725.5), '01:02:05.500')
  assert.equal(escreverTempo(-3), '00:00:00.000')
})

test('lerLegenda: limpa marcas, mantém itálico, pula bloco inválido, aceita sem número', () => {
  const falas = lerLegenda(SRT)
  assert.equal(falas.length, 3)
  assert.deepEqual(falas[0], { inicio: 1.5, fim: 3, texto: 'Olá, <i>Hildy</i>.' })
  assert.equal(falas[1].texto, 'Linha um\nLinha dois')
  assert.equal(falas[2].texto, 'Sem número')
})

test('deslocar: empurra, adianta e descarta o que cai antes do zero', () => {
  const falas = [{ inicio: 1, fim: 2, texto: 'a' }, { inicio: 5, fim: 6, texto: 'b' }]
  assert.deepEqual(deslocar(falas, 2).map((f) => f.inicio), [3, 7])
  assert.deepEqual(deslocar(falas, -3).map((f) => [f.inicio, f.fim]), [[2, 3]])
  assert.deepEqual(deslocar(falas, -1.5).map((f) => [f.inicio, f.fim]), [[0, 0.5], [3.5, 4.5]])
  assert.equal(deslocar(falas, 0), falas)
})

test('srtParaVtt: cabeçalho WEBVTT, tempo com ponto, ida e volta', () => {
  const vtt = srtParaVtt(SRT, 1)
  assert.match(vtt, /^WEBVTT\n\n1\n00:00:02\.500 --> 00:00:04\.000\nOlá, <i>Hildy<\/i>\./)
  assert.deepEqual(lerLegenda(vtt).map((f) => f.texto), lerLegenda(SRT).map((f) => f.texto))
  assert.equal(escreverVtt([]), 'WEBVTT\n\n\n')
})
