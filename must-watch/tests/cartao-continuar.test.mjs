import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  aplicarProgressoNaFila,
  cartaoDaSerie,
  cartaoDoProgresso,
  dataFutura,
  destinoDoCartao,
  formatarDuracao,
  opcoesDoCartao,
  ordenarFila,
  progressoDeFora,
  seriesManuais,
} from '../src/utils/cartaoContinuar.js'

const HOJE = new Date(2026, 9, 12, 15)

test('duração: minutos, horas e o vazio', () => {
  assert.equal(formatarDuracao(47), '47 min')
  assert.equal(formatarDuracao(112), '1 h 52 min')
  assert.equal(formatarDuracao(120), '2 h')
  assert.equal(formatarDuracao(0), '')
  assert.equal(formatarDuracao(null), '')
})

test('data futura: só quando o episódio ainda não saiu', () => {
  assert.equal(dataFutura('2026-10-20', HOJE), '20/10')
  assert.equal(dataFutura('2026-10-12', HOJE), null)
  assert.equal(dataFutura('2026-01-01', HOJE), null)
  assert.equal(dataFutura(null, HOJE), null)
})

test('série: cartão do próximo episódio, com a data do último episódio ASSISTIDO', () => {
  const grupo = { serieChave: 'serie:50', id: 50, episodios: [{ temporada: 2, episodio: 4, quando: 300 }, { temporada: 1, episodio: 9, quando: 900 }] }
  const proximo = { serie: { name: 'Série', poster_path: '/p.jpg', backdrop_path: '/b.jpg' }, temporada: 2, episodio: { numero: 5, nome: 'O retorno', duracao: 47, imagem: '/e.jpg', data: '2026-10-20' } }
  const c = cartaoDaSerie(grupo, proximo, { quando: 500 }, HOJE)
  assert.equal(c.etiqueta, 'T2 · E5')
  assert.equal(c.imagem, '/e.jpg')
  assert.equal(c.duracao, '47 min')
  assert.equal(c.quando, 900) // o maior entre os vistos e o histórico
  assert.equal(c.estreia, '20/10')
})

test('série "vi antes" marcada à mão fica de fora; a do Trakt entra', () => {
  const manuais = seriesManuais([
    { chave: 'serie:1', id: 1, tipo: 'serie', titulo: 'A', visto: 'hoje', quando: 5 },
    { chave: 'serie:2', id: 2, tipo: 'serie', titulo: 'B', visto: 'antes' },
    { chave: 'serie:3', id: 3, tipo: 'serie', titulo: 'C', visto: 'hoje' },
  ], new Set(['serie:3']))
  assert.deepEqual(manuais.map((c) => c.chave), ['serie:1']) // 2: vi antes; 3: já tem episódios
})

test('progresso: anota quem está na fila, aponta para o episódio pausado e sobe na ordem', () => {
  const fila = [{ chave: 'serie:1', tipo: 'serie', quando: 100, temporada: 2, episodio: 8, etiqueta: 'T2 · E8' }]
  const [c] = aplicarProgressoNaFila(fila, { 'serie:1': { tipo: 'serie', progresso: 40, pausadoEm: 500, temporada: 2, episodio: 7 } })
  assert.deepEqual([c.progresso, c.quando, c.episodio, c.etiqueta], [40, 500, 7, 'T2 · E7'])
  assert.equal(fila[0].episodio, 8) // a fila original não é mexida
})

test('progresso terminado (>95%) sai, a não ser que tenha sido visto depois', () => {
  const mapa = { 'filme:1': { terminado: true, pausadoEm: 500 }, 'filme:2': { terminado: true, pausadoEm: 500 } }
  const fila = [{ chave: 'filme:1', quando: 400 }, { chave: 'filme:2', quando: 900 }]
  assert.deepEqual(aplicarProgressoNaFila(fila, mapa).map((c) => c.chave), ['filme:2'])
})

