import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  POSTERS_DO_MOSAICO,
  capaEhAutomatica,
  capasPublicas,
  completarArteDaCapa,
  definirCapa,
  itemDaCapa,
  posterDaCapa,
  postersDoMosaico,
} from '../src/utils/capaLista.js'

const item = (n, poster = `/p${n}.jpg`) => ({ chave: `filme:${n}`, titulo: `Filme ${n}`, poster })
const lista = (itens, capa = null) => ({ id: 'l1', nome: 'Maratona', capa, itens })

test('sem escolha, a capa é o mosaico com os primeiros pôsteres', () => {
  const l = lista([item(1), item(2), item(3), item(4), item(5)])
  assert.equal(capaEhAutomatica(l), true)
  assert.equal(posterDaCapa(l), null)
  assert.deepEqual(postersDoMosaico(l.itens), ['/p1.jpg', '/p2.jpg', '/p3.jpg', '/p4.jpg'])
  assert.equal(POSTERS_DO_MOSAICO, 4)
})

test('o mosaico pula item sem pôster em vez de deixar buraco', () => {
  const itens = [item(1), { chave: 'filme:2', titulo: 'Sem arte', poster: null }, item(3)]
  assert.deepEqual(postersDoMosaico(itens), ['/p1.jpg', '/p3.jpg'])
  assert.deepEqual(postersDoMosaico(undefined), [])
  assert.deepEqual(postersDoMosaico([]), [])
})

test('escolhida, a capa é o pôster daquele título', () => {
  const l = lista([item(1), item(2)], 'filme:2')
  assert.equal(capaEhAutomatica(l), false)
  assert.equal(itemDaCapa(l).titulo, 'Filme 2')
  assert.equal(posterDaCapa(l), '/p2.jpg')
})

test('capa guardada é a CHAVE: se o TMDB trocar a arte, a capa acompanha', () => {
  const antes = lista([item(2, '/antigo.jpg')], 'filme:2')
  const depois = lista([item(2, '/novo.jpg')], 'filme:2')
  assert.equal(posterDaCapa(antes), '/antigo.jpg')
  assert.equal(posterDaCapa(depois), '/novo.jpg')
})

test('título removido da lista: a capa volta ao mosaico sozinha, sem limpeza', () => {
  const l = lista([item(1)], 'filme:9')
  assert.equal(capaEhAutomatica(l), true)
  assert.equal(posterDaCapa(l), null)
})

test('título que perdeu o pôster não vira capa vazia', () => {
  const l = lista([{ chave: 'filme:1', titulo: 'Filme 1', poster: null }], 'filme:1')
  assert.equal(posterDaCapa(l), null)
})

test('escolher: só entra chave de título que está na lista e tem pôster', () => {
  const l = lista([item(1), item(2)])
  assert.equal(definirCapa(l, 'filme:2').capa, 'filme:2')
  assert.equal(definirCapa(l, 'filme:9').capa, null, 'título que não está na lista')
  const semArte = lista([{ chave: 'filme:3', titulo: 'x', poster: null }])
  assert.equal(definirCapa(semArte, 'filme:3').capa, null)
})

test('escolher a capa que já está escolhida volta ao automático', () => {
  const l = lista([item(1), item(2)], 'filme:2')
  assert.equal(definirCapa(l, 'filme:2').capa, null)
  assert.equal(definirCapa(l, null).capa, null)
})

test('escolher não mexe no resto da lista, e sem mudança devolve o mesmo objeto', () => {
  const l = lista([item(1), item(2)], 'filme:1')
  const nova = definirCapa(l, 'filme:2')
  assert.equal(nova.nome, 'Maratona')
  assert.equal(nova.itens, l.itens, 'os títulos não são copiados à toa')
  assert.notEqual(nova, l)
  const automatica = lista([item(1)])
  assert.equal(definirCapa(automatica, 'nao-existe'), automatica, 'já era automática: nada a gravar')
  assert.equal(definirCapa(undefined, 'filme:1'), undefined, 'lista que não existe não quebra')
})

test('cópia pública: a capa escolhida vai na frente das capas, sem repetir', () => {
  const l = lista([item(1), item(2), item(3), item(4), item(5)], 'filme:3')
  assert.deepEqual(capasPublicas(l), ['/p3.jpg', '/p1.jpg', '/p2.jpg', '/p4.jpg'])
  assert.equal(new Set(capasPublicas(l)).size, 4, 'nenhum pôster duas vezes')
})

test('cópia pública sem capa escolhida: o mosaico de sempre', () => {
  const l = lista([item(1), item(2)])
  assert.deepEqual(capasPublicas(l), ['/p1.jpg', '/p2.jpg'])
})

