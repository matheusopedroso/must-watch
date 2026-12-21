import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { criarAgenda, devidasNoQuarto, quartoDeHora, camposDoAgendamento, GRUPO_PESADO, MEMORIA_EM_FILA } = require('../functions/agenda.js')

// os 14 horários de hoje (functions/*.js)
const HOJE = {
  atoresEmAltaDiario: '30 5 * * *', avisosEspeciais: 'every 15 minutes', bolaoApurar: 'every 30 minutes',
  falecimentosSemanal: '0 8 * * 1', avisosMaratona: '0 * * * *', avisosEpisodios: '0 9 * * *', pendenciasDiario: '45 5 * * *',
  plutoGrade: 'every 3 hours', resumoAdminDiario: '0 6 * * *', saindoDoStreamingSemanal: '10 6 * * 1',
  chegouNoStreamingDiario: '20 6 * * *', vigiarDublanet: '17 * * * *',
}
const agenda = criarAgenda()
for (const [nome, schedule] of Object.entries(HOJE)) agenda.agendar(nome, { schedule, timeZone: 'America/Sao_Paulo' }, async () => nome)
agenda.agendar('copiaSegurancaSemanal', { schedule: 'every sunday 03:30', memory: '2GiB' }, async () => 'copia')
agenda.agendar('reconstruirEstudiosSemanal', { schedule: 'every sunday 04:00', memory: '2GiB' }, async () => 'estudios')

// horário de Brasília (UTC-3, sem horário de verão)
const em = (iso) => new Date(`${iso}-03:00`)
const nomes = (data) => devidasNoQuarto(agenda.leves(), data).map((r) => r.nome).sort()

test('o quarto de hora: hh:00, :15, :30, :45 em Brasília (o atraso do disparo não muda o quarto)', () => {
  assert.deepEqual(quartoDeHora(em('2026-12-21T06:14:59')), { dia: 1, hora: 6, minuto: 0 })
  assert.deepEqual(quartoDeHora(em('2026-12-20T23:46:10')), { dia: 0, hora: 23, minuto: 45 })
})

test('cada formato de horário vira campos de cron', () => {
  assert.deepEqual(camposDoAgendamento('every 15 minutes'), { minutos: '*/15', horas: '*', diasSemana: '*' })
  assert.deepEqual(camposDoAgendamento('every 3 hours'), { minutos: '0', horas: '*/3', diasSemana: '*' })
  assert.deepEqual(camposDoAgendamento('every sunday 03:30'), { minutos: '30', horas: '3', diasSemana: '0' })
  assert.deepEqual(camposDoAgendamento('10 6 * * 1'), { minutos: '10', horas: '6', diasSemana: '1' })
  assert.throws(() => camposDoAgendamento('quando der'))
})

test('segunda 06:00: o resumo, o "saindo" (06:10 cai aqui), a grade (3 h), a maratona, o bolão e os especiais', () => {
  assert.deepEqual(nomes(em('2026-12-21T06:00:05')), ['avisosEspeciais', 'avisosMaratona', 'bolaoApurar', 'plutoGrade', 'resumoAdminDiario', 'saindoDoStreamingSemanal'])
})

test('o "chegou" (06:20) às 06:15; o vigia (:17) no quarto das :15; terça não tem o semanal', () => {
  assert.deepEqual(nomes(em('2026-12-22T06:15:00')), ['avisosEspeciais', 'chegouNoStreamingDiario', 'vigiarDublanet'])
  assert.ok(!nomes(em('2026-12-22T06:00:00')).includes('saindoDoStreamingSemanal'))
})

test('cada rotina roda o número certo de vezes num dia (segunda)', () => {
  const vezes = {}
  for (let q = 0; q < 96; q++) {
    const data = new Date(em('2026-12-21T00:00:00').getTime() + q * 15 * 60000)
    for (const r of devidasNoQuarto(agenda.leves(), data)) vezes[r.nome] = (vezes[r.nome] || 0) + 1
  }
  assert.deepEqual(vezes, {
    avisosEspeciais: 96, bolaoApurar: 48, avisosMaratona: 24, vigiarDublanet: 24, plutoGrade: 8,
    atoresEmAltaDiario: 1, pendenciasDiario: 1, resumoAdminDiario: 1, saindoDoStreamingSemanal: 1,
    chegouNoStreamingDiario: 1, falecimentosSemanal: 1, avisosEpisodios: 1,
  })
})

