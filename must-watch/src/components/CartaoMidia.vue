<script setup>
import { computed } from 'vue'
import BotaoQueroVer from './BotaoQueroVer.vue'
import BotaoLista from './BotaoLista.vue'
import BotaoVisto from './BotaoVisto.vue'
import { imagem } from '@/services/tmdb'
import { useUiStore } from '@/stores/ui'

const props = defineProps({ midia: { type: Object, required: true } })
const ui = useUiStore()

// nota só aparece com votos suficientes para significar alguma coisa
const nota = computed(() =>
  props.midia.nota && props.midia.votos >= 20 ? props.midia.nota.toFixed(1) : null,
)
</script>

<template>
  <article class="cartao" @click="ui.abrirDetalhes(midia)">
    <div class="poster-wrap">
      <img
        v-if="midia.poster"
        class="poster"
        :src="imagem(midia.poster)"
        :alt="`Pôster de ${midia.titulo}`"
        loading="lazy"
      />
      <div v-else class="poster vazio">sem pôster</div>

      <BotaoQueroVer :midia="midia" class="canto-sup" />
      <div class="selos">
        <span v-if="midia.tipo === 'serie'" class="selo serie">Série</span>
        <span v-if="nota" class="selo nota">★ {{ nota }}</span>
      </div>
      <BotaoVisto :midia="midia" class="canto-inf-esq" />
      <BotaoLista :midia="midia" class="canto-inf" />
    </div>
    <h3 class="titulo">{{ midia.titulo }}</h3>
    <p v-if="midia.ano" class="ano">{{ midia.ano }}</p>
  </article>
</template>

<style scoped>
.cartao {
  cursor: pointer;
  min-width: 0;
  animation: subir 0.35s ease both;
}
.poster-wrap {
  position: relative;
}
.poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
  border-radius: 10px;
  object-fit: cover;
  background: var(--ink-2);
  box-shadow:
    0 14px 34px rgba(0, 0, 0, 0.55),
    0 0 0 1px rgba(244, 237, 224, 0.07);
  transition: transform 0.18s ease;
}
.poster.vazio {
  display: grid;
  place-items: center;
  color: var(--muted);
  font-size: 11px;
}
.cartao:hover .poster {
  transform: translateY(-3px);
}
/* "Decide por mim": o escolhido pulsa antes de abrir */
.cartao.destaque .poster {
  animation: pulsar 0.45s ease;
}
@keyframes pulsar {
  50% {
    transform: scale(1.06);
    box-shadow:
      0 0 0 3px var(--gold),
      0 18px 40px rgba(232, 184, 75, 0.35);
  }
}
.canto-sup {
  position: absolute;
  top: 7px;
  left: 7px;
}
.canto-inf-esq {
  position: absolute;
  bottom: 7px;
  left: 7px;
}
.canto-inf {
  position: absolute;
  bottom: 7px;
  right: 7px;
}
.selos {
  position: absolute;
  top: 7px;
  right: 7px;
  display: flex;
  gap: 5px;
}
.selo {
  background: rgba(20, 16, 10, 0.7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 7px;
  border-radius: 7px;
  line-height: 1.4;
}
.selo.nota {
  color: var(--gold);
}
.selo.serie {
  color: var(--teal);
  border: 1px solid rgba(111, 168, 160, 0.45);
}
.titulo {
  font-family: var(--display);
  font-weight: 700;
  font-size: 0.98rem;
  line-height: 1.25;
  margin: 9px 2px 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ano {
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin: 3px 2px 0;
}
</style>
