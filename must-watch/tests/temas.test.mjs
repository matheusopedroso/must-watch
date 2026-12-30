/* Os temas do momento (utils/temas.js): calendário, ajuste do admin, cores e o que vai no <html> */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  OSCAR, TEMAS, ajusteValendo, aplicarTema, resumoDoTema, temaDoCalendario, temaDoMomento, temaPorId, temasAnimados, temasLigados,
  variaveisDoTema,
} from '@/utils/temas'

const dia = (texto, hora = 12) => { const [a, m, d] = texto.split('-').map(Number); return new Date(a, m - 1, d, hora).getTime() }
const id = (t) => t?.id ?? null

test('calendário: Halloween, Natal e a temporada do Oscar, com as bordas inclusive', () => {
  assert.equal(id(temaDoCalendario(dia('2026-10-19'))), null)
  assert.equal(id(temaDoCalendario(dia('2026-10-20', 0))), 'halloween')
  assert.equal(id(temaDoCalendario(dia('2026-10-31'))), 'halloween')
  assert.equal(id(temaDoCalendario(dia('2026-11-02', 23))), 'halloween')
  assert.equal(id(temaDoCalendario(dia('2026-11-03'))), null)
  assert.equal(id(temaDoCalendario(dia('2026-12-01'))), 'natal')
  assert.equal(id(temaDoCalendario(dia('2026-12-25', 23))), 'natal')
  assert.equal(id(temaDoCalendario(dia('2026-12-26'))), null)
  // Oscar 2027: dos indicados (21/01) ao dia seguinte da cerimônia (14/03)
  assert.equal(OSCAR[2027].indicados, '2027-01-21')
  assert.equal(id(temaDoCalendario(dia('2027-01-20'))), null)
  assert.equal(id(temaDoCalendario(dia('2027-01-21'))), 'oscar')
  assert.equal(id(temaDoCalendario(dia('2027-03-15'))), 'oscar')
  assert.equal(id(temaDoCalendario(dia('2027-03-16'))), null)
  // ano sem as datas do Oscar na tabela: sem tema (e sem erro)
  assert.equal(id(temaDoCalendario(dia('2031-02-10'))), null)
})

test('ajuste do admin: liga ou desliga até o dia escolhido; depois, volta o calendário', () => {
  const hoje = dia('2026-11-10')
  assert.equal(id(temaDoMomento(hoje, { modo: 'forcar', tema: 'natal', ate: '2026-11-30' })), 'natal')
  assert.equal(id(temaDoMomento(dia('2026-12-01'), { modo: 'forcar', tema: 'oscar', ate: '2026-11-30' })), 'natal') // venceu
  assert.equal(temaDoMomento(dia('2026-12-10'), { modo: 'desligado', ate: '2026-12-15' }), null)
  assert.equal(id(temaDoMomento(dia('2026-12-16'), { modo: 'desligado', ate: '2026-12-15' })), 'natal')
  // automático, modo estranho ou tema que não existe: o calendário
  for (const ajuste of [null, { modo: 'auto' }, { modo: 'qualquer' }, { modo: 'forcar', tema: 'carnaval', ate: '2099-01-01' }]) {
    assert.equal(ajusteValendo(ajuste, hoje), null)
    assert.equal(id(temaDoMomento(dia('2026-12-10'), ajuste)), 'natal')
  }
  assert.match(resumoDoTema(dia('2026-12-10')), /^Natal até 25\/12 \(calendário\)$/)
  assert.match(resumoDoTema(hoje, { modo: 'forcar', tema: 'natal', ate: '2026-11-30' }), /Natal, ligado pelo admin até 30\/11/)
  assert.match(resumoDoTema(hoje), /Nenhum tema agora/)
})

test('o tom de cada tema: fundo escuro e o texto apagado legível em cima dele', () => {
  const canal = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4)
  const luz = ([r, g, b]) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
  const doHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  for (const t of TEMAS) {
    const v = variaveisDoTema(t)
    for (const nome of ['--ink-rgb', '--ink-2-rgb', '--vidro-rgb', '--veu-rgb']) assert.match(v[nome], /^\d{1,3}, \d{1,3}, \d{1,3}$/, `${t.id} ${nome}`)
    const fundo = luz(t.tom.ink.split(',').map(Number))
    assert.ok(fundo < 0.02, `${t.id}: o fundo continua escuro`)
    const muted = luz(doHex(t.tom.muted))
    assert.ok((muted + 0.05) / (fundo + 0.05) >= 4.5, `${t.id}: texto apagado com contraste`)
    assert.ok(['abobora', 'gorro', 'estrela'].includes(t.enfeite), t.id)
  }
})

test('cores dos temas: texto escuro em cima com contraste de 4.5:1 ou mais (como as de Aparência)', () => {
  const canal = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4)
  const luz = ([r, g, b]) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
  const doHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  for (const t of TEMAS) {
    const fundo = luz(t.destaque.rgb.split(',').map(Number))
    const texto = luz(doHex(t.destaque.sobre))
    assert.ok((Math.max(fundo, texto) + 0.05) / (Math.min(fundo, texto) + 0.05) >= 4.5, t.id)
    assert.ok((fundo + 0.05) / 0.05 >= 4.5, `${t.id}: preto em cima`)
    assert.match(t.luz, /^\d{1,3}, \d{1,3}, \d{1,3}$/)
  }
  assert.equal(temaPorId('nada'), null)
})

test('a escolha da pessoa e o <html>', () => {
  assert.equal(temasLigados({}), true)
  assert.equal(temasLigados({ temas: true }), true)
  assert.equal(temasLigados({ temas: false }), false)
  assert.equal(temasAnimados({}), true)
  assert.equal(temasAnimados({ temasAnimados: false }), false)
  const raiz = { dataset: {}, estilos: {}, style: { setProperty(k, v) { raiz.estilos[k] = v }, removeProperty(k) { delete raiz.estilos[k] } } }
  aplicarTema(temaPorId('natal'), raiz)
  assert.equal(raiz.dataset.tema, 'natal')
  assert.equal(raiz.estilos['--luz-2-rgb'], temaPorId('natal').luz)
  // o tom do app inteiro: o grafite, os vidros, o véu e o texto apagado
  assert.equal(raiz.estilos['--ink-rgb'], temaPorId('natal').tom.ink)
  assert.equal(raiz.estilos['--muted'], temaPorId('natal').tom.muted)
  aplicarTema(null, raiz)
  assert.equal(raiz.dataset.tema, undefined)
  assert.deepEqual(raiz.estilos, {}) // tudo volta para o _variaveis.scss
})

test('regras: o tema é público para ler (o visitante também vê) e só o admin grava', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /indices/{indiceId}'))
  assert.match(bloco.slice(0, 900), /'legendas', 'tema'(, '[a-zA-Z]+')*\]/)
  assert.match(bloco.slice(0, 900), /allow write: if isAdmin\(\)/)
})
