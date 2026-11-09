import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comPersonagemDublado, nomeDaFicha } from '../src/utils/personagemDublado.js'
import { entradasDaImportacao } from '../src/utils/listaImportacao.js'
import { montarGravacoesDublagem } from '../src/utils/gravacoesDublagem.js'

test('nomeDaFicha: o nome brasileiro quando difere do TMDB', () => {
  assert.equal(nomeDaFicha({ personagem: 'Ash Ketchum' }, { personagem: 'Satoshi (voice)' }), 'Ash Ketchum')
  assert.equal(nomeDaFicha({ personagem: '  Jessie  (1ª voz)' }, { personagem: 'Musashi' }), 'Jessie')
})

test('nomeDaFicha: nada quando é o mesmo, vazio ou figuração', () => {
  assert.equal(nomeDaFicha({ personagem: 'Homer Simpson' }, { personagem: 'Homer Simpson (voice)' }), null)
  assert.equal(nomeDaFicha({ personagem: 'Hómer simpson' }, { personagem: 'Homer Simpson' }), null)
  assert.equal(nomeDaFicha({ personagem: '' }, { personagem: 'Satoshi' }), null)
  assert.equal(nomeDaFicha({ personagem: 'Vozes adicionais' }, { personagem: 'Satoshi' }), null)
  assert.equal(nomeDaFicha({}, { personagem: 'Satoshi' }), null)
})

test('comPersonagemDublado: troca e guarda o original; sem nome, o mesmo objeto', () => {
  const p = { id: 1, nome: 'Rica Matsumoto', personagem: 'Satoshi (voz)' }
  assert.deepEqual(comPersonagemDublado(p, 'Ash Ketchum'), { ...p, personagem: 'Ash Ketchum (voz)', personagemOriginal: 'Satoshi (voz)' })
  assert.equal(comPersonagemDublado({ personagem: 'Vito Corleone' }, 'Don Corleone').personagem, 'Don Corleone')
  assert.equal(comPersonagemDublado(p, null), p)
})

test('a importação leva o nome da ficha no ator', () => {
  const linha = { linha: { personagem: 'Ash Ketchum' }, ator: { id: 7, nome: 'Rica Matsumoto', personagem: 'Satoshi (voice)' }, existentes: [], dubladores: [{ nome: 'Fábio Lucindo' }], novos: [{ nome: 'Fábio Lucindo' }] }
  const { entradas } = entradasDaImportacao([linha])
  assert.equal(entradas[0].ator.personagemBr, 'Ash Ketchum')
  // sem nome diferente: o ator da linha, igual
  const igual = { ...linha, linha: { personagem: 'Satoshi' } }
  assert.equal(entradasDaImportacao([igual]).entradas[0].ator, igual.ator)
})

test('a gravação: o nome brasileiro na obra e nos índices', () => {
  const { gravacoes } = montarGravacoesDublagem('serie:60572', [{ ator: { id: 7, nome: 'Rica Matsumoto', personagem: 'Satoshi (voice)', personagemBr: 'Ash Ketchum' }, lista: [{ id: 99, nome: 'Fábio Lucindo' }] }], { tipo: 'serie', id: 60572, titulo: 'Pokémon' })
  const mapa = Object.fromEntries(gravacoes)
  assert.equal(mapa['dublagens/serie:60572'].atores['7'].personagem, 'Ash Ketchum')
  const doDublador = Object.values(mapa['dubladores/99'].obras)[0]
  assert.equal(doDublador.personagem, 'Ash Ketchum')
  // sem o nome brasileiro: a obra não ganha o campo e o índice fica com o do TMDB
  const sem = Object.fromEntries(montarGravacoesDublagem('serie:60572', [{ ator: { id: 7, nome: 'Rica Matsumoto', personagem: 'Satoshi (voice)' }, lista: [{ id: 99, nome: 'Fábio Lucindo' }] }], { tipo: 'serie', id: 60572 }).gravacoes)
  assert.equal('personagem' in sem['dublagens/serie:60572'].atores['7'], false)
  assert.equal(Object.values(sem['dubladores/99'].obras)[0].personagem, 'Satoshi (voice)')
})

test('nomesParaGravar: só quem já tem dublador e só o nome novo', async () => {
  const { nomesParaGravar } = await import('../src/utils/personagemDublado.js')
  const atores = {
    7: { lista: [{ nome: 'Fábio Lucindo' }] },
    8: { lista: [{ nome: 'Márcia Regina' }], personagem: 'Jessie' },
    9: { lista: [] },
  }
  const casadas = [
    { linha: { personagem: 'Ash Ketchum' }, ator: { id: 7, personagem: 'Satoshi (voice)' } },
    { linha: { personagem: 'Jessie' }, ator: { id: 8, personagem: 'Musashi (voice)' } },
    { linha: { personagem: 'Brock' }, ator: { id: 9, personagem: 'Takeshi (voice)' } },
    { linha: { personagem: 'Professor Carvalho' }, ator: { id: 10, personagem: 'Professor Oak' } },
  ]
  assert.deepEqual(nomesParaGravar(casadas, atores), { 7: 'Ash Ketchum' })
})

