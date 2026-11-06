<script setup>
/*
 * "O que eu quero ver hoje?" na Início: só o convite, numa linha discreta (sem caixa nem
 * cabeçalho: a Início fica com as faixas, e o convite não corta a passagem do banner para elas).
 * Ligar, desligar e mudar de lugar: Ajustes → Seções da Início.
 *
 * As perguntas moravam aqui, abertas, e empurravam o resto da página para baixo — três linhas
 * antes de qualquer conteúdo, todo dia, inclusive para quem não ia usar. Agora é uma faixa de
 * uma linha, e as perguntas e as escolhas acontecem no modal (ModalQueroVerHoje.vue), que só é
 * montado quando alguém abre: a Início não consulta nada por causa desta seção.
 */
import { defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import IconeApp from './IconeApp.vue'

/*
 * `soModal`: só o modal, sem a faixa — é como a Início atende o atalho "/?abrir=hoje" quando a
 * pessoa escondeu esta seção (Ajustes → Seções da Início).
 */
const props = defineProps({ soModal: { type: Boolean, default: false } })
const route = useRoute()
const router = useRouter()

// montado na primeira abertura: quem nunca usa não baixa nem o código do modal
const ModalQueroVerHoje = defineAsyncComponent(() => import('./ModalQueroVerHoje.vue'))

const aberto = ref(false)
const jaAbriu = ref(false)

function abrir() {
  jaAbriu.value = true
  aberto.value = true
}

/*
 * "/?abrir=hoje" (atalho do ícone do app): abre direto e limpa o endereço (voltar não reabre).
 * É um watch, não onMounted: com o app já aberto, o atalho só troca o endereço da Início.
 */
watch(() => route.query.abrir, (pedido) => {
  if (pedido !== 'hoje') return
  abrir()
  const { abrir: _abrir, ...resto } = route.query
  router.replace({ query: resto })
}, { immediate: true })
</script>

<template>
  <ModalQueroVerHoje v-if="props.soModal" :aberto="aberto" @fechar="aberto = false" />
  <section v-else class="hoje m-b-md" aria-label="O que eu quero ver hoje?">
    <!-- uma linha: o texto e o "Deixa que eu escolho", que abre as três perguntas -->
    <!-- a seta vai dentro do texto: quebrando a linha (celular), ela acompanha o "escolho" -->
    <button type="button" class="convite d-flex align-center gap-sx radius-pilula" @click="abrir">
      <span class="convite-icone" aria-hidden="true">✨</span>
      <span class="convite-texto">Não sabe o que ver? <b>Deixa que eu escolho<IconeApp nome="seta-direita" class="convite-seta" /></b></span>
    </button>

    <ModalQueroVerHoje v-if="jaAbriu" :aberto="aberto" @fechar="aberto = false" />
  </section>
</template>

<style scoped>
/* uma linha de texto que é botão (a área de toque tem 40px de altura, mas sem caixa à vista) */
.convite {
  min-height: 40px;
  max-width: 100%;
  padding: 8px 16px 8px 0;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
}
.convite-texto { min-width: 0; }
.convite-texto b { color: var(--gold); font-weight: 700; }
.convite-seta { width: 16px; height: 16px; margin-left: 4px; vertical-align: -3px; color: var(--gold); transition: transform 0.15s ease; }
.convite:hover .convite-texto b, .convite:focus-visible .convite-texto b { text-decoration: underline; text-underline-offset: 4px; }
.convite:hover .convite-seta { transform: translateX(4px); }
.convite:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .convite-seta { transition: none; } }
</style>