test('as pesadas (2 GiB) ficam fora do relógio e vão em ordem de horário; todas de domingo', () => {
  assert.equal(GRUPO_PESADO, '2GiB')
  assert.deepEqual(agenda.pesadas().map((r) => r.nome), ['copiaSegurancaSemanal', 'reconstruirEstudiosSemanal'])
  assert.ok(agenda.pesadas().every((r) => camposDoAgendamento(r.opcoes.schedule).diasSemana === '0'))
  assert.ok(!agenda.leves().some((r) => r.opcoes.memory === '2GiB'))
})

test('rodar: em paralelo, isoladas (o erro de uma não para as outras), com o tempo de cada uma', async () => {
  const a = criarAgenda()
  const ordem = []
  a.agendar('lenta', { schedule: 'every 15 minutes' }, async () => { await new Promise((r) => setTimeout(r, 30)); ordem.push('lenta') })
  a.agendar('quebra', { schedule: 'every 15 minutes' }, async () => { throw new Error('caiu') })
  a.agendar('rapida', { schedule: 'every 15 minutes' }, async () => { ordem.push('rapida') })
  const r = await a.rodar(a.leves(), { emParalelo: true })
  assert.deepEqual(ordem, ['rapida', 'lenta'])
  assert.deepEqual(r.map((x) => [x.nome, x.ok]), [['lenta', true], ['quebra', false], ['rapida', true]])
  assert.match(r[1].erro, /caiu/)
  assert.ok(r.every((x) => Number.isFinite(x.ms)))
})

test('memória: as de 512 MiB+ vão em fila (uma por vez) e as leves em paralelo com a fila — cabe em 1 GiB', async () => {
  const a = criarAgenda()
  let agora = 0
  let maximo = 0
  const linha = []
  const media = (nome, ms) => async () => {
    agora++; maximo = Math.max(maximo, agora); linha.push(`+${nome}`)
    await new Promise((r) => setTimeout(r, ms))
    agora--; linha.push(`-${nome}`)
  }
  a.agendar('episodios', { schedule: '0 9 * * *', memory: '512MiB' }, media('episodios', 30))
  a.agendar('pluto', { schedule: 'every 3 hours', memory: '512MiB' }, media('pluto', 10))
  a.agendar('bolao', { schedule: 'every 30 minutes', memory: '512MiB' }, media('bolao', 10))
  const leves = []
  a.agendar('especiais', { schedule: 'every 15 minutes' }, async () => { leves.push(agora) })
  await a.rodar(a.leves(), { emParalelo: true })
  assert.equal(maximo, 1, 'nunca duas de 512 MiB ao mesmo tempo')
  assert.deepEqual(linha, ['+episodios', '-episodios', '+pluto', '-pluto', '+bolao', '-bolao'])
  assert.deepEqual(leves, [1], 'a leve rodou junto com a fila, sem esperar')
  assert.equal(MEMORIA_EM_FILA.has('512MiB'), true)
})

test('segredos: a união, sem repetir', () => {
  const a = criarAgenda()
  const T = { name: 'TMDB_KEY' }
  a.agendar('x', { schedule: '0 * * * *', secrets: [T] }, async () => {})
  a.agendar('y', { schedule: '0 * * * *', secrets: [T, { name: 'DISPARO_GITHUB' }] }, async () => {})
  assert.deepEqual(a.segredos(a.leves()).map((s) => s.name), ['TMDB_KEY', 'DISPARO_GITHUB'])
})

test('nome repetido é erro (cada rotina uma vez só)', () => {
  const a = criarAgenda()
  a.agendar('x', { schedule: '0 * * * *' }, async () => {})
  assert.throws(() => a.agendar('x', { schedule: '0 * * * *' }, async () => {}))
})

test('nenhum módulo de funções cria tarefa no Cloud Scheduler por conta própria (só relogio.js: relógio e domingo)', () => {
  const pasta = new URL('../functions/', import.meta.url)
  const com = readdirSync(pasta).filter((f) => f.endsWith('.js') && /onSchedule\(/.test(readFileSync(new URL(f, pasta), 'utf8')))
  assert.deepEqual(com, ['relogio.js'])
  assert.equal((readFileSync(new URL('relogio.js', pasta), 'utf8').match(/onSchedule\(/g) || []).length, 2)
  // registrado por ÚLTIMO no index.js: os segredos são os das rotinas que os módulos já agendaram
  const index = readFileSync(new URL('index.js', pasta), 'utf8')
  assert.ok(index.trimEnd().endsWith("require('./relogio').registrar(exports, { REGION_OPTIONS, agenda })"))
})
