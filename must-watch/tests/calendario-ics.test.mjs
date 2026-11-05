/* O calendário de estreias (functions/calendario.js): rota, o que entra, os eventos e o texto do .ics */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  lerRota, tokenValido, novoToken, urlDoToken, alvosDoAcompanhamento, temporadasParaPedir,
  eventosDaSerie, estreiaDoFilme, eventoDoFilme, montarIcs, janela, dobrar,
} = require('../functions/calendario.js')

const TOKEN = 'b'.repeat(32)
const LIMITES = { de: '2026-10-22', ate: '2027-12-10' }

test('token e rota', () => {
  const t = novoToken()
  assert.ok(tokenValido(t))
  assert.equal(lerRota(`/calendario/${TOKEN}.ics`), TOKEN)
  assert.equal(lerRota(`/${TOKEN}.ics`), TOKEN) // o Hosting às vezes já tira o /calendario
  assert.equal(lerRota(`/calendario/${TOKEN}`), null)
  assert.equal(lerRota('/calendario/curto.ics'), null)
  assert.equal(lerRota(`/calendario/${TOKEN}.ics/mais`), null)
  assert.equal(urlDoToken(TOKEN), `https://mustwatch.com.br/calendario/${TOKEN}.ics`)
})

test('o que entra: série inteira vence a temporada, pausada e dublador ficam de fora', () => {
  const alvos = alvosDoAcompanhamento({
    acompanhando: {
      'serie:1': { tipo: 'serie', id: 1, titulo: 'A', em: 3 },
      'serie:1:t2': { tipo: 'temporada', id: 1, temporada: 2, titulo: 'A', em: 4 },
      'serie:2:t3': { tipo: 'temporada', id: 2, temporada: 3, titulo: 'B', em: 2 },
      'serie:2:t4': { tipo: 'temporada', id: 2, temporada: 4, titulo: 'B', em: 1 },
      'serie:9': { tipo: 'serie', id: 9, titulo: 'Pausada', em: 5 },
      'filme:7': { tipo: 'filme', id: 7, titulo: 'Filme', em: 1 },
      'dublador:5': { tipo: 'dublador', id: '5', nome: 'Voz' },
    },
    pausadas: { 'serie:9': { id: 9 } },
  })
  assert.deepEqual(alvos.series.find((s) => s.id === 1).temporadas, null)
  assert.deepEqual(alvos.series.find((s) => s.id === 2).temporadas.sort(), [3, 4])
  assert.equal(alvos.series.some((s) => s.id === 9), false)
  assert.deepEqual(alvos.filmes, [{ id: 7, titulo: 'Filme' }])
  assert.deepEqual(alvosDoAcompanhamento(undefined), { series: [], filmes: [] })
})

test('as temporadas a pedir: a no ar e as seguintes, sem os especiais', () => {
  const tv = { seasons: [0, 1, 2, 3, 4, 5].map((n) => ({ season_number: n })), last_episode_to_air: { season_number: 3 } }
  assert.deepEqual(temporadasParaPedir({ temporadas: null }, tv), [3, 4, 5])
  assert.deepEqual(temporadasParaPedir({ temporadas: [2, 9] }, tv), [2])
  assert.deepEqual(temporadasParaPedir({ temporadas: null }, { seasons: [{ season_number: 0 }, { season_number: 1 }] }), [1])
})

