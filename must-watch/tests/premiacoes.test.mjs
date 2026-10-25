/* Premiações (utils/premiacoes.js): a leitura das páginas da Wikipédia, nos formatos vistos de 2000 a 2026. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PREMIOS, anosDoPremio, categoriaDoLink, categoriasParaTela, lerEdicao, lerIndicado, montarEdicao,
  fotoDaPessoa, obraDoTmdb, obrasDaEdicao, ordinal, premioDe, progressoDosIndicados,
} from '@/utils/premiacoes'

const oscar = premioDe('oscar')
const globo = premioDe('globo')
const emmy = premioDe('emmy')
const cannes = premioDe('cannes')
const resumo = (cats) => Object.fromEntries(cats.map((c) => [c.chave, c.indicados.map((i) => `${i.venceu ? '★' : ''}${i.pessoa ? `${i.pessoa}/` : ''}${i.nome}`)]))

test('páginas e anos: ordinal em inglês e as edições de cada premiação', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 52, 83, 98].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '52nd', '83rd', '98th'])
  assert.equal(oscar.pagina(2026), '98th Academy Awards')
  assert.equal(globo.pagina(2000), '57th Golden Globe Awards')
  assert.equal(premioDe('bafta').pagina(2026), '79th British Academy Film Awards')
  assert.equal(emmy.pagina(2025), '77th Primetime Emmy Awards')
  assert.equal(cannes.pagina(2025), '2025 Cannes Film Festival')
  assert.equal(premioDe('veneza').pagina(2025), '82nd Venice International Film Festival')
  assert.equal(premioDe('berlim').pagina(2026), '76th Berlin International Film Festival')
  // o Oscar de março: em fevereiro, o do ano ainda não aconteceu
  assert.equal(anosDoPremio(oscar, new Date(2026, 1, 10))[0], 2025)
  assert.equal(anosDoPremio(oscar, new Date(2026, 9, 10))[0], 2026)
  assert.equal(anosDoPremio(oscar, new Date(2026, 9, 10)).at(-1), 2000)
  assert.ok(PREMIOS.every((p) => p.categorias.some((c) => c.principal)))
})

test('categoria pelo link: o alvo, o redirecionamento sem prefixo e os nomes novos do Globo', () => {
  assert.equal(categoriaDoLink(oscar, 'Academy Award for Best Picture')?.chave, 'filme')
  assert.equal(categoriaDoLink(oscar, 'Best Actor in a Leading Role')?.chave, 'ator')
  assert.equal(categoriaDoLink(oscar, 'Best Art Direction')?.chave, 'design')
  assert.equal(categoriaDoLink(oscar, 'Academy Award for Best Documentary (Short Subject)'), null)
  assert.equal(categoriaDoLink(globo, 'Golden Globe Award for Best Actress in a Motion Picture – Drama')?.chave, 'atriz-drama')
  assert.equal(categoriaDoLink(globo, 'x', 'Best Female Actor in a Motion Picture – Musical or Comedy')?.chave, 'atriz-comedia')
  assert.equal(categoriaDoLink(globo, 'Best Performance by an Actor in a Motion Picture – Drama', 'Best Performance by an Actor in a Motion Picture – Drama')?.chave, 'ator-drama')
  assert.equal(categoriaDoLink(emmy, 'Outstanding Lead Actress in a Comedy Series')?.chave, 'atriz-comedia')
  assert.equal(categoriaDoLink(cannes, "Palme d'Or")?.chave, 'palma')
  assert.equal(categoriaDoLink(cannes, "Short Film Palme d'Or"), null)
})

test('indicado: obra em itálico, pessoa antes dela, enfeites fora', () => {
  assert.deepEqual(lerIndicado("'''''[[Parasite (2019 film)|Parasite]]''&nbsp;– [[Kwak Sin-ae]], producers'''{{double dagger}}"),
    { obra: 'Parasite (2019 film)', nome: 'Parasite', pessoa: null })
  assert.deepEqual(lerIndicado("'''[[Michael B. Jordan]] – ''[[Sinners (2025 film)|Sinners]]'' as Elijah ‡'''", { pessoa: true }),
    { obra: 'Sinners (2025 film)', nome: 'Sinners', pessoa: 'Michael B. Jordan' })
  assert.deepEqual(lerIndicado("Inga Ibsdotter Lilleaas – ''Sentimental Value'' as Agnes", { pessoa: true }),
    { obra: null, nome: 'Sentimental Value', pessoa: 'Inga Ibsdotter Lilleaas' })
  assert.equal(lerIndicado("''[[Love Story (TV series)|Love Story: John F.{{nbsp}}Kennedy Jr.]]''").nome, 'Love Story: John F. Kennedy Jr.')
})

const OSCAR = `
== Winners and nominees ==
{| class="wikitable" role="presentation"
|-
| style="vertical-align:top; width:50%;"|
{{Award category|#F9EFAA|[[Academy Award for Best Picture|Best Picture]]}}
<!-- os produtores -->
* '''''[[Parasite (2019 film)|Parasite]]''&nbsp;– Kwak Sin Ae and Bong Joon Ho, producers'''{{double dagger}}
** ''[[Ford v Ferrari]]''&nbsp;– Peter Chernin, producers
** ''[[The Irishman]]''&nbsp;– Martin Scorsese, producers
| style="vertical-align:top; width:50%;"| {{Award category|#F9EFAA|[[Best Actor in a Leading Role]]}}
* '''[[Joaquin Phoenix]] – ''[[Joker (2019 film)|Joker]]'' as Arthur Fleck ‡'''
** [[Antonio Banderas]] – ''[[Pain and Glory]]'' as Salvador Mallo
** [[Adam Driver]] – ''[[Marriage Story]]'' as Charlie Barber
|-
| {{Award category|#F9EFAA|[[Academy Award for Best Documentary (Short Subject)|Best Documentary (Short Subject)]]}}
* '''''[[Learning to Skateboard in a Warzone (If You're a Girl)]]'''''
** ''[[In the Absence]]''
|}
The film won four awards including [[Academy Award for Best Picture|Best Picture]].
* [[Alguém]] apresentou
`

test('cerimônia: categorias, vencedor (negrito/adaga ou o "*" de cima), comentário no meio, categoria fora da lista', () => {
  const cats = lerEdicao(OSCAR, oscar)
  assert.deepEqual(resumo(cats), {
    filme: ['★Parasite', 'Ford v Ferrari', 'The Irishman'],
    ator: ['★Joaquin Phoenix/Joker', 'Antonio Banderas/Pain and Glory', 'Adam Driver/Marriage Story'],
  })
  assert.deepEqual(obrasDaEdicao(cats), ['Parasite (2019 film)', 'Ford v Ferrari', 'The Irishman', 'Joker (2019 film)', 'Pain and Glory', 'Marriage Story'])
})

const GLOBO_ANTIGO = `
===Film===
{| class="wikitable" style="width=100%"
! colspan="2" |Best Motion Picture
|-
! style="width=50%" | Drama
! style="width=50%" | Musical or Comedy
|-
| valign="top" |

'''''[[American Beauty (1999 film)|American Beauty]]'''''
* ''[[The Insider (film)|The Insider]]''
* ''[[The Hurricane (1999 film)|The Hurricane]]''
| valign="top" |

'''''[[Toy Story 2]]'''''
* ''[[Analyze This]]''
|-
! colspan="2" |[[Golden Globe Award for Best Miniseries or Television Film|Best Miniseries or Television Film]]
|-
| colspan="2" valign="top" |
*'''''[[RKO 281]]'''''
**''[[Introducing Dorothy Dandridge]]''
|}
`

test('Globo antigo: grupo no cabeçalho de cima, vencedor em negrito fora da lista, categoria da largura da tabela', () => {
  assert.deepEqual(resumo(lerEdicao(GLOBO_ANTIGO, globo)), {
    'filme-drama': ['★American Beauty', 'The Insider', 'The Hurricane'],
    'filme-comedia': ['★Toy Story 2', 'Analyze This'],
    minisserie: ['★RKO 281', 'Introducing Dorothy Dandridge'],
  })
})

const CANNES = `
==Juries==
===Main competition===
* [[Juliette Binoche]], French actress - Jury President
==Official selection==
===In Competition===
{| class="wikitable"
! English title !! Original title !! Director(s)
|-
| ''[[Anora]]'' || || [[Sean Baker]]
|-
| ''[[The Substance]]'' || || [[Coralie Fargeat]]
|-
| ''[[Emilia Pérez]]'' || || [[Jacques Audiard]]
|-
| colspan="3" | ''[[Palme d'Or]]'' winner
|}
===Un Certain Regard===
* ''[[Black Dog (2024 film)|Black Dog]]''
== Official Awards ==
=== In Competition ===
*''[[Palme d'Or]]'': ''[[Anora]]'' by [[Sean Baker]]
* [[Grand Prix (Cannes Film Festival)|Grand Prix]]: ''[[All We Imagine as Light]]'' by [[Payal Kapadia]]
* [[Best Actress Award (Cannes Film Festival)|Best Actress]]:
** [[Karla Sofía Gascón]] for ''[[Emilia Pérez]]''
** [[Zoe Saldaña]] for ''[[Emilia Pérez]]''
=== Un Certain Regard ===
* [[Un Certain Regard#Prize|Un Certain Regard Prize]]: ''[[Black Dog (2024 film)|Black Dog]]''
`

test('festival: concorrentes ao prêmio maior (sem a legenda), vencedores dos outros, várias pessoas num prêmio', () => {
  assert.deepEqual(resumo(lerEdicao(CANNES, cannes)), {
    palma: ['★Anora', 'The Substance', 'Emilia Pérez'],
    'grande-premio': ['★All We Imagine as Light'],
    atriz: ['★Karla Sofía Gascón/Emilia Pérez', '★Zoe Saldaña/Emilia Pérez'],
  })
})

test('edição montada: cada obra uma vez, título sem link pega a obra do mesmo nome, tela e progresso', () => {
  const texto = `${OSCAR}\n{| class="wikitable"\n| {{Award category|#F9EFAA|[[Academy Award for Best Supporting Actress|Best Supporting Actress]]}}\n* '''Laura Dern – ''Marriage Story'' as Nora ‡'''\n** [[Kathy Bates]] – ''[[Richard Jewell (film)|Richard Jewell]]''\n|}`
  const categorias = lerEdicao(texto, oscar)
  assert.equal(categorias.find((c) => c.chave === 'atriz-coadjuvante').indicados[0].obra, 'Marriage Story')
  const tmdb = { 'Parasite (2019 film)': 496243, 'Joker (2019 film)': 475557, 'Marriage Story': 492188 }
  const ed = montarEdicao({ premio: oscar, ano: 2020, categorias, pagina: '92nd Academy Awards' },
    (obra) => (tmdb[obra] ? { chave: `filme:${tmdb[obra]}`, tipo: 'filme', id: tmdb[obra], titulo: obra, onde: [] } : null), 1)
  assert.equal(ed.numero, 92)
  assert.equal(ed.fonte, 'https://en.wikipedia.org/wiki/92nd_Academy_Awards')
  assert.equal(ed.obras.filter((o) => o.chave === 'filme:492188').length, 1) // Marriage Story uma vez só
  assert.deepEqual(ed.categorias[0].indicados[0], { o: 0, v: 1 })
  assert.equal(ed.obras.find((o) => o.titulo === 'Ford v Ferrari').chave, undefined) // sem TMDB: só o nome

  const tela = categoriasParaTela(ed, oscar, 'principais')
  assert.deepEqual(tela.map((c) => c.nome), ['Melhor Filme', 'Melhor Ator', 'Melhor Atriz Coadjuvante'])
  assert.equal(tela[1].indicados[0].pessoa, 'Joaquin Phoenix')
  assert.deepEqual(categoriasParaTela(ed, oscar, 'ator').map((c) => c.chave), ['ator'])
  assert.deepEqual(progressoDosIndicados(tela, (chave) => chave === 'filme:475557'), { vistos: 1, total: 3 })
})

test('obra do TMDB: título em português, ano, pôster e até 4 streamings do Brasil sem repetir', () => {
  const d = {
    id: 496243, title: 'Parasita', original_title: '기생충', release_date: '2019-05-30', poster_path: '/p.jpg',
    'watch/providers': { results: { BR: {
      flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg' }, { provider_id: 1899, provider_name: 'Max', logo_path: '/m.jpg' }],
      ads: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg' }],
      rent: [{ provider_id: 2, provider_name: 'Apple TV', logo_path: '/a.jpg' }],
    } } },
  }
  assert.deepEqual(obraDoTmdb(d, 'filme'), {
    chave: 'filme:496243', tipo: 'filme', id: 496243, titulo: 'Parasita', original: '기생충', ano: '2019', poster: '/p.jpg',
    onde: [{ id: 8, nome: 'Netflix', logo: '/n.jpg' }, { id: 1899, nome: 'Max', logo: '/m.jpg' }],
  })
  assert.equal(obraDoTmdb({ id: 1, name: 'Ruptura', original_name: 'Severance', first_air_date: '2022-02-18' }, 'serie').chave, 'serie:1')
  assert.equal(obraDoTmdb(null, 'filme'), null)
})

test('foto da pessoa: pelo nome no elenco ou na equipe, sem acento; dupla pega a do primeiro; sem achar, null', () => {
  const d = { credits: {
    cast: [{ name: 'Wagner Moura', profile_path: '/wagner.jpg' }, { name: 'Sem Foto', profile_path: null }],
    crew: [{ name: 'Daniel Kwan', job: 'Director', profile_path: '/kwan.jpg' }, { name: 'Chloé Zhao', job: 'Director', profile_path: '/zhao.jpg' }],
  } }
  assert.equal(fotoDaPessoa(d, 'Wagner Moura'), '/wagner.jpg')
  assert.equal(fotoDaPessoa(d, 'Chloe Zhao'), '/zhao.jpg')
  assert.equal(fotoDaPessoa(d, 'Daniel Kwan, Daniel Scheinert'), '/kwan.jpg')
  assert.equal(fotoDaPessoa(d, 'Sem Foto'), null)
  assert.equal(fotoDaPessoa({ aggregate_credits: { cast: [{ name: 'Jean Smart', profile_path: '/jean.jpg' }] } }, 'Jean Smart'), '/jean.jpg')
  assert.equal(fotoDaPessoa(null, 'X'), null)

  // na edição: só nas categorias de pessoa, e a tela entrega em `foto`
  const categorias = lerEdicao(OSCAR, oscar)
  const ed = montarEdicao({ premio: oscar, ano: 2020, categorias }, () => null, 1, (obra, pessoa) => (pessoa === 'Joaquin Phoenix' ? '/joaquin.jpg' : null))
  assert.equal(ed.categorias.find((c) => c.chave === 'ator').indicados[0].f, '/joaquin.jpg')
  assert.equal(ed.categorias.find((c) => c.chave === 'filme').indicados.some((i) => i.f), false)
  assert.equal(categoriasParaTela(ed, oscar, 'ator')[0].indicados[0].foto, '/joaquin.jpg')
})
