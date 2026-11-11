/* Página do estúdio: abas, linha do tempo por década, dubladores e admin (utils/estudio.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  abasDoEstudio, avisoTransferencia, decadaForte, fichaDoEstudio, partirFicha, separarDatas, textoDaEquipe, decadaDe, dubladoresDaObra, gruposPorDecada, linkDoSite, obrasDoDublador,
  opcoesAdminEstudio, porAnoDecrescente, resumoDeNomes, resumoDecadas, rotuloDecada, semTitulos, situacaoDoEstudio,
} from '@/utils/estudio'

const obra = (chave, ano) => ({ chave, ano, titulo: `T ${chave}` })

test('situacaoDoEstudio e linkDoSite', () => {
  assert.equal(situacaoDoEstudio({ situacao: 'encerrado' }), 'encerrado')
  assert.equal(situacaoDoEstudio({ situacao: 'outra' }), 'ativo')
  assert.equal(situacaoDoEstudio(null), 'ativo')
  assert.equal(linkDoSite(' vozes.com.br '), 'https://vozes.com.br')
  assert.equal(linkDoSite('http://a.com'), 'http://a.com')
  assert.equal(linkDoSite(''), '')
  assert.equal(linkDoSite(null), '')
})

test('abasDoEstudio: Títulos sempre, Dubladores só com alguém', () => {
  assert.deepEqual(abasDoEstudio(0, 0).map((a) => a.id), ['titulos'])
  assert.deepEqual(abasDoEstudio(3, 2), [
    { id: 'titulos', rotulo: 'Títulos', total: 3 },
    { id: 'dubladores', rotulo: 'Dubladores', total: 2 },
  ])
})

test('década: cálculo, rótulo e ordem por ano', () => {
  assert.equal(decadaDe({ ano: 1994 }), 1990)
  assert.equal(decadaDe({ ano: '2015' }), 2010)
  assert.equal(decadaDe({ ano: null }), null)
  assert.equal(decadaDe({ ano: 1800 }), null)
  assert.equal(rotuloDecada(1990), 'Anos 90')
  assert.equal(rotuloDecada(2010), 'Anos 2010')
  assert.equal(rotuloDecada(null), 'Sem data')
  const lista = [obra('a', 1990), obra('b', null), obra('c', 2020)]
  assert.deepEqual(porAnoDecrescente(lista).map((o) => o.chave), ['c', 'a', 'b'])
  assert.deepEqual(lista.map((o) => o.chave), ['a', 'b', 'c']) // não mexe na original
})

test('gruposPorDecada: agrupa os visíveis com o total de todos os filtrados', () => {
  const filtrados = [obra('a', 2021), obra('b', 2020), obra('c', 2019), obra('d', 2015), obra('e', null)]
  const grupos = gruposPorDecada(filtrados.slice(0, 3), filtrados)
  assert.deepEqual(grupos.map((g) => [g.rotulo, g.total, g.itens.length]), [['Anos 2020', 2, 2], ['Anos 2010', 2, 1]])
  assert.equal(gruposPorDecada(filtrados, filtrados).at(-1).rotulo, 'Sem data')
  assert.deepEqual(gruposPorDecada([], filtrados), [])
})

test('resumoDecadas: da mais antiga à mais nova, sem "sem data", barra proporcional', () => {
  const r = resumoDecadas([obra('a', 1995), obra('b', 2021), obra('c', 2022), obra('d', null)])
  assert.deepEqual(r, [
    { decada: 1990, rotulo: '90', total: 1, pct: 50 },
    { decada: 2020, rotulo: '2020', total: 2, pct: 100 },
  ])
  assert.deepEqual(resumoDecadas([]), [])
})

test('resumoDeNomes: até 3 e o resto em número', () => {
  assert.equal(resumoDeNomes(['A', 'B']), 'A · B')
  assert.equal(resumoDeNomes(['A', 'B', 'C', 'D', 'E']), 'A · B · C +2')
  assert.equal(resumoDeNomes([]), '')
})

test('obrasDoDublador: só as obras conhecidas, com os papéis', () => {
  const mapa = new Map([['x', obra('x', 2000)], ['y', obra('y', 2001)]])
  const d = { obras: ['x', 'y', 'sumiu'], papeis: { x: [{ personagem: 'Herói', atorNome: 'Ator' }, { personagem: 'Vilão' }, {}] } }
  const r = obrasDoDublador(d, mapa)
  assert.deepEqual(r.map((o) => o.chave), ['x', 'y'])
  assert.deepEqual(r[0].papeis, ['Herói (Ator)', 'Vilão'])
  assert.deepEqual(r[1].papeis, [])
  assert.deepEqual(obrasDoDublador(null, mapa), [])
})

test('dubladoresDaObra: um cartão por pessoa, formato novo e antigo, por nome', () => {
  const r = dubladoresDaObra({
    a1: { lista: [{ id: 7, nome: 'Zeca', estudio: 'Vozes' }, { nome: 'ana local', temporadas: [1] }, { id: 3 }] },
    a2: { lista: [{ id: 7, nome: 'Zeca', observacao: 'obs' }] },
    a3: { nome: 'Bia', id: 9 },
    a4: null,
  })
  assert.deepEqual(r.map((d) => d.nome), ['ana local', 'Bia', 'Zeca'])
  const zeca = r.find((d) => d.nome === 'Zeca')
  assert.equal(zeca.estudio, 'Vozes')
  assert.equal(zeca.observacao, 'obs')
  assert.deepEqual(r[0].temporadas, [1])
  assert.deepEqual(dubladoresDaObra(null), [])
})

test('semTitulos: tira os títulos e quem ficou sem nenhum', () => {
  const r = semTitulos({
    obras: [obra('a'), obra('b'), obra('c')],
    dubladores: [{ nome: 'X', obras: ['a', 'b'] }, { nome: 'Y', obras: ['a'] }],
  }, ['a'])
  assert.deepEqual(r.obras.map((o) => o.chave), ['b', 'c'])
  assert.deepEqual(r.dubladores, [{ nome: 'X', obras: ['b'] }])
})

test('admin: opções do menu e aviso da transferência', () => {
  assert.deepEqual(opcoesAdminEstudio(false).map((o) => o.rotulo), ['Editar estúdio', 'Desativar estúdio'])
  assert.equal(opcoesAdminEstudio(true)[1].rotulo, 'Reativar estúdio')
  assert.match(avisoTransferencia(1, 'Outro'), /^1 título transferido para Outro\./)
  assert.match(avisoTransferencia(4, 'Outro'), /^4 títulos transferidos/)
})

test('fichaDoEstudio: o padrão da ficha do dublador, só com o que a página já leu', () => {
  const obras = [
    { chave: 'filme:1', tipo: 'filme', ano: '1994' },
    { chave: 'filme:2', tipo: 'filme', ano: '2012' },
    { chave: 'serie:3', tipo: 'serie', ano: '2015' },
    { chave: 'filme:4', tipo: 'filme', ano: '2099' }, // anunciado: fora do período
  ]
  const dubladores = [{ nome: 'Ana' }, { nome: 'Beto' }, { nome: 'Caio' }, { nome: 'Davi' }]
  const equipe = { direcao: [{ nome: 'Manolo Rey', total: 120 }, { nome: 'Fulana', total: 1 }], traducao: [] }
  const ficha = Object.fromEntries(fichaDoEstudio({ obras, dubladores, equipe, estudo: { fundadores: 'X' } }).map((l) => [l.rotulo, l.valor]))
  assert.deepEqual(ficha, {
    Situação: 'Em atividade',
    'Na dublagem': '4 títulos · 4 dubladores',
    'Cinema e TV': '3 filmes · 1 série',
    'Títulos de': '1994 – 2015',
    Auge: 'Anos 2010 · 2 títulos',
    'Vozes da casa': 'Ana, Beto e Caio',
    'Direção de dublagem': 'Manolo Rey (120) e Fulana',
    Fundadores: 'X',
  })
  assert.deepEqual(fichaDoEstudio({ situacao: 'encerrado' }).map((l) => l.valor), ['Encerrado'])
})

test('decadaForte e textoDaEquipe', () => {
  assert.equal(decadaForte([{ ano: '1999' }]), null) // uma década só: nada a destacar
  assert.deepEqual(decadaForte([{ ano: '1999' }, { ano: '1995' }, { ano: '2001' }]), { decada: 1990, total: 2 })
  assert.equal(textoDaEquipe([{ nome: 'A', total: 3 }, { nome: 'B', total: 2 }, { nome: 'C', total: 2 }, { nome: 'D', total: 1 }]), 'A (3), B (2) e C (2)')
})

test('partirFicha: as 5 linhas do cartão (as preferidas, e sem uma delas a próxima); o resto no modal', () => {
  const linhas = (...r) => r.map((rotulo) => ({ rotulo, valor: rotulo }))
  const ficha = linhas('Situação', 'Na dublagem', 'Personagens', 'Cinema e TV', 'Títulos de', 'Auge', 'Vozes da casa', 'Direção de dublagem', 'Tradução', 'Fundadores')
  const { cartao, resto } = partirFicha(ficha)
  assert.deepEqual(cartao.map((l) => l.rotulo), ['Situação', 'Na dublagem', 'Cinema e TV', 'Auge', 'Direção de dublagem'])
  assert.deepEqual(resto.map((l) => l.rotulo), ['Personagens', 'Títulos de', 'Vozes da casa', 'Tradução', 'Fundadores'])
  // sem direção: a primeira linha que sobrou entra no lugar
  assert.deepEqual(partirFicha(linhas('Situação', 'Na dublagem', 'Personagens', 'Auge', 'Fundadores', 'Tradução')).cartao.map((l) => l.rotulo), ['Situação', 'Na dublagem', 'Personagens', 'Auge', 'Fundadores'])
})

test('lerPerfilEstudioWiki: a descrição acaba na aba do <tabber> colada no texto', async () => {
  const { lerPerfilEstudioWiki } = await import('@/services/dublagemWiki/perfis')
  const wiki = '{{Infobox Estúdio\n|nome=Delart\n}}\nDelart é um estúdio do Rio.\nFoi fundado em 1959 no país.|-|Produções=\n* Matrix'
  assert.equal(lerPerfilEstudioWiki(wiki, { exigirInfobox: false })?.descricao, 'Delart é um estúdio do Rio. Foi fundado em 1959 no país.')
})

test('separarDatas: as datas coladas da wiki, uma por linha ou com o separador', () => {
  const colado = '1959 (Rivaton)7 de junho de 1971 (Tecnisom)1º de outubro de 1984 (Delart)'
  assert.equal(separarDatas(colado, ' · '), '1959 (Rivaton) · 7 de junho de 1971 (Tecnisom) · 1º de outubro de 1984 (Delart)')
  assert.equal(separarDatas(colado).split('\n').length, 3)
  assert.equal(separarDatas('2001 (SP), depois RJ'), '2001 (SP), depois RJ')
  assert.equal(separarDatas('Rio (RJ) e São Paulo (SP)', ' · '), 'Rio (RJ) e São Paulo (SP)') // com espaço: não é colado
})

test('revisaoDosEstudios: nome que junta estúdios e parecidos com quem tem mais títulos', async () => {
  const { revisaoDosEstudios } = await import('@/utils/estudio')
  const r = revisaoDosEstudios([
    { id: 'delart', nome: 'Delart', obras: 1074 },
    { id: 'delart-wan-marc', nome: 'Delart/Wan Marc', obras: 1 },
    { id: 'delart-rio', nome: 'Delart Rio', obras: 3 },
    { id: 'herbert-richer', nome: 'Herbert Richer', obras: 2 },
    { id: 'herbert-richers', nome: 'Herbert Richers', obras: 900 },
    { id: 'alamo', nome: 'Álamo', obras: 500 },
    { id: 'sao-paulo', nome: 'Som', obras: 1 },
  ])
  assert.equal(r.get('delart-wan-marc').tipo, 'suspeito')
  assert.match(r.get('delart-wan-marc').texto, /Delart e Wan Marc/)
  assert.deepEqual(r.get('delart-rio'), { tipo: 'parecido', alvo: { id: 'delart', nome: 'Delart', obras: 1074 }, texto: 'Parecido com Delart (1.074 títulos)' })
  assert.equal(r.get('herbert-richer').tipo, 'parecido')
  for (const id of ['delart', 'herbert-richers', 'alamo', 'sao-paulo']) assert.equal(r.has(id), false)
})

test('opcoesDoEstudioNaLista: "Juntar com…" nos parecidos e "Tirar o cadastro junto" nos suspeitos, antes das de sempre', async () => {
  const { opcoesDoEstudioNaLista, revisaoDosEstudios } = await import('@/utils/estudio')
  const lista = [{ id: 'delart', nome: 'Delart', obras: 1074 }, { id: 'delart-rio', nome: 'Delart Rio', obras: 3 }, { id: 'delart-wan-marc', nome: 'Delart/Wan Marc', obras: 1 }]
  const r = revisaoDosEstudios(lista)
  const parecido = opcoesDoEstudioNaLista(lista[1], r.get('delart-rio'))
  assert.deepEqual(parecido.map((o) => o.id), ['juntar', 'editar', 'desativar'])
  assert.equal(parecido[0].descricao, '3 títulos passam para Delart (1.074 títulos) e este cadastro sai da lista')
  const junto = opcoesDoEstudioNaLista(lista[2], r.get('delart-wan-marc'))
  assert.deepEqual(junto.map((o) => o.id), ['separar', 'editar', 'desativar'])
  assert.match(junto[0].descricao, /Delart e Wan Marc/)
  assert.deepEqual(opcoesDoEstudioNaLista(lista[0], r.get('delart')).map((o) => o.id), ['editar', 'desativar'])
})

test('resumoDoEstudio: a linha do celular', async () => {
  const { resumoDoEstudio } = await import('@/utils/estudio')
  const obras = [{ ano: '2012' }, { ano: '2015' }, { ano: '1998' }]
  assert.equal(resumoDoEstudio({ obras, dubladores: [{}, {}] }), '3 títulos · 2 dubladores · Auge nos Anos 2010')
  assert.equal(resumoDoEstudio({ obras: [{ ano: '2012' }] }), '1 título')
  assert.equal(resumoDoEstudio(), '')
})

test('linhaDaDublagem: estúdio(s), direção e vozes para o topo do título', async () => {
  const { linhaDaDublagem } = await import('@/utils/linhaDublagem')
  assert.deepEqual(linhaDaDublagem({ versoes: [{ estudio: 'Delart', direcao: 'Manolo Rey, Fulano' }], vozes: 11 }), { estudios: ['Delart'], direcao: 'Manolo Rey', vozes: 11, dublagens: 1 })
  assert.deepEqual(linhaDaDublagem({ versoes: [{ estudio: 'Delart' }, { estudio: 'Unidub' }], estudiosDasVozes: ['Delart/Wan Marc'], vozes: 3 }).estudios, ['Delart', 'Unidub', 'Wan Marc'])
  assert.equal(linhaDaDublagem({ versoes: [{ estudio: 'Delart' }, { estudio: 'Unidub' }] }).dublagens, 2)
  assert.equal(linhaDaDublagem({}), null)
})
