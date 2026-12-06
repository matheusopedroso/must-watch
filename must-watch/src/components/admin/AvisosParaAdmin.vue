<script setup>
/*
 * Admin → Tema e integrações → "Avisos para você": notificação no celular quando chega um
 * relato, um pedido de editor ou alguém entra na lista de espera (functions/avisosAdmin.js).
 * As preferências ficam no servidor (função avisosAdminPreferencias): 1 chamada ao abrir e 1 por
 * mudança. Os aparelhos são os de Ajustes → Avisos → "Avisos no celular".
 */
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import Interruptor from '@/components/Interruptor.vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'

const TIPOS = [
  { id: 'relatos', rotulo: 'Relatos' },
  { id: 'editores', rotulo: 'Pedidos de editores' },
  { id: 'lista', rotulo: 'Lista de espera' },
  { id: 'falecimentos', rotulo: 'Falecimentos (Wikidata)' },
  { id: 'custo', rotulo: 'Freio de custo ligado' },
  { id: 'documentos', rotulo: 'Documentos acima de 50% (domingo)' },
  { id: 'dublanet', rotulo: 'O DubLanet voltou (fila para completar)' },
]

const ui = useUiStore()
const preferencias = ref(null)
const aparelhos = ref(0)
const salvando = ref(false)

async function chamar(dados = {}) {
  const r = await chamarFuncaoFirebase('avisosAdminPreferencias', dados)
  preferencias.value = r.preferencias
  aparelhos.value = r.aparelhos || 0
}
onMounted(() => chamar().catch(() => { preferencias.value = { ativo: false, relatos: true, editores: true, lista: true, falecimentos: true, documentos: true, custo: true, dublanet: true } }))

async function mudar(mudanca) {
  if (salvando.value || !preferencias.value) return
  salvando.value = true
  try {
    await chamar({ preferencias: { ...preferencias.value, ...mudanca } })
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para salvar.', { icone: 'aviso' })
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <div class="d-flex align-center gap-default">
      <h2 class="m-0">Avisos para você</h2>
      <Interruptor
        class="m-l-auto"
        :model-value="Boolean(preferencias?.ativo)"
        rotulo="Receber avisos do admin no celular"
        :disabled="!preferencias || salvando"
        @update:model-value="mudar({ ativo: $event })"
      />
    </div>
    <p class="texto m-0">
      Uma notificação no celular quando chega algo para você resolver, sem precisar abrir o painel.
    </p>
    <div v-if="preferencias?.ativo" class="barra-filtros" role="group" aria-label="O que avisar">
      <button
        v-for="t in TIPOS"
        :key="t.id"
        class="chip"
        :class="{ ativo: preferencias[t.id] }"
        :aria-pressed="preferencias[t.id]"
        type="button"
        :disabled="salvando"
        @click="mudar({ [t.id]: !preferencias[t.id] })"
      >{{ t.rotulo }}</button>
    </div>
    <p v-if="preferencias?.ativo" class="dica m-0">
      <template v-if="aparelhos">{{ aparelhos }} {{ aparelhos === 1 ? 'aparelho recebe' : 'aparelhos recebem' }} os avisos.</template>
      <template v-else>
        Nenhum aparelho seu está com os avisos ligados: ligue em
        <RouterLink :to="{ name: 'ajustes', query: { aba: 'avisos' } }">Configurações → Notificações</RouterLink> no celular.
      </template>
    </p>
  </section>
</template>

<style scoped>
.dica a { color: var(--gold); }
</style>
