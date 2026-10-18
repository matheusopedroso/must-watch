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
  assert.equal(v.titulo, 'Com a voz de Guilherme Briggs')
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
