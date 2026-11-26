/*
 * O espelho dos vínculos (functions/vinculos.js → alteracoes) diante da compactação do índice do
 * dublador: a entrada enxuta (sem chave/tipo/id) é a MESMA obra — não pode virar "vínculo que saiu".
 * Em 23/11/2026 virou, e a compactação apagou ~130 mil vínculos.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { alteracoes, mesmoNoResumo, mudancasDosEstudios } = require('../functions/vinculos.js')
const { compactarIndiceDublador } = require('../functions/gerado/dublagem.cjs')

const URL = 'https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2Fa.webp?alt=media&token=t'
const antes = {
  nome: 'Mauro Ramos', foto: '/f.jpg',
  obras: {
    'filme:1717|14721': { chave: 'filme:1717', tipo: 'filme', id: 1717, atorId: 14721, atorNome: 'Ator', titulo: 'A Grande Ilusão', estudio: 'Delart', personagem: 'X', personagemImagem: URL, atualizadoEm: 5 },
    'serie:2|7': { chave: 'serie:2', tipo: 'serie', id: 2, atorId: 7, titulo: 'S', estudio: 'Herbert Richers', personagem: 'Y', atualizadoEm: 6 },
  },
}

test('compactar o índice não mexe em nenhum vínculo', () => {
  const r = compactarIndiceDublador(antes, Date.now())
  const depois = { ...antes, obras: r.obras }
  assert.deepEqual(alteracoes('1', antes, depois), [])
})

test('editar uma obra de um índice já enxuto: só ela muda, nada é apagado', () => {
  const enxuto = { ...antes, obras: compactarIndiceDublador(antes, Date.now()).obras }
  const editado = { ...enxuto, obras: { ...enxuto.obras, 'serie:2|7': { ...enxuto.obras['serie:2|7'], personagem: 'Z' } } }
  const lista = alteracoes('1', enxuto, editado)
  assert.equal(lista.length, 1)
  assert.equal(lista[0].novo.personagem, 'Z')
  assert.equal(lista[0].novo.obraChave, 'serie:2')
  assert.equal(mesmoNoResumo(lista[0]), false)
  // no resumo do estúdio: o par é regravado, nenhum é apagado
  const APAGAR = Symbol('apagar')
  const partes = [...mudancasDosEstudios(lista, APAGAR, 1).values()]
  assert.equal(partes.length, 1)
  assert.ok(!Object.values(partes[0].dados.pares).includes(APAGAR))
})
