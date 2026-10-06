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