test('fotos ao reler a ficha: cada dublador sem foto ganha a da linha dele; quem já tem fica', async () => {
  const { completarDaFicha, arquivosDasLinhas } = await import('@/utils/personagemDublado')
  const WIKI = (n) => `https://static.wikia.nocookie.net/dublagem/images/a/ab/${n}/revision/latest`
  const casadas = [
    { ator: { id: 5 }, linha: { dubladores: [{ nome: 'Agatha Paulita', imagemArquivo: 'Inori.jpg' }] } },
    { ator: { id: 6 }, linha: { dubladores: [{ nome: 'Daniel Figueira', imagemArquivo: 'Tsukasa.jpg' }] } },
    { ator: { id: 7 }, linha: { dubladores: [{ nome: 'Fora Da Obra', imagemArquivo: 'X.jpg' }] } },
  ]
  const atores = {
    5: { lista: [{ nome: 'Agatha Paulita' }, { nome: 'Outra' }] },
    6: { lista: [{ nome: 'Daniel Figueira', imagem: 'https://ja-tem' }] },
    7: { lista: [{ nome: 'Alguém' }] },
  }
  const urls = new Map([['Inori.jpg', WIKI('Inori.jpg')], ['Tsukasa.jpg', WIKI('Tsukasa.jpg')], ['X.jpg', WIKI('X.jpg')]])
  assert.deepEqual(arquivosDasLinhas(casadas), ['Inori.jpg', 'Tsukasa.jpg', 'X.jpg'])
  const r = completarDaFicha(casadas, atores, urls)
  assert.deepEqual(Object.keys(r.listas), ['5'])
  assert.equal(r.fotos, 1)
  assert.deepEqual(r.listas[5], [{ nome: 'Agatha Paulita', imagem: WIKI('Inori.jpg') }, { nome: 'Outra' }])
  assert.equal(atores[5].lista[0].imagem, undefined) // não mexe no original
  // endereço que não é da wiki não entra
  assert.deepEqual(completarDaFicha(casadas.slice(0, 1), atores, new Map([['Inori.jpg', 'https://exemplo.com/x.jpg']])).listas, {})
})

test('papel que faltava: quem fez outro personagem do mesmo ator ganha o papel; quem já tem fica', async () => {
  const { completarDaFicha } = await import('@/utils/personagemDublado')
  const casadas = [{ ator: { id: 87582 }, linha: { dubladores: [
    { nome: 'Tatiane Keplmair' }, // a Nami criança: sem papel (é o personagem do ator)
    { nome: 'Priscila Franco', papel: 'Nojiko' },
    { nome: 'Luciana Baroli', papel: 'Scarlett' },
  ] } }]
  const atores = { 87582: { personagem: 'Nami', lista: [{ nome: 'Tatiane Keplmair' }, { nome: 'Priscila Franco' }, { nome: 'Luciana Baroli', observacao: 'como Scarlett' }] } }
  const r = completarDaFicha(casadas, atores)
  assert.equal(r.papeis, 1)
  assert.deepEqual(r.listas[87582].map((d) => d.papel || null), [null, 'Nojiko', null])
})

test('vários personagens na mesma célula: vale o primeiro (Chaves)', () => {
  const linha = { personagem: 'Chaves, Beterraba (Chompiras), Doutor Chapatin, Napoleão Bonaparte e Chespirito' }
  assert.equal(nomeDaFicha(linha, { personagem: 'El Chavo del Ocho' }), 'Chaves')
  assert.equal(nomeDaFicha({ personagem: 'Seu Madruga' }, { personagem: 'Don Ramón' }), 'Seu Madruga')
  assert.equal(nomeDaFicha({ personagem: 'Bob e Doug' }, { personagem: 'X' }), 'Bob')
  // frase longa não é lista de personagens
  assert.equal(nomeDaFicha({ personagem: 'O homem que vendia balas na porta da escola, de chapéu' }, { personagem: 'X' }), 'O homem que vendia balas na porta da escola, de chapéu')
})

test('ator creditado pelo nome artístico (Chespirito) casa com a linha do nome civil da wiki', async () => {
  const { casarLinha, completarNomesDoElenco } = await import('@/utils/correspondenciaWiki')
  const elenco = [{ id: 585982, nome: 'Chespirito', personagem: 'El Chavo del Ocho' }, { id: 1212382, nome: 'Ramón Valdés', personagem: 'Don Ramón' }]
  const linhas = [{ original: 'Roberto Gómez Bolaños', personagem: 'Chaves', dubladores: [{ nome: 'Marcelo Gastaldi' }] }]
  const buscas = []
  await completarNomesDoElenco(linhas, elenco, async (id) => { buscas.push(id); return id === 585982 ? ['Roberto Gómez Bolaños', 'Chespirito'] : [] })
  assert.deepEqual(buscas, [585982]) // só o de uma palavra; o de nome completo não é consultado
  assert.equal(casarLinha(linhas[0], elenco).ator?.id, 585982)
})
