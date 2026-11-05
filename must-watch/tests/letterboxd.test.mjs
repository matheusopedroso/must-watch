/* Importar do Letterboxd: juntar os CSVs, nota, data, escolher no TMDB, virar histórico (utils/letterboxd.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_QUERO_VER, completarExistente, csvQueInteressa, dataDoLetterboxd, entradaQueroVer, escolherFilme,
  filmesDoLetterboxd, filmesDosCsvs, itemImportado, normalizarTitulo, notaParaEstrelas, separarCsvs, tipoDoCsv,
  watchlistDoLetterboxd,
} from '@/utils/letterboxd'

const dia = (t) => dataDoLetterboxd(t)

test('csvQueInteressa: os quatro CSVs, fora das pastas de apagados/curtidos', () => {
  assert.ok(csvQueInteressa('watched.csv'))
  assert.ok(csvQueInteressa('Diary.csv'))
  assert.ok(csvQueInteressa('letterboxd-fulano-2026/ratings.csv'))
  assert.ok(!csvQueInteressa('deleted/watched.csv'))
  assert.ok(!csvQueInteressa('likes/films.csv'))
  assert.ok(!csvQueInteressa('orphaned/diary.csv'))
  assert.ok(csvQueInteressa('watchlist.csv'))
  assert.ok(!csvQueInteressa('profile.csv'))
})

test('data e nota', () => {
  assert.equal(new Date(dia('2023-07-14')).getDate(), 14)
  assert.equal(new Date(dia('2023-07-14')).getHours(), 12)
  assert.equal(dia(''), null)
  assert.equal(dia('2023-07'), null)
  assert.equal(notaParaEstrelas('4.5'), 5)
  assert.equal(notaParaEstrelas('3.5'), 4)
  assert.equal(notaParaEstrelas('0.5'), 1)
  assert.equal(notaParaEstrelas('3'), 3)
  assert.equal(notaParaEstrelas(''), null)
  assert.equal(notaParaEstrelas('0'), null)
})

test('normalizarTitulo: sem acento, pontuação e com & = and', () => {
  assert.equal(normalizarTitulo('Amélie'), 'amelie')
  assert.equal(normalizarTitulo('Mr. & Mrs. Smith'), 'mr and mrs smith')
  assert.equal(normalizarTitulo('  Se7en!  '), 'se7en')
})

test('filmesDoLetterboxd: junta por nome + ano; data do diário; nota de ratings', () => {
  const filmes = filmesDoLetterboxd({
    watched: [
      { Date: '2020-01-05', Name: 'Alien', Year: '1979' },
      { Date: '2021-03-01', Name: 'Heat', Year: '1995' },
      { Date: '2022-01-01', Name: 'Alien', Year: '1979' }, // repetido: fica a data maior
      { Date: '2022-01-01', Name: '', Year: '' },          // linha vazia: ignorada
    ],
    ratings: [{ Date: '2020-01-06', Name: 'Alien', Year: '1979', Rating: '4.5' }],
    diary: [
      { Date: '2023-02-10', Name: 'Heat', Year: '1995', Rating: '3', 'Watched Date': '2023-02-09' },
      { Date: '2019-01-01', Name: 'Heat', Year: '1995', Rating: '5', 'Watched Date': '2018-12-31' }, // mais antiga: não manda
      { Date: '2024-05-01', Name: 'Paris, Texas', Year: '1984', Rating: '', 'Watched Date': '2024-04-30' },
    ],
  })
  const por = Object.fromEntries(filmes.map((f) => [f.nome, f]))
  assert.equal(filmes.length, 3)
  assert.deepEqual(por.Alien, { nome: 'Alien', ano: 1979, nota: 5, quando: dia('2022-01-01'), vezes: [] })
  assert.deepEqual(por.Heat, { nome: 'Heat', ano: 1995, nota: 3, quando: dia('2023-02-09'), vezes: [dia('2018-12-31'), dia('2023-02-09')] })
  assert.deepEqual(por['Paris, Texas'], { nome: 'Paris, Texas', ano: 1984, nota: null, quando: dia('2024-04-30'), vezes: [dia('2024-04-30')] })
})

test('filmesDosCsvs: pelo nome do arquivo do ZIP ou, solto, pelo cabeçalho', () => {
  assert.equal(tipoDoCsv([{ Name: 'x', 'Watched Date': '' }]), 'diary')
  assert.equal(tipoDoCsv([{ Name: 'x', Rating: '' }]), 'ratings')
  assert.equal(tipoDoCsv([{ Name: 'x' }]), 'watched')
  assert.equal(tipoDoCsv([{ Outra: 'x' }]), null)
  const filmes = filmesDosCsvs(new Map([
    ['pasta/watched.csv', 'Date,Name,Year,Letterboxd URI\n2020-01-01,Alien,1979,https://boxd.it/a'],
    ['minhas-notas.csv', 'Date,Name,Year,Letterboxd URI,Rating\n2020-01-01,Alien,1979,https://boxd.it/a,2'],
    ['outra-coisa.csv', 'Username\nfulano'],
  ]))
  assert.deepEqual(filmes, [{ nome: 'Alien', ano: 1979, nota: 2, quando: dia('2020-01-01'), vezes: [] }])
})

test('escolherFilme: com ano, o mesmo nome ou o primeiro; sem ano, só nome igual e ano perto', () => {
  const m = (id, titulo, ano, tituloOriginal = titulo) => ({ id, titulo, tituloOriginal, ano: String(ano) })
  // "Parasite" acha "Parasita" (pt) / "기생충" (original): com o ano, fica o primeiro
  assert.equal(escolherFilme([m(1, 'Parasita', 2019, '기생충'), m(2, 'Outro', 2019)], [], 'Parasite', 2019).id, 1)
  assert.equal(escolherFilme([m(1, 'Cópia', 1979), m(2, 'Alien, o 8º Passageiro', 1979, 'Alien')], [], 'Alien', 1979).id, 2)
  assert.equal(escolherFilme([], [m(3, 'Heat', 1996)], 'Heat', 1995).id, 3)
  assert.equal(escolherFilme([], [m(3, 'Heat', 1999)], 'Heat', 1995), null)
  assert.equal(escolherFilme([], [m(4, 'Outro Nome', 1995)], 'Heat', 1995), null)
  assert.equal(escolherFilme([], [m(5, 'Heat', 2010)], 'Heat', null).id, 5)
  assert.equal(escolherFilme([], [], 'Nada', 2000), null)
})

test('itemImportado: no formato do Trakt (já tinha visto, data em ultimaAssistidaEm)', () => {
  const midia = { chave: 'filme:348', tipo: 'filme', id: 348, titulo: 'Alien', ano: '1979', poster: '/p.jpg', fundo: '/f.jpg', generos: [] }
  const item = itemImportado({ nome: 'Alien', ano: 1979, nota: 5, quando: 1000 }, midia, 5000)
  assert.equal(item.chave, 'filme:348')
  assert.equal(item.visto, 'antes')
  assert.equal(item.quando, null)
  assert.equal(item.notaUsuario, 5)
  assert.equal(item.origem, 'letterboxd')
  assert.equal(item.ultimaAssistidaEm, 1000)
  assert.equal(item.adicionado, 1000)
  assert.equal(item.atualizadoEm, 5000)
  const semData = itemImportado({ nome: 'X', nota: null, quando: null }, midia, 5000)
  assert.equal(semData.adicionado, 5000)
  assert.equal(semData.ultimaAssistidaEm, null)
})

test('completarExistente: só o que falta; a nota do app fica', () => {
  const filme = { nota: 4, quando: 1000 }
  assert.equal(completarExistente({ chave: 'a', notaUsuario: 3, ultimaAssistidaEm: 50 }, filme, 9), null)
  assert.deepEqual(completarExistente({ chave: 'a', notaUsuario: null, ultimaAssistidaEm: 50 }, filme, 9),
    { chave: 'a', notaUsuario: 4, ultimaAssistidaEm: 50, atualizadoEm: 9 })
  assert.deepEqual(completarExistente({ chave: 'a', notaUsuario: 2, quando: null }, filme, 9),
    { chave: 'a', notaUsuario: 2, quando: null, ultimaAssistidaEm: 1000, atualizadoEm: 9 })
  assert.equal(completarExistente({ chave: 'a', notaUsuario: 2, quando: 77 }, filme, 9), null) // visto pelo app: tem data
  assert.equal(completarExistente({ chave: 'a', notaUsuario: null }, { nota: null, quando: null }, 9), null)
})

test('separarCsvs: watchlist só pelo nome do arquivo (o cabeçalho é igual ao do watched)', () => {
  const cab = 'Date,Name,Year,Letterboxd URI\n'
  const partes = separarCsvs(new Map([
    ['watchlist.csv', cab + '2024-01-01,Dune,2021,u'],
    ['minha-lista.csv', cab + '2024-01-01,Heat,1995,u'],
  ]))
  assert.deepEqual(partes.watchlist.map((l) => l.Name), ['Dune'])
  assert.deepEqual(partes.watched.map((l) => l.Name), ['Heat'])
})

test('watchlistDoLetterboxd: sem os já vistos e repetidos, do mais novo para o mais velho', () => {
  const vistos = [{ nome: 'Heat', ano: 1995 }]
  const lista = watchlistDoLetterboxd([
    { Date: '2020-01-01', Name: 'Velho', Year: '1950' },
    { Date: '2024-06-01', Name: 'Dune: Part Two', Year: '2024' },
    { Date: '2022-01-01', Name: 'Heat', Year: '1995' },          // já visto: fora
    { Date: '2023-01-01', Name: 'dune: part two', Year: '2024' }, // repetido: fica o primeiro
    { Date: '', Name: 'Sem data', Year: '' },
    { Date: '2023-01-01', Name: '', Year: '2000' },
  ], vistos)
  assert.deepEqual(lista.map((f) => f.nome), ['Dune: Part Two', 'Velho', 'Sem data'])
  assert.equal(lista[0].adicionado, dataDoLetterboxd('2024-06-01'))
  assert.equal(lista[2].ano, null)
  assert.deepEqual(watchlistDoLetterboxd(), [])
})

test('entradaQueroVer: entrada da lista com a data da watchlist', () => {
  const midia = { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Duna', ano: '2021', generos: [] }
  assert.equal(entradaQueroVer({ adicionado: 123 }, midia, 999).adicionado, 123)
  assert.equal(entradaQueroVer({ adicionado: null }, midia, 999).adicionado, 999)
  assert.equal(entradaQueroVer({}, midia).chave, 'filme:1')
  assert.ok(MAX_QUERO_VER >= 1000)
})

test('revisto no diário: as vezes vão para o histórico (a partir de 2), sem contar duas vezes', async () => {
  const { vezesQueViu, ultimaVez } = await import('@/utils/revisoes')
  const midia = { chave: 'filme:348', tipo: 'filme', id: 348, titulo: 'Alien', ano: '1979' }
  const vezes = [dia('2018-12-31'), dia('2021-05-02'), dia('2023-02-09')]
  const item = itemImportado({ nome: 'Alien', nota: 4, quando: vezes[2], vezes }, midia, 9)
  assert.deepEqual(item.reproducoesLetterboxd, vezes)
  assert.equal(vezesQueViu(item), 3)
  assert.equal(ultimaVez(item), vezes[2])
  // uma vez só no diário: nada a mais (a data já está em ultimaAssistidaEm)
  assert.equal(itemImportado({ nome: 'Alien', nota: 4, quando: vezes[2], vezes: [vezes[2]] }, midia, 9).reproducoesLetterboxd, undefined)
  // já no histórico (marcado no app no mesmo dia da última do diário, outra hora): 3, não 4
  const app = { chave: 'filme:348', visto: 'hoje', quando: vezes[2] + 7 * 3600000, notaUsuario: 5 }
  const completo = completarExistente(app, { nota: 4, quando: vezes[2], vezes }, 9)
  assert.equal(vezesQueViu(completo), 3)
  assert.equal(completo.notaUsuario, 5)
  // importar de novo o mesmo arquivo: nada a completar
  assert.equal(completarExistente(completo, { nota: 4, quando: vezes[2], vezes }, 10), null)
})
