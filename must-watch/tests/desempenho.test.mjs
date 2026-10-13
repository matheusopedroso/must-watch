/* Desempenho real: CLS, INP, p75, amostras, envio e o painel do admin (utils/desempenho.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  INTERVALO_ENVIO, MAX_AMOSTRAS, aparelhoDaAmostra, amostraDeCarga, amostraDeVisita, classificar, clsDe,
  formatarMetrica, horaDeEnviar, inpDe, juntarAmostras, painelDeDesempenho, percentil,
} from '@/utils/desempenho'

test('clsDe: a maior janela de deslocamentos, sem os logo depois de um toque', () => {
  assert.equal(clsDe([]), 0)
  // duas janelas: 0,05+0,04 (perto) e depois 0,2 sozinho (mais de 1 s depois)
  assert.equal(clsDe([
    { startTime: 100, value: 0.05 }, { startTime: 600, value: 0.04 },
    { startTime: 3000, value: 0.2 },
  ]), 0.2)
  // a mesma janela não passa de 5 s
  const seguidos = Array.from({ length: 12 }, (_, i) => ({ startTime: i * 800, value: 0.01 }))
  assert.equal(clsDe(seguidos), 0.07)
  assert.equal(clsDe([{ startTime: 10, value: 0.5, hadRecentInput: true }, { startTime: 20, value: 0.01 }]), 0.01)
})

test('inpDe: a pior interação, desconsiderando 1 a cada 50', () => {
  assert.equal(inpDe([]), null)
  assert.equal(inpDe([40, 320, 88]), 320)
  const muitas = [900, ...Array.from({ length: 59 }, () => 100), 400]
  assert.equal(inpDe(muitas), 400) // 61 interações: o pior (900) não conta
})

test('percentil e classificar: p75 pelo posto mais próximo e os limites do Google', () => {
  assert.equal(percentil([1, 2, 3, 4]), 3)
  assert.equal(percentil([10]), 10)
  assert.equal(percentil([]), null)
  assert.equal(classificar('lcp', 2500), 'bom')
  assert.equal(classificar('lcp', 3200), 'melhorar')
  assert.equal(classificar('inp', 501), 'ruim')
  assert.equal(classificar('cls', 0.05), 'bom')
  assert.equal(classificar('lcp', null), null)
  assert.equal(formatarMetrica('lcp', 2430), '2,4 s')
  assert.equal(formatarMetrica('inp', 96.4), '96 ms')
  assert.equal(formatarMetrica('cls', 0.1), '0,10')
  assert.equal(formatarMetrica('fcp', null), '—')
})

test('amostras: compactas, com o build; sem valor, não valem', () => {
  assert.deepEqual(amostraDeCarga({ tela: 'home', versao: '2026-10-13', ttfb: 210.4, fcp: 960, lcp: 2430.6, em: 1 }),
    { k: 'carga', t: 'home', v: '2026-10-13', ttfb: 210, fcp: 960, lcp: 2431, em: 1 })
  assert.deepEqual(amostraDeCarga({ tela: 'home', fcp: 900, em: 1 }), { k: 'carga', t: 'home', v: 'sem versão', fcp: 900, em: 1 })
  assert.equal(amostraDeCarga({ tela: 'home', em: 1 }), null)
  assert.deepEqual(amostraDeVisita({ tela: 'detalhes', versao: 'b', inp: 132.2, cls: 0.04567, em: 2 }),
    { k: 'visita', t: 'detalhes', v: 'b', inp: 132, cls: 0.0457, em: 2 })
  // Safari: sem CLS e sem toque, nada
  assert.equal(amostraDeVisita({ tela: 'busca', em: 2 }), null)
  assert.deepEqual(amostraDeVisita({ tela: 'busca', cls: 0, em: 2 }), { k: 'visita', t: 'busca', v: 'sem versão', cls: 0, em: 2 })
  assert.deepEqual(aparelhoDaAmostra({ largura: 390, rede: '4g', memoria: 4, instalado: true }), { d: 'cel', r: '4g', m: 4, i: true })
  assert.deepEqual(aparelhoDaAmostra({ largura: 1280 }), { d: 'pc', r: null, m: null, i: false })
})

test('fila e envio: teto de amostras (as novas ficam) e ~1 envio por dia', () => {
  let fila = []
  for (let i = 0; i < MAX_AMOSTRAS + 5; i++) fila = juntarAmostras(fila, { em: i })
  assert.equal(fila.length, MAX_AMOSTRAS)
  assert.equal(fila[0].em, 5)
  assert.equal(juntarAmostras(fila, null), fila)
  assert.equal(horaDeEnviar({ fila: [], ultimoEnvio: 0 }), false)
  assert.equal(horaDeEnviar({ fila: [{}], ultimoEnvio: 0, agora: 10 }), true)
  assert.equal(horaDeEnviar({ fila: [{}], ultimoEnvio: 1000, agora: 1000 + INTERVALO_ENVIO - 1 }), false)
  assert.equal(horaDeEnviar({ fila, ultimoEnvio: 1000, agora: 1001 }), true) // cheia: envia antes
})

test('painelDeDesempenho: p75 geral, por aparelho, por tela e por build', () => {
  const carga = (t, lcp, v = '2026-10-13') => ({ k: 'carga', t, v, lcp, fcp: lcp / 2, ttfb: 200 })
  const visita = (t, inp, v = '2026-10-13') => ({ k: 'visita', t, v, inp, cls: 0.02 })
  const docs = [
    { id: 'a', aparelhoId: 'x', aparelho: { d: 'cel' }, amostras: [carga('home', 2000), carga('home', 3000), carga('home', 5000), visita('home', 120), visita('detalhes', 600)] },
    { id: 'b', aparelhoId: 'y', aparelho: { d: 'pc' }, amostras: [carga('home', 1200, '2026-10-10'), visita('busca', 80, '2026-10-10'), { lixo: true }] },
  ]
  const p = painelDeDesempenho(docs, { minimo: 1 })
  assert.equal(p.total, 7)
  assert.equal(p.aparelhos, 2)
  assert.deepEqual(p.geral.lcp, { p75: 3000, n: 4, nota: 'melhorar' })
  assert.deepEqual(p.geral.inp, { p75: 600, n: 3, nota: 'ruim' })
  assert.equal(p.porAparelho.cel.lcp.p75, 5000)
  assert.equal(p.porAparelho.pc.lcp.p75, 1200)
  assert.deepEqual(p.porTela.map((g) => [g.nome, g.n]), [['home', 5], ['detalhes', 1], ['busca', 1]])
  assert.deepEqual(p.porVersao.map((g) => g.nome), ['2026-10-13', '2026-10-10'])
  // só celular, e grupos pequenos de fora
  const cel = painelDeDesempenho(docs, { aparelho: 'cel', minimo: 2 })
  assert.equal(cel.total, 5)
  assert.equal(cel.aparelhos, 1)
  assert.deepEqual(cel.porTela.map((g) => g.nome), ['home'])
  assert.equal(painelDeDesempenho([]).geral.lcp.p75, null)
})

test('regras: desempenho/ só é criado com o formato certo e só o admin lê', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /desempenho/{envioId}'), regras.indexOf('match /estudios/{estudioId}'))
  assert.match(bloco, /allow create: if temAcesso\(\)/)
  assert.match(bloco, /amostras\.size\(\) <= 60/)
  assert.match(bloco, /expiraEm is timestamp/)
  assert.match(bloco, /allow read, delete: if isAdmin\(\);/)
  assert.doesNotMatch(bloco, /allow update/)
})
