/*
 * A pausa das ferramentas automáticas do admin perto do limite grátis do Firestore (a mesma regra
 * da importação em lote: utils/franquiaDiaria.js → motivoDaPausa). Usa o uso REAL do projeto hoje
 * (services/usoReal.js: o Cloud Monitoring, relido de 5 em 5 min, + o que este navegador fez depois).
 *   const { esperarFranquia } = useFranquiaDoDia()
 *   while (!parar) { if (!(await esperarFranquia(() => parar, (t) => { atual.value = t }))) break; … }
 * Perto do limite: avisa "Pausado até 05:05…" e espera a renovação (de 30 em 30 s, para poder
 * parar). Devolve false se mandaram parar enquanto esperava. As gravações da ferramenta passam pelo
 * portão do admin sem pergunta (marcarAutomacao): é esta pausa que cuida do limite.
 */
import { atualizarSePreciso, usoEstimado } from '@/services/usoReal'
import { marcarAutomacao } from '@/services/portaoDeGravacao'
import { FOLGA_DEPOIS_DA_RENOVACAO, motivoDaPausa, proximaRenovacao } from '@/utils/franquiaDiaria'

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function useFranquiaDoDia() {
  async function esperarFranquia(deveParar = () => false, avisar = () => {}) {
    marcarAutomacao() // a ferramenta cuida do limite: as gravações dela não perguntam (services/portaoDeGravacao.js)
    await atualizarSePreciso().catch(() => {})
    const motivo = motivoDaPausa(usoEstimado.value)
    if (!motivo) return true
    const ate = proximaRenovacao() + FOLGA_DEPOIS_DA_RENOVACAO
    avisar(`Pausado até ${hora(ate)}: ${motivo}, perto do limite grátis. Continua sozinho com a aba aberta.`)
    while (Date.now() < ate) {
      if (deveParar()) return false
      await dormir(Math.min(30_000, ate - Date.now()))
    }
    return !deveParar()
  }
  return { esperarFranquia }
}
