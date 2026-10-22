<script setup>
/*
 * Uma pergunta do Jogo da voz (jogo livre e Desafio do dia): o andamento, o pôster com o
 * personagem e as 4 vozes. Depois de escolher, mostra a certa, o link para o dublador e o botão
 * para seguir. Quem usa guarda as respostas; aqui é só a tela.
 */
import { RouterLink } from 'vue-router'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { imagem } from '@/services/tmdb/imagens'

const props = defineProps({
  pergunta: { type: Object, required: true },   // { obra, certa, opcoes } (utils/jogoVoz.js)
  indice: { type: Number, required: true },
  total: { type: Number, required: true },
  respostas: { type: Array, default: () => [] }, // [true, false, …] das anteriores (e desta, se respondida)
  escolhida: { type: [String, Number], default: null },
  ultima: { type: Boolean, default: false },
  rotuloFim: { type: String, default: 'Ver resultado' },
})
const emit = defineEmits(['escolher', 'seguir'])

const respondida = () => props.escolhida !== null
const acertos = () => props.respostas.filter(Boolean).length
const estadoDaOpcao = (o) => {
  if (!respondida()) return ''
  if (o.id === props.pergunta.certa.id) return 'certa'
  return o.id === props.escolhida ? 'errada' : 'apagada'
}
</script>

<template>
  <section class="cartao-jogo d-grid gap-default p-default radius-default" aria-live="polite">
    <div class="d-flex align-center justify-between gap-sx">
      <span class="contador txt-color-golden txt-weight-bold">Pergunta {{ indice + 1 }} de {{ total }}</span>
      <span class="placar txt-color-muted">{{ acertos() }} {{ acertos() === 1 ? 'acerto' : 'acertos' }}</span>
    </div>
    <div class="progresso d-flex gap-sx" aria-hidden="true">
      <span v-for="i in total" :key="i" class="parte radius-full" :class="{ certa: respostas[i - 1] === true, errada: respostas[i - 1] === false }" />
    </div>

    <div class="d-flex align-center gap-default">
      <img class="poster radius-sx" :src="imagem(pergunta.obra.poster, 'c')" :alt="`Pôster de ${pergunta.obra.titulo}`" width="96" height="144" />
      <div class="d-grid gap-sx">
        <span class="txt-color-muted legenda">Quem dubla</span>
        <strong class="personagem">{{ pergunta.obra.personagem }}</strong>
        <span class="txt-color-muted">em {{ pergunta.obra.titulo }}</span>
      </div>
    </div>

    <div class="opcoes d-grid gap-sx">
      <button
        v-for="o in pergunta.opcoes"
        :key="o.id"
        class="opcao radius-md p-default"
        :class="estadoDaOpcao(o)"
        type="button"
        :disabled="respondida()"
        @click="emit('escolher', o)"
      >{{ o.nome }}</button>
    </div>

    <div v-if="respondida()" class="d-flex flex-wrap align-center justify-between gap-sx">
      <component :is="rotaPessoa(pergunta.certa.id) ? RouterLink : 'span'" class="link-voz" :to="rotaPessoa(pergunta.certa.id, { aba: 'dublados' })">
        {{ escolhida === pergunta.certa.id ? 'Isso!' : 'Era' }} {{ pergunta.certa.nome }} →
      </component>
      <button class="btn primary radius-md small" type="button" @click="emit('seguir')">{{ ultima ? rotuloFim : 'Próxima' }}</button>
    </div>
  </section>
</template>

<style scoped>
.contador { font-family: var(--ui); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.placar { font-size: 12px; }
.parte { flex: 1; height: 4px; background: rgba(244, 237, 224, 0.12); }
.parte.certa { background: var(--teal); }
.parte.errada { background: #d98a78; }
.poster { flex: 0 0 96px; width: 96px; height: 144px; object-fit: cover; background: var(--ink-3); }
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.personagem { font-family: var(--display); font-size: 24px; line-height: 1.15; }
.opcoes { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.opcao {
  min-height: 56px; border: 1px solid rgba(244, 237, 224, 0.14); background: rgba(244, 237, 224, 0.04);
  color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 700; line-height: 1.3; cursor: pointer;
  transition: border-color 0.2s, background 0.2s, opacity 0.2s;
}
.opcao:not(:disabled):hover { border-color: rgba(var(--gold-rgb), 0.5); }
.opcao:disabled { cursor: default; }
.opcao.certa { border-color: var(--teal); background: rgba(111, 168, 160, 0.18); }
.opcao.errada { border-color: #d98a78; background: rgba(217, 138, 120, 0.16); }
.opcao.apagada { opacity: 0.45; }
.link-voz { color: var(--gold); font-size: 13px; font-weight: 700; }
@media (max-width: 560px) {
  .opcoes { grid-template-columns: minmax(0, 1fr); }
}
</style>
