import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sinopseDasTraducoes } from '../src/utils/sinopseTraduzida.js'

const t = (lang, pais, overview, nome = '') => ({ iso_639_1: lang, iso_3166_1: pais, english_name: nome, data: { overview } })

test('sinopseDasTraducoes: Portugal antes do inglês, inglês antes do original', () => {
  const traducoes = { translations: [t('en', 'US', 'English text'), t('pt', 'PT', 'Texto de Portugal'), t('ja', 'JP', '日本語')] }
  assert.deepEqual(sinopseDasTraducoes(traducoes), { texto: 'Texto de Portugal', idioma: 'pt-PT', rotulo: 'português de Portugal' })
  assert.equal(sinopseDasTraducoes({ translations: [t('en', 'GB', 'British'), t('ja', 'JP', 'x')] }).rotulo, 'inglês')
  assert.deepEqual(sinopseDasTraducoes({ translations: [t('ja', 'JP', '日本語', 'Japanese')] }, { idiomaOriginal: 'ja' }), { texto: '日本語', idioma: 'ja-JP', rotulo: 'japonês' })
})

test('sinopseDasTraducoes: ignora as vazias; sem nada, null', () => {
  assert.equal(sinopseDasTraducoes({ translations: [t('pt', 'PT', '  '), t('en', 'US', 'Text')] }).idioma, 'en-US')
  assert.equal(sinopseDasTraducoes({ translations: [t('ja', 'JP', 'x')] }), null)
  assert.equal(sinopseDasTraducoes(null), null)
})