test('de fora da fila: só o que não está nela e não terminou; vira cartão com o resumo', () => {
  const mapa = { a: {}, b: { terminado: true }, c: {} }
  assert.deepEqual(progressoDeFora(mapa, new Set(['c'])), ['a'])
  // filme pausado e depois marcado como assistido (na faixa ou na página do título) sai; pausado de novo, volta
  const filmes = { 'filme:1': { tipo: 'filme', pausadoEm: 500 }, 'filme:2': { tipo: 'filme', pausadoEm: 500 }, 'serie:3': { tipo: 'serie', pausadoEm: 500 } }
  const assistidoEm = (chave) => ({ 'filme:1': 900, 'filme:2': 100, 'serie:3': 900 })[chave]
  assert.deepEqual(progressoDeFora(filmes, new Set(), assistidoEm), ['filme:2', 'serie:3'])
  assert.equal(cartaoDoProgresso('x', { tipo: 'filme', id: 1 }, null), null)
  const s = cartaoDoProgresso('serie:9', { tipo: 'serie', id: 9, temporada: 1, episodio: 3, progresso: 20, pausadoEm: 7 }, { name: 'S', backdrop_path: '/b.jpg', poster_path: '/p.jpg' })
  assert.deepEqual([s.etiqueta, s.detalhe, s.quando, s.progresso], ['T1 · E3', 'Você parou no meio', 7, 20])
})

test('ordem final: mais recente primeiro, sem ocultos nem pausadas, no máximo o limite', () => {
  const itens = [{ chave: 'a', titulo: 'B', quando: 5 }, { chave: 'b', titulo: 'A', quando: 5 }, { chave: 'c', quando: 9 }, { chave: 'd', quando: 7 }]
  const fila = ordenarFila(itens, { estaOculto: (k) => k === 'd', estaPausada: () => false }, 3)
  assert.deepEqual(fila.map((c) => c.chave), ['c', 'b', 'a']) // empate pelo nome
})

test('menu "⋮": cada tipo de cartão tem as suas opções', () => {
  const ids = (item) => opcoesDoCartao(item).map((o) => o.id)
  assert.deepEqual(ids({ tipo: 'serie', temporada: 2, etiqueta: 'T2 · E5', id: 1 }), ['visto', 'onde', 'pausar', 'remover'])
  assert.deepEqual(ids({ tipo: 'serie', temporada: 2, estreia: '20/10', id: 1 }), ['onde', 'pausar', 'remover']) // ainda não saiu
  assert.deepEqual(ids({ tipo: 'filme', id: 1 }), ['assisti', 'onde', 'remover'])
  assert.deepEqual(opcoesDoCartao(null), [])
})

test('o cartão leva ao episódio, ou à página do título', () => {
  assert.equal(destinoDoCartao({ tipo: 'serie', id: 5, temporada: 2, episodio: 3 }).name, 'episodio')
  assert.deepEqual(destinoDoCartao({ tipo: 'serie', id: 5 }), { name: 'detalhes', params: { tipo: 'serie', id: 5 } })
  assert.equal(destinoDoCartao({ tipo: 'filme', id: 1 }).name, 'detalhes')
})

test('cartão da série diz quanto falta (sem contar especiais)', () => {
  const agora = HOJE.getTime()
  const grupo = { serieChave: 'serie:9', id: 9, episodios: [
    { temporada: 0, episodio: 1, quando: agora - 1000 }, // especial: não conta
    ...[1, 2, 3, 4].map((n) => ({ temporada: 1, episodio: n, quando: agora - n * 86_400_000 })),
  ] }
  const serie = { name: 'S', duracao: 30, seasons: [{ season_number: 1, episode_count: 10 }], ultimoEpisodio: { temporada: 1, episodio: 10 } }
  const c = cartaoDaSerie(grupo, { serie, temporada: 1, episodio: { numero: 5, nome: 'E5', duracao: 30 } }, null, HOJE)
  assert.equal(c.falta, 'Faltam 6 episódios · 3h')
})
