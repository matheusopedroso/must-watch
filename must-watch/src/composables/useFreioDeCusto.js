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
  async function mexer(acao, limite) {
    if (ocupado.value) return
    ocupado.value = true
    erro.value = ''
    try {
      await mexerNoFreioDeCusto(acao, limite)
      await ler()
    } catch (e) {
      erro.value = e?.message || 'Não deu para mudar o freio.'
    } finally {
      ocupado.value = false
    }
  }
  onMounted(ler)

  return { freio, ocupado, erro, ler, mexer }
}