test('cópia pública: a capa pode estar fora dos itens enviados (lista grande, corte em 300)', () => {
  const l = lista([item(500)], 'filme:500')
  // `itens` é a fatia compacta que vai para o banco; a capa ainda tem de aparecer
  assert.deepEqual(capasPublicas(l, [item(1), item(2), item(3), item(4)]),
    ['/p500.jpg', '/p1.jpg', '/p2.jpg', '/p3.jpg'])
})

/* ── a arte sem o nome da obra ─────────────────────────────────────── */

test('a arte limpa escolhida vence o pôster normal do item', () => {
  const l = { ...lista([item(1), item(2)], 'filme:2'), capaArte: '/limpo2.jpg' }
  assert.equal(posterDaCapa(l), '/limpo2.jpg')
  assert.equal(itemDaCapa(l).poster, '/p2.jpg', 'o item continua com o pôster normal dele')
})

test('tirar o título da lista aposenta a arte limpa junto', () => {
  const l = { ...lista([item(1)], 'filme:9'), capaArte: '/limpo9.jpg' }
  assert.equal(posterDaCapa(l), null, 'não sobra arte órfã na capa')
  assert.equal(capaEhAutomatica(l), true)
})

test('título sem arte limpa cai no pôster normal, sem buraco', () => {
  const l = lista([item(1), item(2)], 'filme:2')
  assert.equal(posterDaCapa(l), '/p2.jpg')
})

test('escolher guarda a chave e a arte juntas', () => {
  const nova = definirCapa(lista([item(1), item(2)]), 'filme:2', '/limpo2.jpg')
  assert.equal(nova.capa, 'filme:2')
  assert.equal(nova.capaArte, '/limpo2.jpg')
})

test('voltar ao automático limpa a arte também', () => {
  const l = { ...lista([item(1), item(2)], 'filme:2'), capaArte: '/limpo2.jpg' }
  const nova = definirCapa(l, 'filme:2') // tocar na mesma volta ao automático
  assert.equal(nova.capa, null)
  assert.equal(nova.capaArte, null, 'arte sem capa seria lixo guardado para sempre')
})

test('trocar só a arte (o TMDB passou a ter a limpa) conta como mudança', () => {
  const l = lista([item(1), item(2)], 'filme:1')
  const nova = definirCapa(l, 'filme:2', '/limpo2.jpg')
  assert.notEqual(nova, l)
  assert.equal(nova.capaArte, '/limpo2.jpg')
})

test('chave inválida não deixa a arte entrar sozinha', () => {
  const automatica = lista([item(1)])
  const nova = definirCapa(automatica, 'filme:9', '/limpo9.jpg')
  assert.equal(nova, automatica, 'já era automática: nada mudou, nada a gravar')
  assert.ok(!nova.capa && !nova.capaArte)
})

test('cópia pública: quem recebe o link vê a mesma arte limpa', () => {
  const l = { ...lista([item(1), item(2), item(3)], 'filme:2'), capaArte: '/limpo2.jpg' }
  assert.deepEqual(capasPublicas(l), ['/limpo2.jpg', '/p1.jpg', '/p2.jpg', '/p3.jpg'])
})

/* ── a arte limpa chegando DEPOIS da escolha (uma consulta, no clique) ─ */

test('completar: a arte limpa entra sem desfazer a capa', () => {
  const l = lista([item(1), item(2)], 'filme:2')
  const nova = completarArteDaCapa(l, 'filme:2', '/limpo2.jpg')
  assert.equal(nova.capa, 'filme:2', 'não cai na regra de "a mesma chave volta ao automático"')
  assert.equal(nova.capaArte, '/limpo2.jpg')
  assert.equal(posterDaCapa(nova), '/limpo2.jpg')
})

test('completar: resposta atrasada não atropela uma capa já trocada', () => {
  const l = lista([item(1), item(2)], 'filme:1') // trocou para o 1 enquanto a resposta vinha
  assert.equal(completarArteDaCapa(l, 'filme:2', '/limpo2.jpg'), l, 'nada muda')
})

test('completar: sem arte, sem chave ou sem lista não mexe em nada', () => {
  const l = lista([item(1)], 'filme:1')
  assert.equal(completarArteDaCapa(l, 'filme:1', null), l)
  assert.equal(completarArteDaCapa(l, null, '/limpo1.jpg'), l)
  assert.equal(completarArteDaCapa(undefined, 'filme:1', '/limpo1.jpg'), undefined)
})

test('completar: a mesma arte de novo não gera gravação', () => {
  const l = { ...lista([item(1)], 'filme:1'), capaArte: '/limpo1.jpg' }
  assert.equal(completarArteDaCapa(l, 'filme:1', '/limpo1.jpg'), l)
})

test('completar: capa automática não ganha arte do nada', () => {
  const l = lista([item(1)])
  assert.equal(completarArteDaCapa(l, 'filme:1', '/limpo1.jpg'), l)
})
