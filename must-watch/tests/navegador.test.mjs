import { test } from 'node:test'
import assert from 'node:assert/strict'
import { descricaoDoAparelho, lerNavegador, linkChromeAndroid } from '../src/utils/navegador.js'

const UA = {
  safari26: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  safari17: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.111 Mobile/15E148 Safari/604.1',
  instaIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0 (iPhone14,2; iOS 17_5; pt_BR; pt; scale=3.00)',
  embutidoIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  instaAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 Instagram 330.0.0.40.92 Android',
  faceAndroid: 'Mozilla/5.0 (Linux; Android 13; moto g; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0.0.48.109;]',
  webviewAndroid: 'Mozilla/5.0 (Linux; Android 13; moto g; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  edgeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36 EdgA/124.0.2478.64',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.2478.80',
}

test('lerNavegador: iPhone (Safari com a versão, Chrome, iPad que se diz Mac)', () => {
  assert.deepEqual(lerNavegador(UA.safari26), { sistema: 'ios', navegador: 'safari', app: null, versaoSafari: 26 })
  assert.equal(lerNavegador(UA.safari17).versaoSafari, 17)
  assert.deepEqual(lerNavegador(UA.chromeIos), { sistema: 'ios', navegador: 'chrome', app: null, versaoSafari: 0 })
  assert.equal(lerNavegador(UA.macSafari, { plataforma: 'MacIntel', toques: 5 }).sistema, 'ios')
  assert.deepEqual(lerNavegador(UA.macSafari, { plataforma: 'MacIntel', toques: 0 }), { sistema: 'outro', navegador: 'safari', app: null, versaoSafari: 17 })
})

test('lerNavegador: dentro de outro app (Instagram, Facebook, WebView sem nome)', () => {
  assert.deepEqual(lerNavegador(UA.instaIos).app, { id: 'instagram', nome: 'Instagram' })
  assert.deepEqual(lerNavegador(UA.instaAndroid).app, { id: 'instagram', nome: 'Instagram' })
  assert.deepEqual(lerNavegador(UA.faceAndroid).app, { id: 'facebook', nome: 'Facebook' })
  assert.deepEqual(lerNavegador(UA.webviewAndroid).app, { id: 'outro', nome: '' })
  assert.deepEqual(lerNavegador(UA.embutidoIos).app, { id: 'outro', nome: '' })
  assert.equal(lerNavegador(UA.chromeAndroid).app, null)
  assert.equal(lerNavegador(UA.safari26).app, null)
})

test('lerNavegador: Android e computador', () => {
  assert.equal(lerNavegador(UA.chromeAndroid).navegador, 'chrome')
  assert.equal(lerNavegador(UA.samsung).navegador, 'samsung')
  assert.equal(lerNavegador(UA.edgeAndroid).navegador, 'edge')
  assert.equal(lerNavegador(UA.firefoxAndroid).navegador, 'firefox')
  assert.deepEqual(lerNavegador(UA.edgeWin), { sistema: 'outro', navegador: 'edge', app: null, versaoSafari: 0 })
  assert.deepEqual(lerNavegador(''), { sistema: 'outro', navegador: 'outro', app: null, versaoSafari: 0 })
})

test('descricaoDoAparelho e linkChromeAndroid', () => {
  assert.equal(descricaoDoAparelho(lerNavegador(UA.safari26)), 'iPhone ou iPad · Safari')
  assert.equal(descricaoDoAparelho(lerNavegador(UA.instaAndroid)), 'Android · dentro do Instagram')
  assert.equal(descricaoDoAparelho(lerNavegador(UA.webviewAndroid)), 'Android · dentro de outro app')
  assert.equal(descricaoDoAparelho(lerNavegador(UA.edgeWin)), 'Computador · Edge')
  assert.equal(
    linkChromeAndroid('https://mustwatch.app/instalar?ref=ig'),
    'intent://mustwatch.app/instalar?ref=ig#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fmustwatch.app%2Finstalar%3Fref%3Dig;end',
  )
})
