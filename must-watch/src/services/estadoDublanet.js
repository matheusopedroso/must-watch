/*
 * O DubLanet está no ar? (dez/2026: o fórum, numa hospedagem compartilhada, passou dias sem responder)
 *
 * Na primeira falha ao ler uma ficha (services/importarDublagem.js → lerFichasDoDublanet), o site fica
 * "fora" por ESPERA_FORA: as próximas leituras nem tentam (falham na hora, sem esperar os 25 s do
 * servidor), e quem chamou guarda a obra para depois (o campo `faltaDublanet` da dublagem → a ferramenta
 * "Completar com o DubLanet"). Passado o tempo, a próxima leitura tenta de novo; deu certo, volta ao normal.
 *
 * Guardado neste navegador (vale para as outras abas e depois de recarregar). A barra do admin mostra
 * "DubLanet fora desde HH:MM" (components/admin/UsoDoDia.vue). Testes em tests/estado-dublanet.test.mjs.
 */
import { ref } from 'vue'

export const ESPERA_FORA = 30 * 60 * 1000
const CHAVE = 'mustwatch:dublanet-fora'

function lerGuardado() {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(CHAVE) || 'null')
    return v?.desde && v?.ate ? { desde: Number(v.desde), ate: Number(v.ate), motivo: String(v.motivo || '') } : null
  } catch {
    return null
  }
}

function guardar(v) {
  try {
    if (v) globalThis.localStorage?.setItem(CHAVE, JSON.stringify(v))
    else globalThis.localStorage?.removeItem(CHAVE)
  } catch { /* sem armazenamento: vale só nesta aba */ }
}

// { desde, ate, motivo } | null — desde: a 1ª falha seguida; ate: até quando não tenta de novo
export const dublanetFora = ref(lerGuardado())

/* fora agora (dentro da espera)? → { desde, ate, motivo } | null */
export function dublanetForaAgora(agora = Date.now()) {
  const f = dublanetFora.value
  return f && agora < f.ate ? f : null
}

export function marcarDublanetFora(motivo = '', agora = Date.now()) {
  dublanetFora.value = { desde: dublanetFora.value?.desde || agora, ate: agora + ESPERA_FORA, motivo: String(motivo).slice(0, 160) }
  guardar(dublanetFora.value)
}

export function marcarDublanetNoAr() {
  if (!dublanetFora.value) return
  dublanetFora.value = null
  guardar(null)
}
