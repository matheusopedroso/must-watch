/* Cartão de compartilhar do dublador: o que entra na imagem (utils/cartaoDublador.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atoresDoCartao, dadosDoDublador, numerosDoDublador, posteresDoDublador, temCartaoDublador } from '@/utils/cartaoDublador'

const titulo = (n, ano, poster = `/p${n}.jpg`) => ({ chave: `filme:${n}`, titulo: `F${n}`, ano: String(ano), poster })
const titulos = [titulo(1, 2001), titulo(2, 2024), titulo(3, 2010), titulo(4, 2019, null), titulo(5, 2022), titulo(6, 2015), titulo(7, 2020), titulo(8, 2018)]
const dublagens = [
  { chave: 'filme:1', atorId: 1, personagem: 'Thor' },
  { chave: 'filme:2', atorId: 1, personagem: 'Thor' },
  { chave: 'filme:3', atorId: 2, personagem: 'Homem-Aranha / Peter' },
]

test('pôsteres: primeiro os que eu vi, depois os lançamentos mais novos, sem repetir, até 6', () => {
  const jaVi = (c) => c === 'filme:3' || c === 'filme:1'
  assert.deepEqual(posteresDoDublador(titulos, jaVi), ['/p1.jpg', '/p3.jpg', '/p2.jpg', '/p5.jpg', '/p7.jpg', '/p8.jpg'])
  assert.deepEqual(posteresDoDublador(titulos, () => false, 2), ['/p2.jpg', '/p5.jpg'])
  assert.deepEqual(posteresDoDublador([], () => true), [])
})

test('números: títulos, atores e personagens, no singular quando é um', () => {
  assert.deepEqual(numerosDoDublador(dublagens), [
    { valor: '3', rotulo: 'TÍTULOS DUBLADOS' },
    { valor: '2', rotulo: 'ATORES DUBLADOS' },
    { valor: '3', rotulo: 'PERSONAGENS' },
  ])
  assert.deepEqual(numerosDoDublador([{ chave: 'filme:1', atorId: 1, personagem: 'X' }]).map((n) => n.rotulo), ['TÍTULO DUBLADO', 'ATOR DUBLADO', 'PERSONAGEM'])
  assert.deepEqual(numerosDoDublador([{ chave: 'filme:1' }]).map((n) => n.rotulo), ['TÍTULO DUBLADO']) // zero sai
  assert.deepEqual(numerosDoDublador(), [])
})

test('atores: os 3 primeiros, com quantos títulos', () => {
  const grupos = [{ nome: 'Chris Hemsworth', foto: '/c.jpg', obras: [1, 2] }, { nome: ' Tom Holland ', obras: [1] }, { nome: '' }, { nome: 'A', obras: [] }, { nome: 'B', obras: [] }]
  assert.deepEqual(atoresDoCartao(grupos), [
    { nome: 'Chris Hemsworth', foto: '/c.jpg', texto: '2 títulos' },
    { nome: 'Tom Holland', foto: null, texto: '1 título' },
    { nome: 'A', foto: null, texto: '0 títulos' },
  ])
})

test('dadosDoDublador: primeira pessoa, perfil e cor; sem dublagem não há cartão', () => {
  const d = dadosDoDublador({
    pessoa: { nome: 'Felipe Drummond ', foto: '/f.jpg' }, dublagens, titulos, atoresDublados: [{ nome: 'Chris', obras: [1, 2] }],
    jaVi: (c) => c === 'filme:1' || c === 'filme:2', perfil: { nome: 'Matheus', sobrenome: 'P.' }, cor: '#4aa3df',
  })
  assert.equal(d.nome, 'Felipe Drummond')
  assert.equal(d.titulo, 'Felipe Drummond')
  assert.equal(d.linha, 'Já vi 2 títulos com essa voz')
  assert.equal(d.pessoa, 'Matheus P.')
  assert.equal(d.cor, '#4aa3df')
  assert.equal(d.posteres[0], '/p1.jpg')
  assert.equal(temCartaoDublador(d), true)

  const nada = dadosDoDublador({ pessoa: { nome: 'X' }, dublagens, titulos })
  assert.equal(nada.linha, null) // não viu nenhum: a linha some
  assert.equal(nada.pessoa, null)
  assert.equal(dadosDoDublador({ pessoa: { nome: 'X' }, dublagens: [] }), null)
  assert.equal(dadosDoDublador(), null)
  assert.equal(temCartaoDublador(null), false)
})
