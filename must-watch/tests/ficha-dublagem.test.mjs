/*
 * A ficha da dublagem (utils/fichaDublagem.js): o nome da época de cada versão (estúdio que mudou de nome).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('nome da época (30/12/2026): a versão guarda com que nome foi creditada ("Tecnisom") e mostra "Tecnisom (hoje Delart)"', async () => {
  const { limparVersao, rotuloVersao, versaoComNomeDaEpoca, versaoParaEdicao, normalizarFicha } = await import('@/utils/fichaDublagem')
  // a limpeza da ficha não joga fora o nome da época
  assert.deepEqual(limparVersao({ estudio: 'Delart', creditado: 'Tecnisom', ano: '1985' }), { estudio: 'Delart', ano: '1985', creditado: 'Tecnisom' })
  // só o nome da época não é versão
  assert.deepEqual(normalizarFicha({ versoes: [{ creditado: 'Tecnisom' }] }).versoes, [])
  // o rótulo da versão
  assert.equal(rotuloVersao({ estudio: 'Delart', creditado: 'Tecnisom', ano: '1985' }, 0), 'Tecnisom (hoje Delart) · 1985')
  assert.equal(rotuloVersao({ estudio: 'Delart', creditado: 'Tecnisom' }, 1, true), 'Tecnisom (hoje Delart) - 2ª Dublagem')
  assert.equal(rotuloVersao({ estudio: 'Delart', creditado: 'delart', ano: '2015' }, 0), 'Delart · 2015') // o mesmo nome: sem "hoje"
  // o Transferir de quem mudou de nome: o estúdio vira o atual e o da época fica (o primeiro nome da época vence)
  assert.deepEqual(versaoComNomeDaEpoca({ id: 'v1', estudio: 'Tecnisom', ano: '1985' }, 'Delart'), { id: 'v1', estudio: 'Delart', ano: '1985', creditado: 'Tecnisom' })
  assert.deepEqual(versaoComNomeDaEpoca({ estudio: 'Rivaton', creditado: 'Tecnisom' }, 'Delart'), { estudio: 'Delart', creditado: 'Tecnisom' })
  // a edição da ficha leva o nome da época junto (não some ao salvar)
  assert.equal(versaoParaEdicao({ estudio: 'Delart', creditado: 'Tecnisom' }).creditado, 'Tecnisom')
})

test('juntarFichas: a reimportação com o nome da época ("Tecnisom") cai na versão de hoje (Delart), sem duplicar', async () => {
  const { juntarFichas } = await import('@/utils/fichaDublagem')
  const atual = { versoes: [{ id: 'v1', estudio: 'Delart', creditado: 'Tecnisom', ano: '1985' }, { id: 'v2', estudio: 'Delart', ano: '2015' }] }
  const { ficha, mapa } = juntarFichas(atual, { versoes: [{ id: 'w1', estudio: 'Tecnisom', ano: '1985', direcao: 'Mário Monjardim' }] })
  assert.equal(ficha.versoes.length, 2)
  assert.deepEqual(Object.values(mapa), ['v1']) // a que chegou foi para a v1 (a de 1985)
  assert.equal(ficha.versoes[0].direcao, 'Mário Monjardim')
  assert.equal(ficha.versoes[0].creditado, 'Tecnisom')
})

test('aba da versão com o nome da época e sem ano mostra o período do nome antigo', async () => {
  const { versoesParaExibir } = await import('@/utils/fichaDublagem')
  const epocas = { tecnisom: '1971–1984' }
  const [sem, com] = versoesParaExibir([
    { id: 'v1', estudio: 'Delart', creditado: 'Tecnisom' },
    { id: 'v2', estudio: 'Herbert Richers', creditado: 'Tecnisom', ano: '1978' },
  ], [], { epocas })
  assert.equal(sem.rotulo, 'Tecnisom (hoje Delart) · 1971–1984')
  assert.equal(com.rotulo, 'Tecnisom (hoje Herbert Richers) · 1978') // o ano da ficha ganha do período
  assert.equal(versoesParaExibir([{ id: 'v1', estudio: 'Delart', creditado: 'Tecnisom' }])[0].rotulo, 'Tecnisom (hoje Delart)')
})
