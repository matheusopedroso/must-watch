<script setup>
/*
 * As perguntas do "O que ver" (utils/oQueVer.js → PERGUNTAS): filme ou série, gênero (vários),
 * época e classificação indicativa. Começa com as últimas respostas; só vale ao tocar em
 * "Ver sugestões" (fechar no X mantém as que estavam).
 */
import { ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { PERGUNTAS, RESPOSTAS_PADRAO } from '@/utils/oQueVer'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  respostas: { type: Object, required: true },
})
const emit = defineEmits(['fechar', 'responder'])

const rascunho = ref({ ...RESPOSTAS_PADRAO })
watch(() => props.aberto, (aberto) => {
  if (aberto) rascunho.value = { ...props.respostas, generos: [...props.respostas.generos] }
}, { immediate: true })

const marcada = (p, o) => (p.multipla ? rascunho.value[p.id].includes(o.id) : rascunho.value[p.id] === o.id)
function marcar(p, o) {
  if (!p.multipla) { rascunho.value[p.id] = o.id; return }
  const lista = rascunho.value[p.id]
  rascunho.value[p.id] = lista.includes(o.id) ? lista.filter((x) => x !== o.id) : [...lista, o.id]
}

const limpar = () => { rascunho.value = { ...RESPOSTAS_PADRAO, generos: [] } }
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="O que você quer ver?" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo m-0">O que você quer ver?</h2>
    <p class="desc">Escolha o que quiser — o que ficar em branco vale qualquer um.</p>

    <fieldset v-for="p in PERGUNTAS" :key="p.id" class="pergunta m-t-md p-0">
      <legend class="pergunta-titulo">
        {{ p.titulo }}<span v-if="p.multipla" class="dica"> · pode marcar mais de um</span>
      </legend>
      <div class="d-flex flex-wrap gap-sx m-t-sx">
        <button
          v-for="o in p.opcoes"
          :key="o.id"
          type="button"
          class="chip"
          :class="{ ativo: marcada(p, o) }"
          :aria-pressed="marcada(p, o)"
          @click="marcar(p, o)"
        >
          {{ o.rotulo }}
        </button>
      </div>
    </fieldset>

    <div class="modal-rodape-fixo justify-between">
      <button type="button" class="btn-link" @click="limpar">Limpar</button>
      <button type="button" class="btn-principal" @click="emit('responder', rascunho)">Ver sugestões</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
.desc { margin: 8px 0 0; color: var(--muted); font-size: 0.875rem; }
.pergunta { border: 0; min-width: 0; }
.pergunta-titulo { padding: 0; color: var(--cream); font-family: var(--ui); font-size: 0.875rem; font-weight: 700; }
.dica { color: var(--muted); font-weight: 400; }
</style>
