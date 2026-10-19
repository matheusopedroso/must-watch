/*
 * "Esta navegação veio do botão/gesto voltar?" — para o voltar fechar o modal aberto em vez de
 * sair da página (components/ModalBase.vue).
 *
 * Importado PRIMEIRO no main.js, de propósito: o roteador começa a navegar dentro do próprio
 * ouvinte de popstate, e os ouvintes rodam na ordem em que foram registrados. Registrado depois
 * dele (como era, ao montar o primeiro modal), a marca chegava tarde: o guarda via "não veio do
 * voltar" e a página saía com o modal junto. Nem a fase de captura resolvia.
 *
 * A marca vale só para a navegação que o próprio popstate dispara (logo em seguida): a reposição
 * de URL feita pelo roteador também gera popstate, e não pode ficar valendo.
 */
let marca = false
let limpar = null

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    marca = true
    clearTimeout(limpar)
    limpar = setTimeout(() => { marca = false }, 400)
  })
}

/* lê e apaga a marca (uma navegação só usa uma vez) */
export function veioDoVoltar() {
  const sim = marca
  marca = false
  return sim
}
