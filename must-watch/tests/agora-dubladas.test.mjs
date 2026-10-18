/* "Agora com dublagem": títulos guardados que ganharam voz no app (utils/agoraDubladas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atualizarAgoraDubladas, avisosDeAgoraDubladas, titulosGuardados } from '@/utils/agoraDubladas'
import { AVISOS_PADRAO, TIPOS_AVISO, destinoDoAviso, gerarAvisos, quandoSaiu } from '@/utils/avisos'

const DIA = 86_400_000
const agora = new Date(2026, 9, 18, 12).getTime()
const titulos = titulosGuardados(
  [{ chave: 'filme:1', titulo: 'Um', poster: '/1' }, { chave: 'filme:2', titulo: 'Dois' }],
  [{ chave: 'filme:1', titulo: 'Repetido' }, { tipo: 'serie', id: 9, titulo: 'Nove' }],
)

test('titulosGuardados: junta listas sem repetir e aceita só tipo e id', () => {
  assert.deepEqual(titulos.map((t) => t.chave), ['filme:1', 'filme:2', 'serie:9'])
  assert.equal(titulos[0].titulo, 'Um')
  assert.deepEqual(titulos[2], { chave: 'serie:9', tipo: 'serie', id: 9, titulo: 'Nove', poster: null })
})

test('primeira vez só anota; depois, quem ganhou voz vira aviso por 7 dias', () => {
  const primeira = atualizarAgoraDubladas(null, { titulos, dubladas: new Set(['f1']), agora })
  assert.deepEqual(primeira, { semDublagem: ['filme:2', 'serie:9'], novas: [] })

  const depois = atualizarAgoraDubladas(primeira, { titulos, dubladas: new Set(['f1', 's9']), agora: agora + DIA })
  assert.deepEqual(depois.semDublagem, ['filme:2'])
  assert.deepEqual(depois.novas.map((n) => [n.chave, n.desde]), [['serie:9', agora + DIA]])

  // de novo no mesmo dia: não duplica
  assert.equal(atualizarAgoraDubladas(depois, { titulos, dubladas: new Set(['f1', 's9']), agora: agora + DIA }).novas.length, 1)
  // passados 7 dias, some
  assert.equal(atualizarAgoraDubladas(depois, { titulos, dubladas: new Set(['f1', 's9']), agora: agora + 9 * DIA }).novas.length, 0)
  // tirou o título da lista: o aviso some
  assert.equal(atualizarAgoraDubladas(depois, { titulos: titulos.slice(0, 2), dubladas: new Set(['f1', 's9']), agora: agora + DIA }).novas.length, 0)
  // título que já entrou dublado na lista não é novidade
  const comNovo = [...titulos, { chave: 'filme:5', tipo: 'filme', id: 5, titulo: 'Cinco', poster: null }]
  assert.equal(atualizarAgoraDubladas(depois, { titulos: comNovo, dubladas: new Set(['f1', 's9', 'f5']), agora: agora + DIA }).novas.length, 1)
})

test('índice vazio não muda nada (senão tudo viraria novidade depois)', () => {
  const estado = { semDublagem: ['filme:2'], novas: [] }
  assert.equal(atualizarAgoraDubladas(estado, { titulos, dubladas: new Set(), agora }), estado)
  assert.equal(atualizarAgoraDubladas(null, { titulos, dubladas: null, agora }), null)
})

test('vira aviso da lista: tipo próprio, ligado por padrão, abre o título, "Entrou hoje"', () => {
  assert.ok(TIPOS_AVISO.some((t) => t.id === 'dublada'))
  assert.equal(AVISOS_PADRAO.dublada, true)
  const [a] = avisosDeAgoraDubladas([{ chave: 'serie:9', tipo: 'serie', id: 9, titulo: 'Nove', poster: '/9', desde: agora }], agora)
  assert.deepEqual({ chave: a.chave, tipo: a.tipo, rotulo: a.rotulo, dias: a.dias, imagem: a.imagem }, { chave: 'dublada:serie:9', tipo: 'dublada', rotulo: 'Agora com dublagem no app', dias: 0, imagem: '/9' })
  assert.equal(destinoDoAviso(a), null)
  assert.equal(quandoSaiu(0, 'dublada'), 'Entrou hoje')
  assert.equal(gerarAvisos({ dubladas: [a], agora }).length, 1)
  assert.equal(gerarAvisos({ dubladas: [a], agora, tipos: { ...AVISOS_PADRAO, dublada: false } }).length, 0)
})
