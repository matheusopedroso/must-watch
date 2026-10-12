/*
 * "Voltar" hierárquico: volta para a tela "mãe" (série → temporada → episódio).
 * Se a tela anterior no histórico já é a mãe, usa o voltar do navegador (mantém a
 * rolagem e não empilha histórico); se a pessoa chegou por outro caminho (ex.: pelo
 * "Continuar assistindo" da Início), abre a tela mãe em vez de voltar para onde veio.
 */
export function voltarPara(router, destino) {
  const alvo = router.resolve(destino)
  const anterior = window.history.state?.back // caminho anterior registrado pelo vue-router
  const caminho = (url) => String(url || '').split(/[?#]/)[0]
  if (anterior && caminho(anterior) === caminho(alvo.fullPath)) router.back()
  else router.push(alvo)
}

/*
 * "Voltar" simples: volta se houve uma tela anterior DENTRO do app; senão, vai para `reserva`.
 *
 * Antes era `window.history.length > 1`, que conta também o que veio antes do app na aba: quem
 * abria um link compartilhado (WhatsApp, Google) e tocava em voltar SAÍA do app. O vue-router
 * registra a tela anterior do app em `history.state.back` — é ela que diz se há para onde voltar.
 * (`estado` existe para o teste; na tela, é o do navegador.)
 */
export function voltarOu(router, reserva = '/', estado = window.history.state) {
  if (estado?.back) router.back()
  else router.push(reserva)
}
