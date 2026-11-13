<script setup>
/*
 * Admin, antes das abas do título: o aviso de que o DubLanet traz outro dublador para quem já tem
 * voz (o lote anota em dublagens/{obra}.dublanetDiferente — services/importacaoEmLote.js). Mostra
 * quem diverge, abre o tópico, "Importar e comparar" (o modal no tópico: a prévia põe os dois lado
 * a lado) e "Conferido" (tira o aviso).
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { useDublagensStore } from '@/stores/dublagens'
import { idDoTopicoDublanet } from '@/utils/fichaDublanet'

const props = defineProps({ chave: { type: String, required: true } })
const emit = defineEmits(['importar-dublanet'])

const dublagens = useDublagensStore()
const diferente = computed(() => dublagens.conferenciaDe(props.chave).dublanetDiferente || null)
const tid = computed(() => idDoTopicoDublanet(diferente.value?.url || ''))
// "Ator: Fulano × DubLanet Beltrano; …" → uma linha por ator
const itens = computed(() => String(diferente.value?.texto || '').split(';').map((t) => t.trim()).filter(Boolean))

const conferido = () => dublagens.marcarDublanetDiferente(props.chave, null)
</script>

<template>
  <section v-if="diferente" class="alerta-dublanet d-grid gap-sx p-default radius-default m-b-md" role="status">
    <div class="d-flex align-start gap-sx">
      <IconeApp nome="reportar" />
      <p class="m-0">
        <strong>Tem dados diferentes no DubLanet</strong>
        <span class="txt-color-muted"> · {{ diferente.n }} {{ diferente.n === 1 ? 'ator' : 'atores' }}. Nada foi trocado.</span>
      </p>
    </div>
    <ul v-if="itens.length" class="lista d-grid gap-sx">
      <li v-for="item in itens" :key="item">{{ item }}</li>
    </ul>
    <div class="d-flex flex-wrap align-center gap-default">
      <button v-if="tid" class="acao" type="button" @click="emit('importar-dublanet', tid)">Importar e comparar</button>
      <a v-if="diferente.url" class="acao" :href="diferente.url" target="_blank" rel="noopener">Abrir o tópico</a>
      <button class="acao secundaria" type="button" title="Já conferi: tirar o aviso" @click="conferido">Conferido</button>
    </div>
  </section>
</template>

<style scoped>
.alerta-dublanet { width: 100%; border: 1px solid rgba(var(--erro-rgb), 0.45); background: rgba(var(--erro-rgb), 0.08); font-size: 0.8125rem; }
.alerta-dublanet strong { color: var(--erro); font-family: var(--ui); }
.alerta-dublanet :deep(svg) { width: 18px; height: 18px; color: var(--erro); flex-shrink: 0; }
.lista { margin: 0; padding: 0 0 0 24px; color: var(--cream); }
.acao { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.acao.secundaria { color: var(--muted); }
.acao:hover, .acao:focus-visible { color: var(--cream); outline: none; }
</style>