test('episódios viram eventos dentro da janela, com o link da página', () => {
  const eventos = eventosDaSerie({ id: 1399, titulo: 'Série' }, [{
    season_number: 2,
    episodes: [
      { season_number: 2, episode_number: 1, name: 'O Começo', air_date: '2026-11-10' },
      { season_number: 2, episode_number: 2, name: 'Episódio 2', air_date: '2026-11-17' },
      { season_number: 2, episode_number: 3, name: 'Sem data', air_date: null },
      { season_number: 2, episode_number: 4, name: 'Antigo', air_date: '2020-01-01' },
    ],
  }], LIMITES)
  assert.equal(eventos.length, 2)
  assert.equal(eventos[0].titulo, 'Série · T2E1 · O Começo')
  assert.equal(eventos[1].titulo, 'Série · T2E2') // nome genérico não repete
  // com o nome em inglês da mesma consulta, ele entra no lugar do "Episódio 2"
  const comIngles = eventosDaSerie({ id: 1, titulo: 'S' }, [{
    season_number: 2, episodes: [{ season_number: 2, episode_number: 2, name: 'Episódio 2', air_date: '2026-11-17' }],
  }], LIMITES, { '2:2': 'The Return' })
  assert.equal(comIngles[0].titulo, 'S · T2E2 · The Return')
  assert.equal(eventos[0].url, 'https://mustwatch.com.br/episodio/1399/2/1')
  assert.match(eventos[0].descricao, /Estreia da temporada 2/)
})

test('filme: a estreia no Brasil antes da mundial', () => {
  const d = {
    title: 'Filme', release_date: '2026-12-01',
    release_dates: { results: [{ iso_3166_1: 'BR', release_dates: [{ type: 1, release_date: '2026-11-01T00:00:00.000Z' }, { type: 3, release_date: '2026-12-18T00:00:00.000Z' }] }] },
  }
  assert.deepEqual(estreiaDoFilme(d), { data: '2026-12-18', onde: 'cinema' })
  assert.deepEqual(estreiaDoFilme({ release_date: '2026-12-01' }), { data: '2026-12-01', onde: null })
  const e = eventoDoFilme({ id: 7, titulo: 'X' }, d, LIMITES)
  assert.equal(e.titulo, 'Estreia: Filme')
  assert.match(e.descricao, /nos cinemas/)
  assert.equal(eventoDoFilme({ id: 7 }, { release_date: '2030-01-01' }, LIMITES), null)
})

test('o .ics: dia inteiro, texto escapado, linhas de até 75 bytes, CRLF', () => {
  const ics = montarIcs([{
    uid: 'mw-1@mustwatch.com.br', data: '2026-12-31', titulo: 'Série, a; volta', descricao: 'Linha 1', url: 'https://mustwatch.com.br/x',
  }], { agora: Date.parse('2026-11-05T12:00:00Z') })
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/)
  assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/) // vira o ano
  assert.ok(ics.includes('SUMMARY:Série\\, a\\; volta\r\n'))
  assert.match(ics, /DESCRIPTION:Linha 1\\nhttps:/)
  assert.match(ics, /DTSTAMP:20261105T120000Z/)
  for (const linha of ics.split('\r\n')) assert.ok(Buffer.byteLength(linha) <= 75, linha)
  // a dobra não parte um acento ao meio e a continuação começa com espaço
  const longa = dobrar(`SUMMARY:${'é'.repeat(60)}`)
  assert.ok(longa.split('\r\n').slice(1).every((l) => l.startsWith(' ')))
  assert.equal(longa.replace(/\r\n /g, ''), `SUMMARY:${'é'.repeat(60)}`)
})

test('a janela: duas semanas para trás, pouco mais de um ano para frente', () => {
  assert.deepEqual(janela(Date.parse('2026-11-05T12:00:00Z')), { de: '2026-10-22', ate: '2027-12-10' })
})

test('os links de assinar (app)', async () => {
  const { linkWebcal, linkGoogleAgenda } = await import('../src/utils/calendarioLink.js')
  const url = `https://mustwatch.com.br/calendario/${TOKEN}.ics`
  assert.equal(linkWebcal(url), `webcal://mustwatch.com.br/calendario/${TOKEN}.ics`)
  assert.equal(linkGoogleAgenda(url), `https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fmustwatch.com.br%2Fcalendario%2F${TOKEN}.ics`)
  assert.equal(linkWebcal(null), '')
})
