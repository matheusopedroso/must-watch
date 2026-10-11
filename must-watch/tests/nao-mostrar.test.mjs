import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LIMITE_TITULOS,
  NAO_MOSTRAR_PADRAO,
  alternarGenero,
  estaOculto,
  mostrarTitulo,
  nadaEscondido,
  ocultarTitulo,
  semOcultos,
} from '../src/utils/naoMostrar.js'

const terror = { chave: 'filme:1', titulo: 'A Casa', generoIds: [27, 53] }
const comedia = { chave: 'filme:2', titulo: 'O Vizinho', generoIds: [35] }
const semGenero = { chave: 'serie:3', titulo: 'Sem gênero' }

test('sem nada bloqueado, a lista volta igual (e é o MESMO array)', () => {
  const lista = [terror, comedia]
  assert.equal(semOcultos(lista, NAO_MOSTRAR_PADRAO), lista, 'não cria array novo à toa')
  assert.equal(nadaEscondido(NAO_MOSTRAR_PADRAO), true)
})

test('gênero bloqueado tira o título da lista', () => {
  const nm = alternarGenero(NAO_MOSTRAR_PADRAO, 27, true)
  assert.deepEqual(semOcultos([terror, comedia, semGenero], nm), [comedia, semGenero])
  assert.equal(estaOculto(terror, nm), true)
  assert.equal(estaOculto(comedia, nm), false)
  assert.equal(nadaEscondido(nm), false)
})

test('basta um gênero bater (o título tem vários)', () => {
  const nm = alternarGenero(NAO_MOSTRAR_PADRAO, 53, true) // suspense, o segundo gênero de "A Casa"
  assert.equal(estaOculto(terror, nm), true)
})

test('desbloquear devolve o gênero', () => {
  let nm = alternarGenero(NAO_MOSTRAR_PADRAO, 27, true)
  nm = alternarGenero(nm, 27, false)
  assert.deepEqual(nm.generos, [])
  assert.equal(estaOculto(terror, nm), false)
})

test('bloquear duas vezes não duplica, e desbloquear o que não está não mexe', () => {
  const nm = alternarGenero(NAO_MOSTRAR_PADRAO, 27, true)
  assert.equal(alternarGenero(nm, 27, true), nm)
  assert.equal(alternarGenero(NAO_MOSTRAR_PADRAO, 99, false), NAO_MOSTRAR_PADRAO)
})

test('esconder um título guarda o nome junto (a tela de ajustes não consulta o TMDB)', () => {
  const nm = ocultarTitulo(NAO_MOSTRAR_PADRAO, terror)
  assert.deepEqual(nm.titulos, [{ chave: 'filme:1', titulo: 'A Casa' }])
  assert.equal(estaOculto(terror, nm), true)
  assert.deepEqual(semOcultos([terror, comedia], nm), [comedia])
})

test('esconder o mesmo título de novo não duplica; mostrar desfaz', () => {
  const nm = ocultarTitulo(NAO_MOSTRAR_PADRAO, terror)
  assert.equal(ocultarTitulo(nm, terror), nm)
  assert.deepEqual(mostrarTitulo(nm, 'filme:1').titulos, [])
  assert.equal(mostrarTitulo(nm, 'filme:999'), nm, 'chave que não está lá não mexe')
})

test('título sem chave é ignorado', () => {
  assert.equal(ocultarTitulo(NAO_MOSTRAR_PADRAO, { titulo: 'sem chave' }), NAO_MOSTRAR_PADRAO)
  assert.equal(ocultarTitulo(NAO_MOSTRAR_PADRAO, null), NAO_MOSTRAR_PADRAO)
})

test('a lista de escondidos tem teto (o documento de configurações não engorda sem fim)', () => {
  let nm = NAO_MOSTRAR_PADRAO
  for (let i = 0; i < LIMITE_TITULOS + 25; i++) {
    nm = ocultarTitulo(nm, { chave: `filme:${i}`, titulo: `T${i}` })
  }
  assert.equal(nm.titulos.length, LIMITE_TITULOS)
  assert.equal(nm.titulos.at(-1).chave, `filme:${LIMITE_TITULOS + 24}`, 'os mais novos ficam')
})

test('entradas estranhas não quebram o filtro', () => {
  const nm = { generos: [27], titulos: [{ chave: 'filme:1' }] }
  assert.deepEqual(semOcultos([], nm), [])
  assert.deepEqual(semOcultos(null, nm), [])
  assert.equal(estaOculto(null, nm), false)
  assert.equal(estaOculto(terror, null), false)
})
