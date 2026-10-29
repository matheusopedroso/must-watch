/*
 * Segurar o cartão no celular mostra as ações dele (Quero ver, visto, lista), e tocar fora esconde
 * (assets/components/_acoes-cartao.scss). O toque que termina o "segurar" não abre o título.
 *
 *   // um cartão só (CartaoMidia.vue)
 *   const { aberta, engolirClique } = useSegurarParaAcoes(cartao, { ativo: () => mostra('acoes') })
 *   // vários cartões num trilho (FaixaTitulos.vue): `qual` diz de qual cartão foi, pelo data-chave
 *   const { aberta } = useSegurarParaAcoes(trilho, { qual: (e) => e.target.closest('[data-chave]')?.dataset.chave })
 *
 *   aberta         o cartão aberto (a chave, ou true), ou null
 *   engolirClique  chame no clique de abrir: true = era o fim do "segurar", não abra
 */
import { ref } from 'vue'
import { onClickOutside, onLongPress } from '@vueuse/core'
import { vibrar } from '@/composables/useFeedback'

export function useSegurarParaAcoes(alvo, { qual = () => true, ativo = () => true } = {}) {
  const aberta = ref(null)
  let segurou = false
  // mexer o dedo mais que alguns pixels (arrastar o trilho) cancela o "segurar"
  onLongPress(alvo, (evento) => {
    if (!ativo()) return
    const cartao = qual(evento)
    if (cartao === null || cartao === undefined) return
    aberta.value = cartao
    segurou = true
    vibrar()
  }, { delay: 450 })
  onClickOutside(alvo, () => { aberta.value = null })
  function engolirClique() {
    if (!segurou) return false
    segurou = false
    return true
  }
  return { aberta, engolirClique }
}
