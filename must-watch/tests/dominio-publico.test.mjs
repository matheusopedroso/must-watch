import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACERVO, ANO_LIMITE_BR, embedDoArchive, entradaValida, filmeDoAcervo, ordemDoDia, videoDoAcervo,
} from '../src/utils/dominioPublico.js'

test('limite no Brasil: 70 anos contados do ano seguinte ao lançamento', () => {
  assert.equal(ANO_LIMITE_BR(2026), 1955)
  assert.equal(ANO_LIMITE_BR(2027), 1956)
})

test('acervo: toda entrada dentro da regra e sem repetir filme nem vídeo', () => {
  for (const f of ACERVO) assert.ok(entradaValida(f, 2026), JSON.stringify(f))
  assert.equal(new Set(ACERVO.map((f) => f.tmdb)).size, ACERVO.length)
  assert.equal(new Set(ACERVO.map((f) => f.archive)).size, ACERVO.length)
})

test('entradaValida: barra lançamento recente, id torto e identificador estranho', () => {
  assert.ok(entradaValida({ tmdb: 653, archive: 'nosferatu_1922', ano: 1922 }, 2026))
  assert.equal(entradaValida({ tmdb: 653, archive: 'x', ano: 1968 }, 2026), false)
  assert.equal(entradaValida({ tmdb: '653', archive: 'x', ano: 1922 }, 2026), false)
  assert.equal(entradaValida({ tmdb: 653, archive: 'x/../y', ano: 1922 }, 2026), false)
})

test('filmeDoAcervo acha pela chave do app', () => {
  const mapa = new Map([['filme:653', { tmdb: 653, archive: 'nosferatu_1922', ano: 1922 }]])
  assert.equal(filmeDoAcervo('filme:653', mapa).archive, 'nosferatu_1922')
  assert.equal(filmeDoAcervo('serie:653', mapa), null)
  assert.equal(filmeDoAcervo(undefined, mapa), null)
})

test('videoDoAcervo: o player do Archive, com o rótulo', () => {
  const v = videoDoAcervo({ tmdb: 653, archive: 'nosferatu_1922', ano: 1922 }, 'Nosferatu')
  assert.equal(v.embed, 'https://archive.org/embed/nosferatu_1922')
  assert.equal(v.embed, embedDoArchive('nosferatu_1922'))
  assert.equal(v.nome, 'Nosferatu')
  assert.equal(v.chave, 'archive:nosferatu_1922')
  assert.match(v.rotulo, /^Domínio público · 1922/)
})

test('com .mp4: toca no <video> do app; legendado só com a entrada do índice', () => {
  const f = { tmdb: 3085, archive: 'HisGirlFriday', ano: 1940, video: 'Filme [HD].mp4' }
  const v = videoDoAcervo(f, 'Jejum de Amor', { atraso: 1.5, versao: 1 })
  assert.equal(v.embed, 'https://archive.org/embed/HisGirlFriday') // reserva, se o .mp4 não tocar
  assert.equal(v.video, 'https://archive.org/download/HisGirlFriday/Filme%20%5BHD%5D.mp4')
  assert.equal(v.legenda, '') // o .vtt chega depois (useClassicos)
  assert.equal(v.atraso, 1.5)
  assert.match(v.rotulo, /legendado/)
  const semLegenda = videoDoAcervo(f, 'Jejum de Amor')
  assert.ok(semLegenda.video)
  assert.equal(semLegenda.atraso, 0)
  assert.doesNotMatch(semLegenda.rotulo, /legendado/)
  // sem o .mp4: player do Archive, e legenda não vale (o iframe não aceita)
  const semVideo = videoDoAcervo({ tmdb: 1, archive: 'x', ano: 1920 }, 'X', { atraso: 2 })
  assert.equal(semVideo.video, undefined)
  assert.ok(semVideo.embed)
  assert.doesNotMatch(semVideo.rotulo, /legendado/)
  assert.equal(entradaValida({ ...f, video: 'x.avi' }, 2026), false)
})

test('ordemDoDia: gira por dia, mesma ordem no mesmo dia, vistos no fim', () => {
  const acervo = [1, 2, 3, 4].map((tmdb) => ({ tmdb, archive: `a${tmdb}`, ano: 1920 }))
  const dia = new Date(2026, 9, 20)
  const a = ordemDoDia(acervo, { dia }).map((f) => f.tmdb)
  assert.deepEqual(ordemDoDia(acervo, { dia }).map((f) => f.tmdb), a)
  assert.equal(new Set(a).size, 4)
  const amanha = ordemDoDia(acervo, { dia: new Date(2026, 9, 21) }).map((f) => f.tmdb)
  assert.notDeepEqual(amanha, a)
  const comVisto = ordemDoDia(acervo, { dia, jaVisto: (k) => k === `filme:${a[0]}` }).map((f) => f.tmdb)
  assert.equal(comVisto.at(-1), a[0])
  assert.deepEqual(ordemDoDia([], { dia }), [])
})
