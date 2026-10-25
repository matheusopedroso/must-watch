/* Importar da Netflix (utils/netflix.js): os formatos de título de um histórico real (anonimizado). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acharEpisodio, agruparNetflix, candidatosDoTitulo, comparaTitulo, dataDaNetflix, formatoDasDatas, lerTitulo, nomesParaProcurar } from '@/utils/netflix'

test('título: série com temporada, minissérie, parte, número, temporada com o nome da série', () => {
  assert.deepEqual(lerTitulo('Cobra Kai: Temporada 6: Cobras a bordo'), { serie: 'Cobra Kai', temporada: 6, episodio: 'Cobras a bordo', numero: null })
  assert.deepEqual(lerTitulo('Adolescência: Minissérie: Episódio 1'), { serie: 'Adolescência', temporada: 1, episodio: null, numero: 1 })
  assert.deepEqual(lerTitulo("That '90s Show: Parte 2: Bebê?"), { serie: "That '90s Show", temporada: 2, episodio: 'Bebê?', numero: null })
  assert.deepEqual(lerTitulo('One Piece: Alabasta: Episódio 130'), { serie: 'One Piece: Alabasta', temporada: null, episodio: null, numero: 130 })
  assert.deepEqual(lerTitulo('Stranger Things: Stranger Things 5: Capítulo cinco: Tratamento de choque'),
    { serie: 'Stranger Things', temporada: 5, episodio: 'Capítulo cinco: Tratamento de choque', numero: null })
  assert.deepEqual(lerTitulo('The Office (U.S.): Temporada 4: Launch Party').serie, 'The Office (U.S.)')
})

test('título: filme, filme com subtítulo (talvez episódio) e linha sem nome', () => {
  assert.deepEqual(lerTitulo('Flashdance'), { filme: 'Flashdance' })
  assert.deepEqual(lerTitulo('Y2K: O Bug do Milênio'), { filme: 'Y2K: O Bug do Milênio', talvez: { serie: 'Y2K', temporada: null, episodio: 'O Bug do Milênio', numero: null } })
  assert.equal(lerTitulo(' : Episódio 11'), null)
  assert.equal(lerTitulo(''), null)
})

test('datas: mês/dia (padrão do export) ou dia/mês quando algum dia passa de 12', () => {
  assert.equal(formatoDasDatas(['10/24/26', '9/1/26']), 'md')
  assert.equal(formatoDasDatas(['24/10/26']), 'dm')
  assert.equal(new Date(dataDaNetflix('8/11/26')).getDate(), 11)
  assert.equal(new Date(dataDaNetflix('24/10/26', 'dm')).getMonth(), 9)
  assert.equal(dataDaNetflix('x'), null)
})

test('agrupar: "Série: Nome" vira episódio quando a série se repete; sozinho, filme (com a série de reserva)', () => {
  const csv = [
    'Title,Date',
    '"Animal: Um dia de cão","4/12/26"',
    '"Animal: A visita","4/11/26"',
    '"Os Donos do Jogo: Profeta","10/31/25"',
    '"Cobra Kai: Temporada 1: Degenerado","6/8/26"',
    '"Cobra Kai: Temporada 1: Degenerado","6/9/26"',
    '"A Última Casa","12/14/23"',
    '"A Última Casa","8/8/26"',
    '" : Episódio 3","9/19/24"',
  ].join('\n')
  const r = agruparNetflix(csv)
  assert.equal(r.ignoradas, 1)
  assert.deepEqual(r.filmes.map((f) => f.nome), ['Os Donos do Jogo: Profeta', 'A Última Casa'])
  assert.equal(r.filmes[0].comoSerie.serie, 'Os Donos do Jogo')
  assert.equal(new Date(r.filmes[1].quando).getFullYear(), 2026) // viu duas vezes: a data mais recente
  const animal = r.series.find((s) => s.nome === 'Animal')
  assert.deepEqual(animal.episodios.map((e) => e.episodio), ['Um dia de cão', 'A visita'])
  assert.equal(r.series.find((s) => s.nome === 'Cobra Kai').episodios.length, 1)
})

test('nomes para procurar a série: do exato ao mais curto, sem o "(U.S.)"', () => {
  assert.deepEqual(nomesParaProcurar('The Office (U.S.)'), ['The Office (U.S.)', 'The Office'])
  assert.deepEqual(nomesParaProcurar('Demon Slayer: Kimetsu no Yaiba: Hashira Training Arc'),
    ['Demon Slayer: Kimetsu no Yaiba: Hashira Training Arc', 'Demon Slayer: Kimetsu no Yaiba', 'Demon Slayer'])
})

const T = (numero, nomes) => ({ numero, episodios: nomes.map((nome, i) => (typeof nome === 'string' ? { numero: i + 1, nome } : { numero: i + 1, ...nome })) })

test('episódio: pelo nome na temporada, em qualquer temporada, pelo inglês e pelo número corrido', () => {
  const temporadas = [T(0, ['Especial']), T(1, ['Degenerado', 'Acerte primeiro']), T(2, ['Polvo', { nome: 'A Festa', nomeEn: 'Launch Party' }])]
  assert.deepEqual(acharEpisodio({ temporada: 1, episodio: 'Acerte primeiro' }, temporadas), { temporada: 1, episodio: 2 })
  assert.deepEqual(acharEpisodio({ temporada: null, episodio: 'polvo' }, temporadas), { temporada: 2, episodio: 1 })
  assert.deepEqual(acharEpisodio({ temporada: 2, episodio: 'Launch Party' }, temporadas), { temporada: 2, episodio: 2 })
  assert.deepEqual(acharEpisodio({ temporada: 2, numero: 2 }, temporadas), { temporada: 2, episodio: 2 })
  // sem temporada: a contagem corrida (o especial, temporada 0, não conta)
  assert.deepEqual(acharEpisodio({ temporada: null, numero: 3 }, temporadas), { temporada: 2, episodio: 1 })
  assert.equal(acharEpisodio({ temporada: null, numero: 99 }, temporadas), null)
  assert.equal(acharEpisodio({ temporada: 1, episodio: 'Outro nome' }, temporadas), null)
})

test('episódio: "um contém o outro" só com um candidato e 6+ letras', () => {
  const temporadas = [T(5, ['Capítulo Cinco: Tratamento de Choque', 'Capítulo Seis: Fuga'])]
  assert.deepEqual(acharEpisodio({ temporada: 5, episodio: 'Tratamento de choque' }, temporadas), { temporada: 5, episodio: 1 })
  assert.equal(acharEpisodio({ temporada: 5, episodio: 'Fuga' }, temporadas), null) // curto demais para "contém"
})

test('"Parte N": episódio depois da temporada; sem temporada, filme primeiro (com a série de reserva)', () => {
  assert.deepEqual(lerTitulo('Jimmy: Minissérie: Parte 2'), { serie: 'Jimmy', temporada: 1, episodio: null, numero: 2 })
  const r = lerTitulo('Harry Potter e as Relíquias da Morte: Parte 1')
  assert.equal(r.filme, 'Harry Potter e as Relíquias da Morte: Parte 1')
  assert.equal(r.talvez.numero, 1)
})

test('título parecido: sem espaço, plural, os dois nomes juntos, uma palavra trocada', () => {
  const m = (titulo, tituloOriginal = titulo) => ({ titulo, tituloOriginal })
  assert.equal(comparaTitulo('Flashdance', m('Flashdance')), 'igual')
  assert.equal(comparaTitulo('E.T. – O Extra-terrestre', m('E.T.: O Extraterrestre', 'E.T. the Extra-Terrestrial')), 'parecido')
  assert.equal(comparaTitulo('Moradores Indesejados', m('Morador Indesejado')), 'parecido')
  assert.equal(comparaTitulo('The Birdcage - A gaiola das loucas', m('A Gaiola das Loucas', 'The Birdcage')), 'parecido')
  assert.equal(comparaTitulo('Zohan – O Agente Bom de Corte', m('Zohan: Um Agente Bom de Corte', "You Don't Mess with the Zohan")), 'parecido')
  assert.equal(comparaTitulo('A Onda', m('A Outra')), null)
  assert.equal(comparaTitulo('O Homem que Sussurra', m('O Homem que Mente Demais')), null)
  // os iguais primeiro, depois os parecidos
  const lista = [m('Morador Indesejado'), m('Moradores Indesejados'), m('Outro')]
  assert.deepEqual(candidatosDoTitulo(lista, 'Moradores Indesejados').map((x) => x.titulo), ['Moradores Indesejados', 'Morador Indesejado'])
})

test('episódio: plural e "contém" com 5 letras', () => {
  const temporadas = [T(1, ['Rito de Passagem', { nome: 'Piloto', nomeEn: 'Pilot' }, 'Ritual'])]
  assert.deepEqual(acharEpisodio({ temporada: 1, episodio: 'Ritos de passagem' }, temporadas), { temporada: 1, episodio: 1 })
  assert.deepEqual(acharEpisodio({ temporada: 1, episodio: 'House - Pilot' }, temporadas), { temporada: 1, episodio: 2 })
})

test('título parecido: nome curto com uma palavra trocada não vale ("Jornada nas Estrelas: Piloto" × "…: Voyager")', () => {
  assert.equal(comparaTitulo('Jornada nas Estrelas: Piloto', { titulo: 'Jornada nas Estrelas: Voyager', tituloOriginal: 'Star Trek: Voyager' }), null)
})
