import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canonicalDe, resumir, tituloDaObra, descricaoDaObra, tituloDaPessoa, descricaoDaPessoa, descricaoDaVoz, personagensDaVoz, vozesDoAtor,
  tituloDoEpisodio, tituloDaTemporada, tituloDoEstudio, esquemaObra, esquemaPessoa, esquemaEpisodio, migalhas,
} from '@/utils/textosSeo'

test('canônico: endereço oficial, sem ?parâmetros, #hash nem barra no fim', () => {
  assert.equal(canonicalDe('/ator/123?secao=trabalhos&aba=dublados'), 'https://mustwatch.com.br/ator/123')
  assert.equal(canonicalDe('/titulo/filme/603/'), 'https://mustwatch.com.br/titulo/filme/603')
  assert.equal(canonicalDe('/#topo'), 'https://mustwatch.com.br/')
  assert.equal(canonicalDe(''), 'https://mustwatch.com.br/')
})

test('resumo: até o limite, cortado no espaço', () => {
  const r = resumir('palavra '.repeat(40), 160)
  assert.ok(r.length <= 160)
  assert.ok(r.endsWith('…'))
  assert.equal(resumir('  curto  '), 'curto')
})

test('título da obra fala de dublagem', () => {
  assert.equal(tituloDaObra({ nome: 'Duna', ano: '2021-09-15' }), 'Duna (2021): dubladores, elenco e onde assistir | Must Watch')
  assert.equal(tituloDaObra({ nome: 'Duna' }), 'Duna: dubladores, elenco e onde assistir | Must Watch')
})

test('descrição da obra: as vozes quando há, senão o convite e a sinopse', () => {
  const com = descricaoDaObra({ nome: 'Dragon Ball', sinopse: 'Goku cresce.', vozes: [
    { dublador: 'Wendel Bezerra', personagem: 'Goku (voice)' }, { dublador: 'Tânia Gaidarji', personagem: 'Bulma' },
  ] })
  assert.equal(com, 'Dublagem de Dragon Ball: Wendel Bezerra (Goku) e Tânia Gaidarji (Bulma). Goku cresce.')
  assert.match(descricaoDaObra({ nome: 'Duna', sinopse: 'Paul.' }), /^Duna: onde assistir, elenco e dublagem brasileira\. Paul\.$/)
})

test('pessoa: dublador, ator e diretor têm títulos diferentes', () => {
  assert.equal(tituloDaPessoa({ nome: 'Wendel Bezerra', dublador: true }), 'Wendel Bezerra: personagens dublados e trabalhos | Must Watch')
  assert.equal(tituloDaPessoa({ nome: 'Tom Hanks' }), 'Tom Hanks: filmes, séries e dubladores no Brasil | Must Watch')
  assert.equal(tituloDaPessoa({ nome: 'Denis Villeneuve', papel: 'diretor' }), 'Denis Villeneuve: filmes e séries que dirigiu | Must Watch')
})

test('descrição da pessoa: personagens > biografia > texto padrão', () => {
  const obras = [{ chave: 'serie:1', titulo: 'One Piece', ano: '2023', personagem: 'Zoro' }]
  assert.match(descricaoDaPessoa({ nome: 'X', obras, biografia: 'Bio.' }), /^Voz brasileira de Zoro \(One Piece\)/)
  assert.equal(descricaoDaPessoa({ nome: 'X', biografia: 'Bio.' }), 'Bio.')
  assert.match(descricaoDaPessoa({ nome: 'X' }), /quem dá voz a X/)
  // a mesma função aceita a lista do app (array) e o mapa do servidor (objeto)
  assert.equal(descricaoDaVoz(obras), descricaoDaVoz({ a: obras[0] }))
})

test('episódio, temporada e estúdio', () => {
  assert.equal(tituloDoEpisodio({ serie: 'Dark', temporada: 1, episodio: 2, nome: 'Mentiras' }), 'Dark T1E2: Mentiras | Must Watch')
  assert.equal(tituloDaTemporada({ serie: 'Dark', temporada: 2 }), 'Dark: 2ª temporada, episódios e dublagem | Must Watch')
  assert.equal(tituloDoEstudio({ nome: 'Delart' }), 'Delart: estúdio de dublagem, títulos e dubladores | Must Watch')
})

test('dados estruturados do filme: elenco com link, direção e trilha', () => {
  const ld = esquemaObra({
    tipo: 'filme', id: 603, nome: 'Matrix', data: '1999-03-31', sinopse: 'Neo.', imagem: '/p.jpg', generos: ['Ação'],
    elenco: [{ id: 6384, nome: 'Keanu Reeves' }], direcao: [{ id: 9339, nome: 'Lana Wachowski' }],
  })
  const [obra, trilha] = ld['@graph']
  assert.equal(obra['@type'], 'Movie')
  assert.equal(obra.url, 'https://mustwatch.com.br/titulo/filme/603')
  assert.equal(obra.datePublished, '1999-03-31')
  assert.equal(obra.image, 'https://image.tmdb.org/t/p/w780/p.jpg')
  assert.deepEqual(obra.actor, [{ '@type': 'Person', name: 'Keanu Reeves', url: 'https://mustwatch.com.br/ator/6384' }])
  assert.equal(obra.director[0].url, 'https://mustwatch.com.br/diretor/9339')
  assert.equal(trilha['@type'], 'BreadcrumbList')
  assert.equal(trilha.itemListElement.length, 2)
})

