/* Cartões de divulgação: números, textos e o que cada modelo leva (utils/cartaoDivulgacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FORMATOS, MODELOS, codigoValido, dadosDaDivulgacao, nomeDoArquivo, numeroDeDivulgacao, numerosDaBase, obrasDaVoz, posteresDoMosaico, preencher,
} from '@/utils/cartaoDivulgacao'

test('numeroDeDivulgacao: arredonda para baixo com "+", exato abaixo de 100', () => {
  assert.equal(numeroDeDivulgacao(12347), '12.300+')
  assert.equal(numeroDeDivulgacao(224), '220+')
  assert.equal(numeroDeDivulgacao(1000), '1.000+')
  assert.equal(numeroDeDivulgacao(87), '87')
  assert.equal(numeroDeDivulgacao(0), null)
  assert.equal(numeroDeDivulgacao(undefined), null)
})

test('numerosDaBase: títulos, vozes (o maior dos dois índices) e estúdios; zero sai', () => {
  assert.deepEqual(numerosDaBase({ cobertura: { obras: 12347, dubladores: 3100 }, dubladores: 3215, estudios: 224 }), [
    { valor: '12.300+', rotulo: 'TÍTULOS COM DUBLAGEM' },
    { valor: '3.200+', rotulo: 'VOZES BRASILEIRAS' },
    { valor: '220+', rotulo: 'ESTÚDIOS DE DUBLAGEM' },
  ])
  assert.deepEqual(numerosDaBase({ dubladores: 40 }), [{ valor: '40', rotulo: 'VOZES BRASILEIRAS' }])
  assert.deepEqual(numerosDaBase(), [])
})

test('pôsteres, obras da voz e {nome}', () => {
  assert.deepEqual(posteresDoMosaico([{ poster: '/a' }, { poster: '/a' }, { poster: null }, { poster: '/b' }]), ['/a', '/b'])
  assert.deepEqual(obrasDaVoz({ obras: [{ poster: '/p', personagem: 'Shrek' }, { poster: null }, { poster: '/q', titulo: 'Filme' }] }),
    [{ poster: '/p', personagem: 'Shrek' }, { poster: '/q', personagem: 'Filme' }])
  assert.equal(preencher('Com a voz de {nome}', { nome: 'Mauro Ramos' }), 'Com a voz de Mauro Ramos')
})

test('dadosDaDivulgacao: cada modelo leva o seu bloco; textos editados valem', () => {
  const app = dadosDaDivulgacao({ modelo: 'app', formato: 'story', posteres: ['/a', '/b'] })
  assert.equal(app.titulo, MODELOS[0].titulo)
  assert.deepEqual(app.tamanho, FORMATOS.story)
  assert.equal(app.recursos.length, 3)
  assert.deepEqual(app.posteres, ['/a', '/b'])
  assert.equal(app.dominio, 'mustwatch.com.br')

  const editado = dadosDaDivulgacao({ modelo: 'app', textos: { titulo: '  Novo   título ', chamada: '' } })
  assert.equal(editado.titulo, 'Novo título')
  assert.equal(editado.chamada, '')
  assert.equal(dadosDaDivulgacao({ modelo: 'app', textos: { titulo: ' ' } }), null) // sem título, não gera

  const numeros = [{ valor: '1', rotulo: 'A' }, { valor: '2', rotulo: 'B' }, { valor: '3', rotulo: 'C' }, { valor: '4', rotulo: 'D' }]
  assert.equal(dadosDaDivulgacao({ modelo: 'numeros', numeros }).numeros.length, 3)
  assert.equal(dadosDaDivulgacao({ modelo: 'numeros', numeros: [] }), null)

  const voz = { nome: 'Guilherme Briggs', foto: '/gb', obras: [{ poster: '/p', personagem: 'Buzz' }] }
  const v = dadosDaDivulgacao({ modelo: 'voz', formato: 'quadrado', voz })
  assert.equal(v.titulo, 'Guilherme Briggs')
  assert.equal(v.subtitulo, 'Uma voz, muitos personagens')
  assert.equal(app.subtitulo, '')
  assert.deepEqual(v.voz, { nome: 'Guilherme Briggs', foto: '/gb', obras: [{ poster: '/p', personagem: 'Buzz' }] })
  assert.equal(dadosDaDivulgacao({ modelo: 'voz', voz: null }), null)
  assert.equal(dadosDaDivulgacao({ modelo: 'inexistente', formato: 'x' }).modelo, 'app')
  assert.equal(nomeDoArquivo(v), 'must-watch-voz-guilherme-briggs-quadrado')
  assert.equal(nomeDoArquivo(app), 'must-watch-app-story')
})

test('convite: {para} com o primeiro nome (ou some), código válido e o link do QR', () => {
  assert.equal(preencher('{para}, seu convite chegou', null, { para: 'Ana Lima' }), 'Ana, seu convite chegou')
  assert.equal(preencher('{para}, seu convite chegou', null, { para: 'Ana, grupo de dublagem' }), 'Ana, seu convite chegou')
  assert.equal(preencher('{para}, seu convite chegou', null, { para: '' }), 'Seu convite chegou')
  assert.ok(codigoValido(' mw-abcd-efgh '))
  assert.ok(!codigoValido('MW-ABCD'))
  const c = dadosDaDivulgacao({ modelo: 'convite', formato: 'story', convite: { codigo: 'mw-abcd-efgh', para: 'Bia', link: 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH' } })
  assert.equal(c.titulo, 'Bia, seu convite chegou')
  assert.deepEqual(c.convite, { codigo: 'MW-ABCD-EFGH', link: 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH', endereco: 'mustwatch.com.br/entrar' })
  assert.equal(nomeDoArquivo(c), 'must-watch-convite-mw-abcd-efgh-story')
  assert.equal(dadosDaDivulgacao({ modelo: 'convite', convite: { codigo: 'errado', link: 'x' } }), null)
})

test('uma voz: personagens sem repetir, atores diferentes primeiro, busca sem acento', async () => {
  const { obrasParaEscolher, escolhaInicialDeObras, buscarVozes } = await import('@/utils/cartaoDivulgacao')
  const obras = obrasParaEscolher([
    { chave: 'filme:1', titulo: 'Toy Story', poster: '/a', personagem: 'Buzz', atorId: 10 },
    { chave: 'filme:2', titulo: 'Toy Story 2', poster: '/b', personagem: 'Buzz', atorId: 10 },
    { chave: 'filme:2', titulo: 'Toy Story 2', poster: '/b', personagem: 'buzz', atorId: 10 }, // mesmo papel, mesma obra
    { chave: 'filme:3', titulo: 'Sem pôster', poster: null, personagem: 'X', atorId: 11 },
    { chave: 'filme:4', titulo: 'Shrek', poster: '/c', personagem: 'Burro', atorId: 12 },
    { chave: 'filme:5', titulo: 'Sem papel', poster: '/d', personagem: '', atorId: 13 },
  ])
  assert.deepEqual(obras.map((o) => o.chave), ['filme:1', 'filme:2', 'filme:4'])
  assert.deepEqual(escolhaInicialDeObras(obras, 2), ['filme:1|Buzz', 'filme:4|Burro'])
  const lista = [{ id: 1, nome: 'Guilherme Briggs', obras: 300 }, { id: 2, nome: 'Ângela Bonatti', obras: 50 }, { id: 3, nome: 'Briggs Júnior', obras: 2 }]
  assert.deepEqual(buscarVozes(lista, 'briggs').map((d) => d.id), [3, 1]) // começa com o termo vem antes
  assert.deepEqual(buscarVozes(lista, 'angela').map((d) => d.id), [2])
  assert.deepEqual(buscarVozes(lista, 'b'), [])
})

test('dublagens de um título: estúdio, ano e as primeiras vozes de cada versão', async () => {
  const { versoesDoCartao, dadosDaDivulgacao } = await import('@/utils/cartaoDivulgacao')
  const versoes = [{ id: 'v1', estudio: 'Megassom', ano: '1995' }, { id: 'v2', estudio: 'Double Sound / (1ª-2ª Temporada)', ano: '1998' }]
  const atores = {
    10: { lista: [{ nome: 'Nelson Machado', versoes: ['v1'] }, { nome: 'Marcelo Coutinho', versoes: ['v2'] }] },
    11: { lista: [{ nome: 'Fulana', versoes: ['v1', 'v2'] }] },
    99: { lista: [{ nome: 'Fora do elenco', versoes: ['v1'] }] },
  }
  const elenco = [{ id: 10, nome: 'Chris Sarandon', personagem: 'Jack Skellington' }, { id: 11, nome: 'Catherine O\'Hara', personagem: 'Sally' }, { id: 12, nome: 'Sem voz', personagem: 'X' }]
  const r = versoesDoCartao({ atores, elenco, versoes })
  assert.deepEqual(r, [
    { id: 'v1', estudio: 'Megassom', ano: '1995', linhas: [{ personagem: 'Jack Skellington', dublador: 'Nelson Machado' }, { personagem: 'Sally', dublador: 'Fulana' }] },
    { id: 'v2', estudio: 'Double Sound', ano: '1998', linhas: [{ personagem: 'Jack Skellington', dublador: 'Marcelo Coutinho' }, { personagem: 'Sally', dublador: 'Fulana' }] },
  ])
  assert.deepEqual(versoesDoCartao({ atores, elenco, versoes: [versoes[0]] }), []) // uma dublagem só
  const d = dadosDaDivulgacao({ modelo: 'versoes', obra: { titulo: 'O Estranho Mundo de Jack', ano: '1993', poster: '/j', versoes: r } })
  assert.equal(d.titulo, 'O Estranho Mundo de Jack')
  assert.equal(d.subtitulo, '2 dublagens brasileiras')
  // o subtítulo também se edita (e pode ficar vazio)
  assert.equal(dadosDaDivulgacao({ modelo: 'versoes', textos: { subtitulo: '' }, obra: { titulo: 'X', versoes: r } }).subtitulo, '')
  assert.equal(d.obra.versoes.length, 2)
  assert.equal(dadosDaDivulgacao({ modelo: 'versoes', obra: null }), null)
})
