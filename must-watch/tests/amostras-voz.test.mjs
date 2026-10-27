/* Amostras de voz do dublador (utils/amostrasVoz.js e functions/amostrasVoz.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  MAX_AMOSTRAS, amostraDoFormulario, formatarTempo, inicioDoLink, limparAmostras, segundosDe, soSomou, trechoDaAmostra, urlDoPlayer,
} from '@/utils/amostrasVoz'

const require = createRequire(import.meta.url)
const { conferirEditor, ID_PESSOA } = require('../functions/amostrasVoz.js')
const V = 'dQw4w9WgXcQ'

test('tempos: 1:30, 90, 1m30s, 1:02:03', () => {
  assert.deepEqual(['1:30', '90', '90s', '1m30s', '1:02:03', '1h', '', 'abc'].map(segundosDe), [90, 90, 90, 90, 3723, 3600, null, null])
  assert.equal(inicioDoLink(`https://youtu.be/${V}?t=95`), 95)
  assert.equal(inicioDoLink(`https://www.youtube.com/watch?v=${V}&t=1m5s`), 65)
  assert.equal(inicioDoLink(`https://www.youtube.com/watch?v=${V}`), null)
  assert.deepEqual([formatarTempo(75), formatarTempo(3725)], ['1:15', '1:02:05'])
})

test('formulário: o início do link vale com o campo vazio; fim antes do início ou longo demais some', () => {
  assert.deepEqual(amostraDoFormulario({ link: `https://youtu.be/${V}?t=30`, legenda: '  Goku  ' }), { v: V, i: 30, f: null, t: 'Goku' })
  assert.deepEqual(amostraDoFormulario({ link: V, inicio: '1:00', fim: '1:20' }), { v: V, i: 60, f: 80, t: '' })
  assert.equal(amostraDoFormulario({ link: V, inicio: '1:00', fim: '0:30' }).f, null)
  assert.equal(amostraDoFormulario({ link: V, inicio: '0', fim: '10:00' }).f, null, 'mais de 5 minutos')
  assert.equal(amostraDoFormulario({ link: 'https://vimeo.com/123' }), null)
})

test('lista: sem repetir (vídeo + início) e no máximo 10', () => {
  const muitas = Array.from({ length: 15 }, (_, n) => ({ v: V, i: n }))
  assert.equal(limparAmostras([...muitas, { v: V, i: 0, t: 'repetida' }]).length, MAX_AMOSTRAS)
  assert.deepEqual(limparAmostras([{ v: 'curto' }, null, { v: V }]), [{ v: V, i: 0, f: null, t: '' }])
})

test('player e trecho', () => {
  assert.equal(urlDoPlayer({ v: V, i: 60, f: 80 }), `https://www.youtube-nocookie.com/embed/${V}?start=60&end=80&autoplay=1&rel=0&modestbranding=1&playsinline=1`)
  assert.equal(trechoDaAmostra({ v: V, i: 60, f: 80 }), '1:00 – 1:20')
  assert.equal(trechoDaAmostra({ v: V, i: 5, f: null }), 'a partir de 0:05')
})

test('o editor só soma (até 3 por vez); o admin passa direto pelo servidor', () => {
  const antes = [{ v: V, i: 0, t: 'A' }]
  assert.equal(soSomou(antes, [{ v: V, i: 0, t: 'outra legenda' }, { v: V, i: 9 }]), true)
  assert.equal(soSomou(antes, [{ v: V, i: 9 }]), false)
  assert.equal(conferirEditor(limparAmostras(antes), limparAmostras([...antes, { v: V, i: 9 }])), null)
  assert.match(conferirEditor(limparAmostras(antes), []), /Só o admin/)
  const quatro = [...antes, ...[1, 2, 3, 4].map((i) => ({ v: V, i }))]
  assert.match(conferirEditor(limparAmostras(antes), limparAmostras(quatro)), /No máximo 3/)
  assert.ok(ID_PESSOA.test('7339') && ID_PESSOA.test('mw-wendel-bezerra') && !ID_PESSOA.test('../x'))
})
