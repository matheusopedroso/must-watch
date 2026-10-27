<script setup>
/*
 * "O que eu quero ver hoje?" na Início: só o convite.
 *
 * As perguntas moravam aqui, abertas, e empurravam o resto da página para baixo — três linhas
 * antes de qualquer conteúdo, todo dia, inclusive para quem não ia usar. Agora é uma faixa de
 * uma linha, e as perguntas e as escolhas acontecem no modal (ModalQueroVerHoje.vue), que só é
 * montado quando alguém abre: a Início não consulta nada por causa desta seção.
 */
import { defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CabecalhoSecao from './CabecalhoSecao.vue'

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
  <section v-else class="hoje" aria-labelledby="hoje-titulo">
    <CabecalhoSecao id="hoje" titulo="O que eu quero ver hoje?" icone="✨" secao-inicio="hoje" :setas="false" />

    <button type="button" class="convite d-flex align-center gap-default p-default radius-md" @click="abrir">
      <span class="convite-texto">
        <b>Deixa que eu escolho.</b>
        Responda três coisas e eu separo três títulos — do seu Quero ver, das suas listas e do
        que combina com você.
      </span>
      <span class="convite-botao btn primary radius-md smaller" aria-hidden="true">Decidir por mim</span>
    </button>

    <ModalQueroVerHoje v-if="jaAbriu" :aberto="aberto" @fechar="aberto = false" />
  </section>
</template>

<style scoped>
.hoje { margin-bottom: 32px; }
/* a faixa inteira é o botão: no celular, acertar só o rótulo pequeno é desnecessariamente difícil */
.convite {
  width: 100%;
  border: 1px solid rgba(var(--gold-rgb), 0.22);
  background: linear-gradient(100deg, rgba(var(--gold-rgb), 0.08), rgba(var(--cream-rgb), 0.03) 60%);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.convite:hover, .convite:focus-visible { border-color: rgba(var(--gold-rgb), 0.5); outline: none; }
.convite-texto { flex: 1 1 auto; min-width: 0; color: var(--muted); font-family: var(--ui); font-size: 12.5px; line-height: 1.55; }
.convite-texto b { color: var(--cream); font-weight: 800; }
.convite-botao { flex: 0 0 auto; pointer-events: none; }
@media (max-width: 560px) {
  .convite { flex-wrap: wrap; }
  .convite-botao { width: 100%; justify-content: center; text-align: center; }
}
</style>