test('dados estruturados: série usa creator/startDate e campos vazios somem', () => {
  const [obra] = esquemaObra({ tipo: 'serie', id: 1, nome: 'Dark', data: '2017', temporadas: 3, direcao: [{ id: 2, nome: 'Baran bo Odar' }] })['@graph']
  assert.equal(obra['@type'], 'TVSeries')
  assert.equal(obra.startDate, undefined, 'só data completa')
  assert.equal(obra.numberOfSeasons, 3)
  assert.equal(obra.creator[0].name, 'Baran bo Odar')
  assert.equal('actor' in obra, false)
  assert.equal('description' in obra, false)
})

test('pessoa: sameAs do TMDB só com id numérico; trilha de Dubladores só para quem dubla', () => {
  const [tmdb, trilha] = esquemaPessoa({ id: 123, nome: 'Fulano', dublador: true })['@graph']
  assert.deepEqual(tmdb.sameAs, ['https://www.themoviedb.org/person/123'])
  assert.equal(trilha.itemListElement[1].name, 'Dubladores')
  const [local, trilhaLocal] = esquemaPessoa({ id: 'mw-fulano', nome: 'Fulano' })['@graph']
  assert.equal('sameAs' in local, false)
  assert.equal(trilhaLocal.itemListElement.length, 2)
})

test('episódio aponta para a temporada e a série', () => {
  const [ep, trilha] = esquemaEpisodio({ serieId: 1, serie: 'Dark', temporada: 1, episodio: 2, nome: 'Mentiras' })['@graph']
  assert.equal(ep.partOfSeries.url, 'https://mustwatch.com.br/titulo/serie/1')
  assert.equal(ep.partOfSeason.url, 'https://mustwatch.com.br/serie/1/temporada/1')
  assert.equal(trilha.itemListElement.length, 4)
})

test('migalhas: posição e link de cada degrau', () => {
  const m = migalhas([{ nome: 'Início', caminho: '/' }, { nome: 'Duna', caminho: '/titulo/filme/1' }])
  assert.deepEqual(m.itemListElement[1], { '@type': 'ListItem', position: 2, name: 'Duna', item: 'https://mustwatch.com.br/titulo/filme/1' })
})

test('pessoa: o dublador ganha os personagens mais conhecidos no título, sem passar do limite', () => {
  const obras = [
    { chave: 'serie:1', titulo: 'Dragon Ball Z', ano: '1989', personagem: 'Goku' },
    { chave: 'serie:2', titulo: 'Bob Esponja', ano: '1999', personagem: 'Bob Esponja' },
  ]
  const personagens = personagensDaVoz(obras)
  assert.equal(personagens.length, 2)
  const titulo = tituloDaPessoa({ nome: 'Wendel Bezerra', dublador: true, personagens })
  assert.match(titulo, /^Wendel Bezerra, voz de (Goku e Bob Esponja|Bob Esponja e Goku) \| Must Watch$/)
  // nomes compridos: cai para 1 personagem e, se nem assim couber, para o texto geral
  const longo = [{ personagem: 'Personagem de nome muito comprido demais' }, { personagem: 'Outro também bem comprido' }]
  assert.equal(tituloDaPessoa({ nome: 'Fulano', dublador: true, personagens: longo }), 'Fulano, voz de Personagem de nome muito comprido demais | Must Watch')
  assert.equal(tituloDaPessoa({ nome: 'Nome Enorme de Dublador Bem Comprido', dublador: true, personagens: longo }), 'Nome Enorme de Dublador Bem Comprido: personagens dublados e trabalhos | Must Watch')
})

test('pessoa: ator dublado no app vira "Quem dubla X no Brasil?", com as vozes na descrição', () => {
  const obras = {
    'filme:1': { chave: 'filme:1', titulo: 'Forrest Gump', lista: [{ id: 10, nome: 'Marco Ribeiro' }, { nome: 'Por identificar' }] },
    'filme:2': { chave: 'filme:2', titulo: 'Náufrago', lista: [{ id: 10, nome: 'Marco Ribeiro' }] },
    'filme:3': { chave: 'filme:3', titulo: 'Big', lista: [{ local: 'mw-ronaldo-julio', nome: 'Ronaldo Júlio' }] },
  }
  const vozes = vozesDoAtor(obras)
  assert.deepEqual(vozes.map((v) => [v.nome, v.total]), [['Marco Ribeiro', 2], ['Ronaldo Júlio', 1]])
  assert.equal(tituloDaPessoa({ nome: 'Tom Hanks', vozes }), 'Quem dubla Tom Hanks no Brasil? Dubladores e filmes | Must Watch')
  assert.equal(descricaoDaPessoa({ nome: 'Tom Hanks', biografia: 'Bio.', vozes }),
    'Quem dubla Tom Hanks no Brasil: Marco Ribeiro (2 títulos) e Ronaldo Júlio (1 título). Veja a voz brasileira em cada filme e série no Must Watch.')
  // diretor não usa as vozes
  assert.equal(descricaoDaPessoa({ nome: 'X', papel: 'diretor', biografia: 'Bio.', vozes }), 'Bio.')
  assert.deepEqual(vozesDoAtor(null), [])
})
