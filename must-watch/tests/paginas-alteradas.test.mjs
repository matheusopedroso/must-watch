/* Páginas que mudaram na wiki desde a importação (Auditoria) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CHAVE_EDICOES_VISTAS, LIMITE_GUARDADAS, alteradasPendentes, blocosDePaginas, compararEdicoes, edicaoDeRobo,
  linkDaMudanca, registrarEdicaoVista, resultadoParaGuardar, situacaoDoVinculo, vistosAtuais,
} from '@/utils/paginasAlteradas'

const v = (chave, pagina, revid = null, importadoEm = null) => ({ chave, tipo: 'filme', id: Number(chave.split(':')[1]), pagina, revid, importadoEm })

test('situação: pelo revid gravado; nas antigas, pela data da importação', () => {
  assert.equal(situacaoDoVinculo(v('filme:1', 'A', 10), { revid: 10, em: 5 }), 'igual')
  assert.equal(situacaoDoVinculo(v('filme:1', 'A', 10), { revid: 12, em: 5 }), 'mudou')
  // sem revid: compara a data da última edição com a da importação
  assert.equal(situacaoDoVinculo(v('filme:1', 'A', null, 100), { revid: 12, em: 200 }), 'mudou')
  assert.equal(situacaoDoVinculo(v('filme:1', 'A', null, 100), { revid: 12, em: 50 }), 'igual')
  assert.equal(situacaoDoVinculo(v('filme:1', 'A'), { revid: 12, em: 50 }), 'sem-referencia')
  assert.equal(situacaoDoVinculo(v('filme:1', 'A', 10), null), 'sem-pagina')
})

test('blocos de 50 sem repetir a página (duas obras na mesma página = 1 consulta)', () => {
  const vinculos = [...Array.from({ length: 120 }, (_, i) => v(`filme:${i}`, `P${i}`)), v('filme:999', 'P0')]
  const blocos = blocosDePaginas(vinculos)
  assert.deepEqual(blocos.map((b) => b.length), [50, 50, 20])
})

test('compara: só o que a wiki respondeu; pessoas antes dos robôs, mais recentes primeiro', () => {
  const vinculos = [
    v('filme:1', 'Duna', 10), v('filme:2', 'Aladdin', 20), v('filme:3', 'Antiga', null, 100),
    v('filme:4', 'Apagada', 5), v('filme:5', 'Sem data'), v('filme:6', 'Robô', 7), v('filme:7', 'Fora do ar', 1),
  ]
  const edicoes = new Map([
    ['Duna', { revid: 10, em: 900 }],
    ['Aladdin', { revid: 25, em: 500, usuario: 'Fulano' }],
    ['Antiga', { revid: 3, em: 700, usuario: 'Beltrana' }],
    ['Sem data', { revid: 2, em: 1 }],
    ['Robô', { revid: 9, em: 999, usuario: 'FANDOMbot' }],
  ])
  const consultadas = new Set(['Duna', 'Aladdin', 'Antiga', 'Apagada', 'Sem data', 'Robô'])
  const r = compararEdicoes(vinculos, edicoes, consultadas)
  assert.deepEqual(r.alteradas.map((a) => a.chave), ['filme:3', 'filme:2', 'filme:6'])
  assert.equal(r.iguais, 1)
  assert.equal(r.semReferencia, 1)
  assert.equal(r.semPagina, 1)
  assert.equal(r.naoLidas, 1) // o bloco que falhou não vira "não existe mais"
  assert.equal(edicaoDeRobo({ usuario: 'FANDOMbot' }), true)
  assert.equal(edicaoDeRobo({ usuario: 'Botafoguense' }), false)
})

test('vistas: reimportada/dispensada some até a página mudar de novo; o índice alcançou, sai do guardado', () => {
  const alteradas = [{ ...v('filme:2', 'Aladdin', 20), edicao: { revid: 25 } }, { ...v('filme:3', 'X', 1), edicao: { revid: 4 } }]
  assert.deepEqual(alteradasPendentes(alteradas, { 'filme:2': 25 }).map((a) => a.chave), ['filme:3'])
  assert.deepEqual(alteradasPendentes(alteradas, { 'filme:2': 22 }).map((a) => a.chave), ['filme:2', 'filme:3'])
  // a rotina regravou o revid 25 no índice: o visto não precisa mais ficar guardado
  assert.deepEqual(vistosAtuais({ 'filme:2': 25, 'filme:3': 4 }, [v('filme:2', 'Aladdin', 25), v('filme:3', 'X', 1)]), { 'filme:3': 4 })
})

test('guarda até o limite e monta os links da wiki', () => {
  const muitas = Array.from({ length: LIMITE_GUARDADAS + 5 }, (_, i) => ({ chave: `filme:${i}` }))
  const g = resultadoParaGuardar({ alteradas: muitas, iguais: 0 }, 9)
  assert.equal(g.alteradas.length, LIMITE_GUARDADAS)
  assert.equal(g.cortadas, 5)
  assert.equal(g.em, 9)
  assert.equal(linkDaMudanca('Aladdin (2019)', 20), 'https://dublagem.fandom.com/index.php?title=Aladdin_(2019)&diff=cur&oldid=20')
  assert.equal(linkDaMudanca('Duna', null), 'https://dublagem.fandom.com/index.php?title=Duna&action=history')
})

test('registrar a edição vista (depois de reimportar) junta com as que já estavam', () => {
  const guardado = new Map()
  globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, val) => guardado.set(k, String(val)) }
  try {
    registrarEdicaoVista('filme:1', 10)
    registrarEdicaoVista('filme:2', 20)
    registrarEdicaoVista('filme:3', null) // sem revid: nada
    assert.deepEqual(JSON.parse(guardado.get(CHAVE_EDICOES_VISTAS)), { 'filme:1': 10, 'filme:2': 20 })
  } finally {
    delete globalThis.localStorage
  }
})
