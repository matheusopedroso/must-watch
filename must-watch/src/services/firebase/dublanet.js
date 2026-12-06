/*
 * A ficha do DubLanet pelo link do tópico: pela Cloud Function fichaDublanet (functions/dublanet.js),
 * que busca a versão simplificada do tópico. → { tid, url, titulo, ficha, respostas, daCopia }
 *
 * Devagar com o fórum (dez/2026: a hospedagem bane por horas o IP que pede demais — o nosso servidor e a
 * borda passaram dias barrados): entre dois pedidos que FORAM ao fórum, pelo menos INTERVALO_DUBLANET.
 * A cópia guardada na borda (daCopia) não conta e não espera. Vale para tudo do app que lê o DubLanet
 * (importação em lote, a automática do título, o "Completar com o DubLanet", colar o link).
 *   soCopia: só a cópia guardada (com o DubLanet fora; services/importarDublagem.js)
 */
import { chamarFuncaoFirebase } from './base.js'

export const INTERVALO_DUBLANET = 5000
let ultimoAoForum = 0
let fila = Promise.resolve()
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

export function buscarFichaDublanetFirebase(tid, { soCopia = false, chamar = chamarFuncaoFirebase, agora = () => Date.now(), esperar = dormir } = {}) {
  if (soCopia) return chamar('fichaDublanet', { tid: Number(tid), soCopia: true })
  // um de cada vez: o intervalo vale entre pedidos seguidos, mesmo vindo de telas diferentes
  const vez = fila.then(async () => {
    const falta = ultimoAoForum + INTERVALO_DUBLANET - agora()
    if (falta > 0) await esperar(falta)
    const r = await chamar('fichaDublanet', { tid: Number(tid) })
    if (!r?.daCopia) ultimoAoForum = agora()
    return r
  })
  fila = vez.catch(() => { ultimoAoForum = agora() }) // falhou também conta como pedido ao fórum
  return vez
}

// só para os testes
export function _reiniciarRitmo() { ultimoAoForum = 0; fila = Promise.resolve() }
