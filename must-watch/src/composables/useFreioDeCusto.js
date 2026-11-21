/*
 * O freio de custo (functions/freioDeCusto.js) para as telas do admin: o estado (1 leitura ao
 * abrir) e as ações (ligar, desligar, mudar o limite), que relêem o estado depois.
 */
import { onMounted, ref, shallowRef } from 'vue'
import { lerFreioDeCusto, mexerNoFreioDeCusto } from '@/repositorios/consumoFirestore'

export function useFreioDeCusto() {
  const freio = shallowRef(null) // admin/freio ({} quando nunca foi gravado)
  const ocupado = ref(false)
  const erro = ref('')

  async function ler() {
    try { freio.value = (await lerFreioDeCusto()) || {} } catch (e) { erro.value = e?.message || 'Não deu para ler o freio.' }
  }
  // varias: [[acao, limite, porDia], …] em sequência (os dois limites de uma vez)
  async function mexer(acao, limite, porDia = false) {
    return mexerVarias([[acao, limite, porDia]])
  }
  async function mexerVarias(varias) {
    if (ocupado.value) return
    ocupado.value = true
    erro.value = ''
    try {
      for (const [acao, limite, porDia] of varias) await mexerNoFreioDeCusto(acao, limite, porDia)
      await ler()
    } catch (e) {
      erro.value = e?.message || 'Não deu para mudar o freio.'
    } finally {
      ocupado.value = false
    }
  }
  onMounted(ler)

  return { freio, ocupado, erro, ler, mexer, mexerVarias }
}
