import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bannerDoTitulo, cenasComBanner, comBannerDoTitulo, opcoesDeBanner } from '@/utils/bannerTitulo'
import { opcoesMaisAcoes } from '@/utils/titulo'
import { planoQueLibera, pode, reporMatrizPadrao } from '@/utils/planos'

test('banner do título: grava, troca, desfaz e não mexe no resto da aparência', () => {
  const inicio = { destaque: 'ouro', bannerPerfil: '/p.jpg' }
  const um = comBannerDoTitulo(inicio, 'filme:1', '/a.jpg')
  assert.equal(bannerDoTitulo(um, 'filme:1'), '/a.jpg')
  assert.equal(um.destaque, 'ouro')
  assert.equal(um.bannerPerfil, '/p.jpg')
  assert.equal(inicio.bannersTitulos, undefined) // não muda o objeto recebido
  const dois = comBannerDoTitulo(um, 'filme:1', '/b.jpg')
  assert.equal(bannerDoTitulo(dois, 'filme:1'), '/b.jpg')
  const volta = comBannerDoTitulo(dois, 'filme:1', null)
  assert.equal(bannerDoTitulo(volta, 'filme:1'), null)
  assert.equal('bannersTitulos' in volta, false) // mapa vazio sai
  // caminho estranho não entra nem é lido
  assert.equal(bannerDoTitulo({ bannersTitulos: { 'filme:2': 'https://x/y.jpg' } }, 'filme:2'), null)
  assert.equal(bannerDoTitulo(comBannerDoTitulo({}, 'filme:3', '../x'), 'filme:3'), null)
})

test('banner do título: passou do teto, saem os mais antigos (a última escolha fica)', () => {
  let a = {}
  for (let i = 1; i <= 5; i++) a = comBannerDoTitulo(a, `filme:${i}`, `/${i}.jpg`, 3)
  assert.deepEqual(Object.keys(a.bannersTitulos), ['filme:3', 'filme:4', 'filme:5'])
  a = comBannerDoTitulo(a, 'filme:3', '/novo.jpg', 3) // escolher de novo leva para o fim
  assert.deepEqual(Object.keys(a.bannersTitulos), ['filme:4', 'filme:5', 'filme:3'])
})

test('opções: 16:9 com tamanho, sem texto primeiro, sem repetir e sem a atual', () => {
  const b = (file_path, extra = {}) => ({ file_path, width: 1920, aspect_ratio: 1.778, vote_average: 5, ...extra })
  const opcoes = opcoesDeBanner([
    b('/en.jpg', { iso_639_1: 'en', vote_average: 9 }),
    b('/pt.jpg', { iso_639_1: 'pt' }),
    b('/semtexto-fraca.jpg', { vote_average: 2 }),
    b('/semtexto-boa.jpg', { vote_average: 8 }),
    b('/atual.jpg'),
    b('/pequena.jpg', { width: 300 }),
    b('/quadrada.jpg', { aspect_ratio: 1 }),
    b('/semtexto-boa.jpg'),
  ], { atual: '/atual.jpg' })
  assert.deepEqual(opcoes.map((o) => o.cena), ['/semtexto-boa.jpg', '/semtexto-fraca.jpg', '/pt.jpg', '/en.jpg'])
  assert.deepEqual(opcoes.map((o) => o.rotulo), ['', '', 'Texto em português', 'Texto em inglês'])
  assert.deepEqual(opcoesDeBanner(null), [])
})

test('galeria do celular: a escolhida na frente, sem repetir', () => {
  assert.deepEqual(cenasComBanner(['/a.jpg', '/b.jpg', '/c.jpg'], '/b.jpg'), ['/b.jpg', '/a.jpg', '/c.jpg'])
  assert.deepEqual(cenasComBanner(['/a.jpg'], null), ['/a.jpg'])
  assert.deepEqual(cenasComBanner(undefined, '/x.jpg'), ['/x.jpg'])
})

test('plano: o banner do título é do Cinéfilo, e o "⋮ Mais" mostra o selo para quem não tem', () => {
  reporMatrizPadrao()
  assert.equal(planoQueLibera('bannerTitulo'), 'cinefilo')
  assert.equal(pode('pro', 'bannerTitulo'), false)
  assert.equal(pode('cinefilo', 'bannerTitulo'), true)
  const midia = { chave: 'filme:1', tipo: 'filme', id: 1 }
  const sem = opcoesMaisAcoes({ midia, banner: { selo: 'bannerTitulo', trocado: false } }).find((o) => o.id === 'banner')
  assert.equal(sem.selo, 'bannerTitulo')
  assert.equal(sem.rotulo, 'Trocar banner')
  const com = opcoesMaisAcoes({ midia, banner: { selo: null, trocado: true } }).find((o) => o.id === 'banner')
  assert.equal(com.selo, null)
  assert.equal(com.rotulo, 'Banner trocado')
  assert.equal(opcoesMaisAcoes({ midia }).some((o) => o.id === 'banner'), false)
})
