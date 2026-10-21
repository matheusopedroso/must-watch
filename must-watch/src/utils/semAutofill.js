/*
 * Gerenciadores de senha e de dados (NordPass, 1Password, LastPass, Bitwarden, Dashlane…) olham
 * os campos e abrem a própria janelinha de "preencher" — num campo "Nome", oferecem até contato e
 * identidade. Dentro dos modais do app isso atrapalha (e o modal foca o 1º campo ao abrir, então a
 * janelinha aparecia sozinha). Aqui os campos ganham os sinais que cada um respeita.
 * O app não tem formulário de login (entra pelo Google), então nenhum modal precisa disso.
 */
const SINAIS = {
  autocomplete: 'off',
  'data-lpignore': 'true',     // LastPass
  'data-1p-ignore': 'true',    // 1Password
  'data-bwignore': 'true',     // Bitwarden
  'data-form-type': 'other',   // Dashlane
  'data-np-disabled': 'true',  // NordPass
  'data-np-autofill-type': 'ignore',
}
const CAMPOS = 'input:not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea'

export function marcarSemAutofill(raiz) {
  if (!raiz?.querySelectorAll) return
  for (const campo of raiz.querySelectorAll(CAMPOS)) {
    if (campo.dataset.semAutofill) continue
    for (const [nome, valor] of Object.entries(SINAIS)) if (!campo.hasAttribute(nome)) campo.setAttribute(nome, valor)
    campo.dataset.semAutofill = '1'
  }
}

/* marca agora e os campos que entrarem depois (v-if), enquanto o modal estiver aberto → desligar() */
export function vigiarSemAutofill(raiz) {
  marcarSemAutofill(raiz)
  if (typeof MutationObserver === 'undefined' || !raiz) return () => {}
  const observador = new MutationObserver(() => marcarSemAutofill(raiz))
  observador.observe(raiz, { childList: true, subtree: true })
  return () => observador.disconnect()
}
