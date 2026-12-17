import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fontesDoCredito } from '@/utils/creditoDublagem'

const ids = (fontes) => fontes.map((f) => f.id)
const TOPICO = 'https://www.dublanet.com.br/comunidade/showthread.php?tid=123'
const WIKI = 'https://dublagem.fandom.com/wiki/Duna'

test('obra do DubLanet: credita o DubLanet com o link do tópico, sem a licença da wiki', () => {
  const [f, ...resto] = fontesDoCredito({ nome: 'DubLanet', url: TOPICO })
  assert.deepEqual(resto, [])
  assert.equal(f.id, 'dublanet')
  assert.equal(f.nome, 'DubLanet')
  assert.equal(f.url, TOPICO)
  assert.equal(f.licenca, null)
})

test('obra da wiki: credita a wiki com a licença CC BY-SA e o link da página', () => {
  const [f] = fontesDoCredito({ nome: 'Dublagem Wiki', url: WIKI })
  assert.equal(f.id, 'wiki')
  assert.equal(f.url, WIKI)
  assert.equal(f.licenca?.nome, 'CC BY-SA')
})

test('obra do AniList: credita só o AniList', () => {
  assert.deepEqual(ids(fontesDoCredito({ nome: 'AniList', url: 'https://anilist.co/anime/1' })), ['anilist'])
})

test('obra da wiki completada com o DubLanet e o AniList: a fonte da obra primeiro, depois as outras', () => {
  const fontes = fontesDoCredito({ nome: 'Dublagem Wiki', url: WIKI, origens: ['manual', 'dublanet', 'wiki', 'anilist', 'dublanet'] })
  assert.deepEqual(ids(fontes), ['wiki', 'dublanet', 'anilist'])
  assert.equal(fontes[1].url, 'https://www.dublanet.com.br/comunidade') // a complementar leva o link do site
})

test('obra sem fonte: credita as origens das vozes; sem origens externas, todas as fontes', () => {
  assert.deepEqual(ids(fontesDoCredito({ origens: ['dublanet', 'manual'] })), ['dublanet'])
  assert.deepEqual(ids(fontesDoCredito({ origens: ['manual'] })), ['wiki', 'dublanet', 'anilist'])
})

test('páginas gerais (dublador, estúdio): todas as fontes; o link da wiki usa a url quando é da wiki', () => {
  assert.deepEqual(ids(fontesDoCredito()), ['wiki', 'dublanet', 'anilist'])
  const fontes = fontesDoCredito({ url: 'https://dublagem.fandom.com/wiki/Delart' })
  assert.deepEqual(ids(fontes), ['wiki', 'dublanet', 'anilist'])
  assert.equal(fontes[0].url, 'https://dublagem.fandom.com/wiki/Delart')
  assert.equal(fontesDoCredito({ url: 'https://exemplo.com/x' })[0].url, 'https://dublagem.fandom.com')
})
