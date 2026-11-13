<script setup>
/*
 * Admin, antes das abas do título: o aviso de que o DubLanet traz outro dublador para quem já tem
 * voz (o lote anota em dublagens/{obra}.dublanetDiferente — services/importacaoEmLote.js).
 * Uma linha só: a mensagem e, no outro extremo, "Diferenças" (o modal com quem diverge) e
 * "Importar" (o Importar dublagem já no tópico: a prévia põe os dois lado a lado). No modal: as diferenças,
 * "Abrir o tópico", "Conferido" (tira o aviso) e "Importar".
 */
import { computed, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import { useDublagensStore } from '@/stores/dublagens'
import { idDoTopicoDublanet } from '@/utils/fichaDublanet'

const props = defineProps({ chave: { type: String, required: true } })
const emit = defineEmits(['importar-dublanet'])

const dublagens = useDublagensStore()
const diferente = computed(() => dublagens.conferenciaDe(props.chave).dublanetDiferente || null)
const tid = computed(() => idDoTopicoDublanet(diferente.value?.url || ''))
// "Ator: Fulano × DubLanet Beltrano; …" → uma linha por ator
const itens = computed(() => String(diferente.value?.texto || '').split(';').map((t) => t.trim()).filter(Boolean))
const aberto = ref(false)

function importar() {
  aberto.value = false
  if (tid.value) emit('importar-dublanet', tid.value)
}
async function conferido() {
  aberto.value = false
  await dublagens.marcarDublanetDiferente(props.chave, null)
}
</script>

<template>
  <section v-if="diferente" class="alerta-dublanet d-flex align-center justify-between gap-default p-default radius-default m-b-md" role="status">
    <p class="mensagem d-flex align-center gap-sx m-0">
      <IconeApp nome="reportar" />
      <span><strong>Tem dados diferentes no DubLanet</strong> · {{ diferente.n }} {{ diferente.n === 1 ? 'ator' : 'atores' }}</span>
    </p>
    <div class="botoes d-flex align-center gap-sx">
      <button class="btn-secundario pequeno" type="button" @click="aberto = true">Diferenças</button>
      <button v-if="tid" class="btn-principal pequeno" type="button" @click="importar">Importar</button>
    </div>

    <ModalBase :aberto="aberto" rotulo="Diferenças no DubLanet" largura="560px" @fechar="aberto = false">
      <h2 class="titulo-modal">Diferenças no DubLanet</h2>
      <p class="descricao-modal">O tópico traz outro dublador para quem já tem voz aqui. Nada foi trocado.</p>
      <ul class="diferencas d-grid gap-sx m-t-default">
        <li v-for="item in itens" :key="item" class="p-sx radius-default">{{ item }}</li>
      </ul>
      <div class="d-flex flex-wrap align-center justify-between gap-default m-t-md">
        <div class="d-flex align-center gap-default">
          <a v-if="diferente.url" class="link-modal" :href="diferente.url" target="_blank" rel="noopener">Abrir o tópico</a>
          <button class="link-modal" type="button" title="Já conferi: tirar o aviso" @click="conferido">Conferido</button>
        </div>
        <button v-if="tid" class="btn-principal" type="button" @click="importar">Importar e comparar</button>
      </div>
    </ModalBase>
  </section>
</template>

<style scoped>
.alerta-dublanet { width: 100%; border: 1px solid rgba(var(--erro-rgb), 0.45); background: rgba(var(--erro-rgb), 0.08); }
.botoes { flex-shrink: 0; }
/* celular: a mensagem numa linha, os dois botões embaixo, dividindo a largura */
@media (max-width: 560px) {
  .alerta-dublanet { flex-wrap: wrap; }
  .botoes { width: 100%; }
  .botoes > * { flex: 1; }
}
.mensagem { min-width: 0; color: var(--cream); font-size: 0.8125rem; }
.mensagem strong { color: var(--erro); font-family: var(--ui); }
.mensagem :deep(svg) { width: 18px; height: 18px; color: var(--erro); flex-shrink: 0; }
.diferencas { margin: 0; padding: 0; list-style: none; }
.diferencas li { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); font-size: 0.8125rem; }
.link-modal { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.8125rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link-modal:hover, .link-modal:focus-visible { color: var(--cream); outline: none; }
</style>
