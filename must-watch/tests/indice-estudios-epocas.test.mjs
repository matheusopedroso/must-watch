import test from 'node:test'
import assert from 'node:assert/strict'
import { aplicarNoIndiceEstudios, lerEpocasEstudios, montarIndiceEstudios } from '@/utils/indiceEstudios'

test('índice: a rotina monta as épocas dos nomes antigos com período (desativado não entra)', () => {
  const doc = montarIndiceEstudios([
    { id: 'delart', dados: { nome: 'Delart', nomesAntigos: ['Rivaton (1959–1971)', 'Tecnisom (1971–1984)', 'De La Riva Studios'] } },
    { id: 'velho', dados: { nome: 'Velho', desativado: true, nomesAntigos: ['Outro (1990–1991)'] } },
  ], 1)
  assert.deepEqual(doc.epocas, { rivaton: ['delart', '1959–1971'], tecnisom: ['delart', '1971–1984'] })
  assert.deepEqual(lerEpocasEstudios(doc), { rivaton: '1959–1971', tecnisom: '1971–1984' })
})

test('índice: salvar um estúdio troca só as épocas dele; sem nomesAntigos na mudança, mantém', () => {
  const base = montarIndiceEstudios([
    { id: 'delart', dados: { nome: 'Delart', nomesAntigos: ['Tecnisom (1971–1984)'] } },
    { id: 'unidub', dados: { nome: 'Iyuno Brasil', nomesAntigos: ['UniDub (2011–2024)'] } },
  ], 1)
  const trocado = aplicarNoIndiceEstudios(base, [{ id: 'delart', nome: 'Delart', nomesAntigos: ['Rivaton (1959–1971)'] }], 2)
  assert.deepEqual(lerEpocasEstudios(trocado), { unidub: '2011–2024', rivaton: '1959–1971' })
  const mantido = aplicarNoIndiceEstudios(trocado, [{ id: 'delart', nome: 'Delart', logo: 'x' }], 3)
  assert.deepEqual(lerEpocasEstudios(mantido), lerEpocasEstudios(trocado))
  assert.deepEqual(lerEpocasEstudios(aplicarNoIndiceEstudios(mantido, [{ id: 'delart', remover: true }], 4)), { unidub: '2011–2024' })
  assert.deepEqual(lerEpocasEstudios({}), {})
})
