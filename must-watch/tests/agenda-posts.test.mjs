import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PADRAO_INICIAL, candidatosDoDia, diasDaSemana, embaralhar, hojeEmBrasilia, instanteDoPost, padraoValido, podeAgendar,
  proximaSemana, resumoDaSemana, segundaDaSemana, somarDias, textosDoTikTok, tipoDoDia,
} from '@/utils/agendaPosts'

test('semana: de segunda a domingo, em qualquer dia dela', () => {
  assert.equal(segundaDaSemana('2026-11-19'), '2026-11-16') // quinta
  assert.equal(segundaDaSemana('2026-11-16'), '2026-11-16') // segunda
  assert.equal(segundaDaSemana('2026-11-22'), '2026-11-16') // domingo
  assert.deepEqual(diasDaSemana('2026-11-30'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01')
})

test('hoje e a próxima semana em Brasília, não no fuso do servidor', () => {
  const quintaTarde = Date.parse('2026-11-20T02:30:00Z') // 23:30 de quinta em Brasília; sexta em UTC
  assert.equal(hojeEmBrasilia(quintaTarde), '2026-11-19')
  assert.equal(proximaSemana(quintaTarde), '2026-11-23')
})

test('padrão: 7 dias (domingo a sábado), tipo desconhecido vira dia sem post', () => {
  assert.deepEqual(padraoValido(null), PADRAO_INICIAL)
  assert.deepEqual(padraoValido([]), PADRAO_INICIAL, 'vazio (nunca salvo): o inicial')
  assert.deepEqual(padraoValido(['app', 'xyz', 'obra', null, null, null, 'dublador']), ['app', null, 'obra', null, null, null, 'dublador'])
  assert.equal(tipoDoDia(PADRAO_INICIAL, '2026-11-23'), 'personagem') // segunda
  assert.equal(tipoDoDia(PADRAO_INICIAL, '2026-11-29'), 'app') // domingo
})

test('horário: o instante com o fuso de Brasília, e só agenda aprovado com folga', () => {
  assert.equal(instanteDoPost('2026-11-23', '19:00'), '2026-11-23T19:00:00-03:00')
  assert.equal(instanteDoPost('2026-11-23', '25:99'), '2026-11-23T19:00:00-03:00', 'horário inválido volta ao padrão')
  const post = { estado: 'aprovado', imagens: ['x.jpg'] }
  const antes = Date.parse('2026-11-23T18:00:00-03:00')
  assert.equal(podeAgendar(post, '2026-11-23', '19:00', antes), true)
  assert.equal(podeAgendar(post, '2026-11-23', '19:00', Date.parse('2026-11-23T18:50:00-03:00')), false, 'menos de 15 min')
  assert.equal(podeAgendar({ ...post, estado: 'rascunho' }, '2026-11-23', '19:00', antes), false)
  assert.equal(podeAgendar({ estado: 'aprovado', imagens: [] }, '2026-11-23', '19:00', antes), false, 'sem imagem')
})

test('candidatos: fora os dos últimos 90 dias e os já escolhidos na semana', () => {
  const c = Array.from({ length: 9 }, (_, i) => ({ id: `v${i}` }))
  const ids = candidatosDoDia(c, { usados: { v0: '2026-10-01', v1: '2026-07-01' }, evitar: new Set(['v2']), dia: '2026-11-23' }).map((x) => x.id)
  assert.ok(!ids.includes('v0'), 'usado há 53 dias')
  assert.ok(ids.includes('v1'), 'usado há mais de 90 dias volta')
  assert.ok(!ids.includes('v2'), 'já está na semana')
  assert.equal(ids.length, 7)
  // o terço de cima (os melhores) vem primeiro, embaralhado; o resto na ordem
  assert.deepEqual(new Set(ids.slice(0, 3)), new Set(['v1', 'v3', 'v4']))
  assert.deepEqual(ids.slice(3), ['v5', 'v6', 'v7', 'v8'])
})

test('embaralhar: a mesma semente dá a mesma ordem; outra semente, outra', () => {
  const l = Array.from({ length: 20 }, (_, i) => i)
  assert.deepEqual(embaralhar(l, '2026-11-23'), embaralhar(l, '2026-11-23'))
  assert.notDeepEqual(embaralhar(l, '2026-11-23'), embaralhar(l, '2026-11-30'))
  assert.deepEqual([...embaralhar(l, 'x')].sort((a, b) => a - b), l)
})

test('textos do TikTok: o título é a primeira linha sem hashtags (até 90); a descrição, a legenda (até 4000)', () => {
  const { titulo, descricao } = textosDoTikTok('🎙️ As vozes de Guilherme Briggs #dublagem\n\n• Buzz\n\n#mustwatch')
  assert.equal(titulo, '🎙️ As vozes de Guilherme Briggs')
  assert.match(descricao, /#mustwatch$/)
  assert.equal(textosDoTikTok('x'.repeat(200)).titulo.length, 90)
  assert.equal(textosDoTikTok('y'.repeat(5000)).descricao.length, 4000)
})

test('resumo da semana por estado', () => {
  assert.deepEqual(resumoDaSemana({ a: { estado: 'aprovado' }, b: { estado: 'aprovado' }, c: { estado: 'agendado' } }),
    { rascunho: 0, aprovado: 2, agendado: 1, publicado: 0, erro: 0, pulado: 0 })
})

test('candidatos: com milhares, só os 10 primeiros se revezam (a ordem de popularidade fica)', async () => {
  const { TOPO_EMBARALHADO } = await import('@/utils/agendaPosts')
  const c = Array.from({ length: 300 }, (_, i) => ({ id: `o${i}` }))
  const ids = candidatosDoDia(c, { dia: '2026-11-23' }).map((x) => x.id)
  assert.deepEqual(new Set(ids.slice(0, TOPO_EMBARALHADO)), new Set(c.slice(0, TOPO_EMBARALHADO).map((x) => x.id)))
  assert.deepEqual(ids.slice(TOPO_EMBARALHADO), c.slice(TOPO_EMBARALHADO).map((x) => x.id))
})

test('candidatos sem sorteio (dubladores): a ordem exata, só sem os usados e os da semana', () => {
  const c = Array.from({ length: 30 }, (_, i) => ({ id: `d${i}` }))
  const ids = candidatosDoDia(c, { dia: '2026-11-23', usados: { d0: '2026-11-01' }, evitar: new Set(['d2']), embaralhar: false }).map((x) => x.id)
  assert.deepEqual(ids, c.map((x) => x.id).filter((id) => id !== 'd0' && id !== 'd2'))
})

test('teste A/B de horário: dias alternados, e o mesmo dia da semana troca de horário a cada semana', async () => {
  const { horarioDoDia, grupoDoDia, horarioBValido, HORARIO_B_PADRAO } = await import('@/utils/agendaPosts')
  const config = { horario: '19:00', horarioB: '12:00' }
  const semana = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
  const horarios = semana.map((d) => horarioDoDia(d, config))
  for (let i = 1; i < horarios.length; i++) assert.notEqual(horarios[i], horarios[i - 1], 'dias seguidos em horários diferentes')
  // a segunda-feira seguinte cai no outro grupo
  assert.notEqual(grupoDoDia('2026-11-30'), grupoDoDia('2026-12-07'))
  // nunca salvo: o teste começa ligado com 12:00; salvo vazio: desligado
  assert.equal(horarioBValido(undefined), HORARIO_B_PADRAO)
  assert.equal(horarioBValido(''), '')
  assert.deepEqual(semana.map((d) => horarioDoDia(d, { horario: '19:00', horarioB: '' })), Array(7).fill('19:00'))
  // B igual ao A: sem teste
  assert.deepEqual(semana.map((d) => horarioDoDia(d, { horario: '12:00' })), Array(7).fill('12:00'))
})
