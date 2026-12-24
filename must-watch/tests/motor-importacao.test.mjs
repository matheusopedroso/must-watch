/*
 * O motor da importação (utils/motorDeImportacao.js): o mesmo código no app e no servidor. Aqui com peças
 * de mentira (o TMDB, o cadastro) — sem rede e sem banco. A leitura + o casamento com o elenco também são
 * conferidos pelo corpus de páginas reais (tests/corpus-importacao.test.mjs).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarMotorDeImportacao } from '@/utils/motorDeImportacao'

/* o TMDB e o cadastro de mentira; anota o que foi pedido ao TMDB */
function ioDeMentira({ tmdb = {}, origem = {}, desativadas = {}, apelidos = {}, doApp = [] } = {}) {
  const pedidos = []
  return {
    pedidos,
    io: {
      async buscarAtores(nome) { pedidos.push(['busca', nome]); return tmdb[nome] || [] },
      async origemDaPessoa(id) { pedidos.push(['pessoa', id]); return origem[id] || null },
      desativadas: () => desativadas,
      apelidos: () => apelidos,
      dubladoresDoApp: async () => doApp,
    },
  }
}

const midia = {
  chave: 'filme:666277', tipo: 'filme', id: 666277, titulo: 'Vidas Passadas', ano: '2023',
  elenco: [
    { id: 1260481, nome: 'Greta Lee', personagem: 'Nora' },
    { id: 1387126, nome: 'Teo Yoo', personagem: 'Hae Sung' },
    { id: 2564137, nome: 'John Magaro', personagem: 'Arthur' },
  ],
}
const nada = () => []

test('motor: o dublador — do app (sem consultar o TMDB), do TMDB nascido no Brasil, ou pessoa do app', async () => {
  const { io, pedidos } = ioDeMentira({
    doApp: [{ id: 1001, nome: 'Samira Fernandes', obras: 300 }],
    tmdb: { 'Raphael Rossatto': [{ id: 2002, nome: 'Raphael Rossatto', foto: '/r.jpg' }], 'Fulano Gringo': [{ id: 3003, nome: 'Fulano Gringo' }] },
    origem: { 2002: { localNascimento: 'Rio de Janeiro, Brasil' }, 3003: { localNascimento: 'Ohio, USA' } },
  })
  const motor = criarMotorDeImportacao(io)
  const samira = await motor.dubladorNoTmdb({ nome: 'Samira Fernandes' }, [])
  assert.equal(samira.id, 1001)
  assert.equal(pedidos.some(([, n]) => n === 'Samira Fernandes'), false) // o app já tinha: o TMDB nem é consultado
  assert.equal((await motor.dubladorNoTmdb({ nome: 'Raphael Rossatto' }, [])).id, 2002)
  // homônimo nascido fora do Brasil: não liga; vira pessoa do app (sem TMDB)
  const gringo = await motor.dubladorNoTmdb({ nome: 'Fulano Gringo' }, [])
  assert.equal(gringo.id, null)
  assert.equal(gringo.nome, 'Fulano Gringo')
})

test('motor: o apelido aprendido vence; o desativado fica de fora', async () => {
  const { io } = ioDeMentira({
    apelidos: { 'mauro rams': { id: 777, nome: 'Mauro Ramos' } },
    desativadas: { 'mw-wendel-bezera': true },
  })
  const motor = criarMotorDeImportacao(io)
  const mauro = await motor.dubladorNoTmdb({ nome: 'Mauro Rams' }, [])
  assert.equal(mauro.id, 777)
  assert.equal(mauro.corrigidoDe, 'Mauro Rams')
  const lista = await motor.dubladoresNoTmdb({ dubladores: [{ nome: 'Wendel Bezera' }, { nome: 'Mauro Rams' }] }, [])
  assert.deepEqual(lista.map((d) => d.nome), ['Mauro Ramos'])
  assert.deepEqual(lista.desativados, [{ nome: 'Wendel Bezera', motivo: 'desativado no app' }])
})

test('motor: papel, crédito técnico e personagem ficam de fora com o motivo; "A/B" vira duas pessoas', async () => {
  const { io } = ioDeMentira({ doApp: [{ id: 1001, nome: 'Samira Fernandes', obras: 30 }] })
  const motor = criarMotorDeImportacao(io)
  const lista = await motor.dubladoresNoTmdb({ dubladores: [
    { nome: 'Taxista' }, { nome: 'Locução' }, { nome: 'Morador 1' }, { nome: 'Agumon' },
    { nome: 'Samira Fernandes/Carla Pompílio' },
  ] }, [], { personagens: new Set(['agumon']) })
  assert.deepEqual(lista.map((d) => [d.nome, d.corrigidoDe]), [['Samira Fernandes', 'Samira Fernandes/Carla Pompílio'], ['Carla Pompílio', 'Samira Fernandes/Carla Pompílio']])
  assert.deepEqual(lista.desativados.map((d) => d.nome), ['Taxista', 'Locução', 'Morador 1', 'Agumon'])
  assert.match(lista.desativados[3].motivo, /personagem/)
})

test('motor: uma palavra só, sem TMDB nem cadastro, entra com "confira"; quem o app conhece, não', async () => {
  const { io } = ioDeMentira({ doApp: [{ id: 'mw-gottsha', nome: 'Gottsha', obras: 8 }] })
  const motor = criarMotorDeImportacao(io)
  assert.equal((await motor.dubladorNoTmdb({ nome: 'Lacarv' }, [])).confira, true)
  assert.equal((await motor.dubladorNoTmdb({ nome: 'Gottsha' }, [])).confira, false)
})

