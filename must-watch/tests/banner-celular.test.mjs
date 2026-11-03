/* O banner da Início no celular: o pôster sem texto no lugar da cena cortada (BannerEscolhas.vue) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { srcsetPosterBanner } from '@/services/tmdb/imagens'

test('srcset do pôster do banner: 500, 780 e o original; link completo ou vazio não têm versões', () => {
  assert.equal(
    srcsetPosterBanner('/abc.jpg'),
    'https://image.tmdb.org/t/p/w500/abc.jpg 500w, https://image.tmdb.org/t/p/w780/abc.jpg 780w, https://image.tmdb.org/t/p/original/abc.jpg 2000w',
  )
  assert.equal(srcsetPosterBanner('https://exemplo.com/a.jpg'), null)
  assert.equal(srcsetPosterBanner(null), null)
})

test('o banner usa o pôster sem texto só no celular e só na tela cheia, sem consulta a mais', () => {
  const banner = readFileSync(new URL('../src/components/BannerEscolhas.vue', import.meta.url), 'utf8')
  // o navegador escolhe pelo <picture>: no celular o pôster, no resto a cena
  assert.match(banner, /<picture[^>]*>\s*<source v-if="posterCelularDe\(m\)" :media="MEDIA_CELULAR"/)
  assert.match(banner, /const MEDIA_CELULAR = '\(max-width: 560px\)'/)
  // o pôster é o das extras (a mesma consulta do carrossel) e só vale na tela cheia
  assert.match(banner, /posterCelularDe = \(m\) => \(props\.telaCheia \? extras\.value\[m\?\.chave\]\?\.poster/)
  // o "Já vi" prepara a arte certa no celular
  assert.match(banner, /extra\?\.poster && ehCelular\(\)/)
})
