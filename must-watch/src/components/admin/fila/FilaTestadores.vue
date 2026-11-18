<script setup>
/*
 * Fila de dublagem → Pelos testadores: os títulos que as pessoas do beta guardam, acompanham ou
 * viram e que ainda não têm dublagem — o que vale importar primeiro. Só números, ninguém pelo nome.
 * Abre com a última contagem (indices/demandaDublagem, 1 leitura); "Contar agora" chama a função
 * demandaDeDublagem (lê listas, histórico e acompanhamento de todo mundo; o custo aparece na tela).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, onMounted, ref } from 'vue'
import ItemFila from './ItemFila.vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'
import { lerDemanda, sinaisDaDemanda } from '@/utils/demandaDublagem'
import { formatarData } from '@/utils/datas'

const props = defineProps({ tipo: { type: String, default: 'filme' } })
const ui = useUiStore()
const doc = ref(null)
const carregando = ref(true)
const contando = ref(false)

onMounted(async () => {
  try {
    const { carregarDemandaDublagem } = await import('@/repositorios/indices')
    doc.value = await carregarDemandaDublagem()
  } catch { doc.value = null }
  carregando.value = false
})

async function contar() {
  if (contando.value) return
  contando.value = true
  try {
    doc.value = await chamarFuncaoFirebase('demandaDeDublagem', {})
    ui.avisar('Contagem atualizada ✓')
  } catch (e) {
    ui.avisar(e?.message || 'Não deu para contar agora.', { icone: 'aviso' })
  } finally {
    contando.value = false
  }
}

const itens = computed(() => lerDemanda(doc.value).filter((d) => d.tipo === props.tipo))
const quando = computed(() => (doc.value?.atualizadoEm ? formatarData(doc.value.atualizadoEm, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''))
</script>

<template>
  <section class="cartao">
    <p class="texto">
      Os títulos que os testadores guardam, acompanham ou viram e que ainda não têm dublagem no app: do que mais gente
      tem para o que menos. Só números — ninguém aparece pelo nome.
    </p>
    <p v-if="doc" class="dica">
      Contagem de {{ quando }} · {{ doc.usuarios }} {{ doc.usuarios === 1 ? 'pessoa' : 'pessoas' }} · custou {{ doc.leituras }} leituras
    </p>
    <ol v-if="itens.length" class="fila">
      <li v-for="(m, i) in itens" :key="m.chave">
        <ItemFila :midia="m" :posicao="i + 1"><template #info> · {{ sinaisDaDemanda(m) }}</template></ItemFila>
      </li>
    </ol>
    <EstadoVazio v-else-if="!carregando && doc" compacto><template #texto>Nenhum {{ tipo === 'serie' ? 'série' : 'filme' }} sem dublagem nas listas dos testadores. ✓</template></EstadoVazio>
    <EstadoVazio v-else-if="!carregando" compacto><template #texto>Ainda não houve contagem. Toque em "Contar agora".</template></EstadoVazio>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="contando" @click="contar">{{ contando ? 'Contando…' : 'Contar agora' }}</button>
    </div>
  </section>
</template>

<style scoped>
.fila { list-style: none; margin: 16px 0; padding: 0; display: grid; gap: 8px; }
</style>
