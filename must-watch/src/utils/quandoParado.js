/*
 * Roda `fn` quando o navegador estiver à toa — e no máximo em `limite` ms, se ele nunca ficar.
 * Sem requestIdleCallback (Safari), espera `semApi` ms: o bastante para a abertura assentar.
 * Para tudo que não precisa estar na primeira tela: o código das telas mais abertas
 * (router/preCarregarTelas.js), o Sentry (services/sentry.js) e o Firebase (main.js).
 */
export function quandoParado(fn, { limite = 4000, semApi = 2000 } = {}) {
  if (typeof window === 'undefined') return
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => fn(), { timeout: limite })
  else setTimeout(fn, semApi)
}

/*
 * Depois da abertura: com a rota inicial pronta (o código da tela já baixado), um respiro para
 * a tela pedir os dados dela, e então com o navegador parado. Para o que é pesado e não muda a
 * primeira tela — o SDK do Firebase (main.js e App.vue). Sem o respiro, o "parado" chegava
 * enquanto a tela ainda baixava o próprio código, e os dois disputavam a rede do celular.
 */
export function depoisDaAbertura(router, fn, { respiro = 800 } = {}) {
  router.isReady().then(() => setTimeout(() => quandoParado(fn, { limite: 2500, semApi: 400 }), respiro))
}