test('motor: vozes adicionais — o que sai vai em .fora, com o motivo', async () => {
  const { io } = ioDeMentira({})
  const motor = criarMotorDeImportacao(io)
  const vozes = await motor.vozesDaPrevia(['Locução', 'Ana Paula Silva', 'Placas'], 'ficha')
  assert.deepEqual(vozes.map((v) => v.nome), ['Ana Paula Silva'])
  assert.deepEqual(vozes.fora.map((v) => v.nome), ['Locução', 'Placas'])
})

test('motor: montarLinhas — a ficha do DubLanet casa com o elenco e cada linha diz o que muda', async () => {
  const { io } = ioDeMentira({ doApp: [{ id: 1001, nome: 'Samira Fernandes' }, { id: 1002, nome: 'Raphael Rossatto' }] })
  const motor = criarMotorDeImportacao(io)
  const existentes = { 1387126: [{ id: 1002, nome: 'Raphael Rossatto' }] }
  const r = await motor.montarLinhas(
    'Greta Lee (Nora): Samira Fernandes\nTeo Yoo (Hae Sung): Raphael Rossatto\nAn Min-yeong (Mãe do Hae Sung): Angélica Santos',
    midia, (id) => existentes[id] || [], { origem: 'dublanet' },
  )
  const porOriginal = Object.fromEntries(r.linhas.map((l) => [l.linha.original, l]))
  assert.equal(porOriginal['Greta Lee'].situacao, 'novo')
  assert.equal(porOriginal['Greta Lee'].ator.id, 1260481)
  assert.equal(porOriginal['Teo Yoo'].situacao, 'igual') // já cadastrado
  // a mãe NÃO casa com o Hae Sung (correção de 09/12/2026): fica sem ator
  assert.equal(porOriginal['An Min-yeong'].situacao, 'sem-ator')
  assert.ok(r.linhas.every((l) => l.origem === 'dublanet'))
})

test('motor: escolherTopicoDaObra — o tópico lido vira as linhas seguras (sem tópico: o motivo)', async () => {
  const { io } = ioDeMentira({ doApp: [{ id: 1001, nome: 'Samira Fernandes' }, { id: 1003, nome: 'Fulano Brasileiro' }] })
  const motor = criarMotorDeImportacao(io)
  const ficha = 'Greta Lee (Nora): Samira Fernandes\nTeo Yoo (Hae Sung): Fulano Brasileiro\nJohn Magaro (Arthur): Samira Fernandes'
  const topico = { tid: 43616, titulo: 'Vidas Passadas (Past Lives)', anoBate: true }
  const lidas = { topicos: [topico], paraLer: [topico], fichas: new Map([[43616, { ficha, titulo: 'Vidas Passadas' }]]) }
  const r = await motor.escolherTopicoDaObra(midia, lidas, nada, () => null)
  assert.equal(r.fonte.url, 'https://www.dublanet.com.br/comunidade/showthread.php?tid=43616')
  assert.ok(r.seguras.length >= 2)
  assert.ok(r.seguras.every((l) => l.ator && l.marcada))
  const semTopico = await motor.escolherTopicoDaObra(midia, { topicos: [], paraLer: [], fichas: new Map() }, nada, () => null)
  assert.equal(semTopico.motivo, 'sem-topico')
})

test('motor: o estúdio que mudou de nome entra com o nome atual (dublador e ficha)', async () => {
  const { io } = ioDeMentira({})
  io.indiceEstudios = async () => ({ estudios: [{ id: 'wan-marc', nome: 'Wan Marc' }], apelidos: { 'wan-macher': ['wan-marc', 'Wan Macher'] } })
  const motor = criarMotorDeImportacao(io)
  const d = await motor.dubladorNoTmdb({ nome: 'Ana Paula Silva', estudio: 'Wan Macher|direção=X', estudios: ['Wan Macher', 'Delart'] }, [])
  assert.equal(d.estudio, 'Wan Marc')
  assert.deepEqual(d.estudios, ['Wan Marc', 'Delart'])
})

test('motor: o seiyuu fora do elenco ligado pelo código (AniList → Wikidata → TMDB), com nome e foto do TMDB', async () => {
  const { io, pedidos } = ioDeMentira({ origem: { 122193: { nome: 'Hiromi Tsuru', foto: '/h.jpg', area: 'Acting' } } })
  const motor = criarMotorDeImportacao(io)
  const anime = { chave: 'serie:12971', tipo: 'serie', id: 12971, titulo: 'Dragon Ball Z', ano: '1989', elenco: [{ id: 1, nome: 'Masako Nozawa', personagem: 'Goku' }] }
  const texto = 'Hiromi Tsuru (Bulma): Tânia Gaidarji\nMasako Nozawa (Goku): Wendel Bezerra\nOutro Seiyuu (Kuririn): Fulano'
  const r = await motor.montarLinhas(texto, anime, nada, { origem: 'anilist', atoresConhecidos: { 'hiromi tsuru': 122193 } })
  const bulma = r.linhas.find((l) => l.linha.personagem === 'Bulma')
  assert.equal(bulma.ator.id, 122193)
  assert.equal(bulma.ator.nome, 'Hiromi Tsuru')
  assert.equal(bulma.ator.foto, '/h.jpg')
  assert.equal(bulma.ator.foraDoElenco, true)
  assert.equal(bulma.jeito, 'fora-do-elenco')
  assert.equal(r.linhas.find((l) => l.linha.personagem === 'Goku').ator.id, 1) // o elenco vence
  assert.equal(r.linhas.find((l) => l.linha.personagem === 'Kuririn').ator, null) // sem código: segue sem ator
  assert.equal(pedidos.some(([t, n]) => t === 'busca' && n === 'Hiromi Tsuru'), false) // o ator não é procurado pelo nome
})
