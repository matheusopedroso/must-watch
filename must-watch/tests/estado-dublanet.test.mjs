/* O DubLanet fora do ar (dez/2026): services/estadoDublanet.js e a marca `faltaDublanet` na gravação da obra */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { ESPERA_FORA, dublanetFora, dublanetForaAgora, marcarDublanetFora, marcarDublanetNoAr } from '@/services/estadoDublanet'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { entradaDoRegistro } from '@/utils/importacaoLote'

beforeEach(() => marcarDublanetNoAr())

test('a 1ª falha deixa o DubLanet fora por 30 min; depois tenta de novo', () => {
  assert.equal(dublanetForaAgora(1000), null)
  marcarDublanetFora('deadline-exceeded', 1000)
  assert.deepEqual(dublanetForaAgora(1000 + ESPERA_FORA - 1), { desde: 1000, ate: 1000 + ESPERA_FORA, motivo: 'deadline-exceeded' })
  assert.equal(dublanetForaAgora(1000 + ESPERA_FORA), null) // passou a espera: a próxima leitura tenta
  assert.ok(dublanetFora.value) // a barra continua mostrando "fora desde" até uma leitura dar certo
})

test('falhas seguidas mantêm o "desde" da primeira; uma leitura certa limpa', () => {
  marcarDublanetFora('a', 1000)
  marcarDublanetFora('b', 1000 + ESPERA_FORA + 5)
  assert.equal(dublanetFora.value.desde, 1000)
  assert.equal(dublanetFora.value.ate, 1000 + ESPERA_FORA * 2 + 5)
  marcarDublanetNoAr()
  assert.equal(dublanetFora.value, null)
})

const ENTRADA = [{ ator: { id: 1, nome: 'Ator' }, lista: [{ id: 9, nome: 'Dublador' }], anteriores: [] }]
const docDaObra = (extras) => montarGravacoesDublagem('filme:1', ENTRADA, { titulo: 'Filme', tipo: 'filme' }, extras, { apagar: () => 'APAGAR', agora: 5 })
  .gravacoes.find(([c]) => c === 'dublagens/filme:1')[1]

test('a gravação põe a obra na fila (true), tira (false) e não mexe sem a opção', () => {
  assert.equal(docDaObra({ faltaDublanet: true }).faltaDublanet, true)
  assert.equal(docDaObra({ faltaDublanet: false }).faltaDublanet, 'APAGAR')
  assert.equal('faltaDublanet' in docDaObra({}), false)
})

test('o registro do lote mostra a obra que ficou esperando o DubLanet', () => {
  assert.equal(entradaDoRegistro('A', { status: 'importado', atores: 2, dublanetPendente: true }).dublanetPendente, true)
  assert.equal('dublanetPendente' in entradaDoRegistro('A', { status: 'importado', atores: 2 }), false)
})
