<script setup>
import { computed, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import BotaoQueroVer from './BotaoQueroVer.vue'
import BotaoLista from './BotaoLista.vue'
import BotaoVisto from './BotaoVisto.vue'
import { imagem, imagemFundo, srcsetCena, srcsetPoster } from '@/services/tmdb'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { mostraNoCartao } from '@/utils/aparencia'

const props = defineProps({
  midia: { type: Object, required: true },
  soPoster: { type: Boolean, default: false }, // sem título/ano embaixo (o pôster já identifica)
  /*
   * Quanto da tela este cartão ocupa, para o navegador escolher a versão da imagem. O padrão
   * é o dos trilhos de detalhe (210 px fixos, 150 no celular — TrilhoComSetas.vue); a grade
   * manda o seu, que muda com o tamanho escolhido em Aparência (GradeMidias.vue).
   */
  sizes: { type: String, default: '(max-width: 560px) 150px, 210px' },
})
const ui = useUiStore()
const config = useConfigStore()

/* Formato do cartão (Perfil → Aparência): pôster 2:3 ou cena 16:9.
   Sem cena no TMDB o cartão cai no pôster — melhor um pôster do que um buraco. */
const emCena = computed(() => config.aparencia?.cartao === 'cena' && Boolean(props.midia.fundo))
const arte = computed(() => (emCena.value ? props.midia.fundo : props.midia.poster))

// Só define o src quando o cartão realmente chega à viewport.
// Isso evita que dezenas de pôsteres abaixo da dobra sejam baixados durante a abertura da tela.
const cartao = ref(null)
const imagemCarregada = ref(false)

useIntersectionObserver(
  cartao,
  ([entrada]) => {
    if (!entrada?.isIntersecting) return
    imagemCarregada.value = true
  },
  { rootMargin: '0px' },
)

/* o que aparece no cartão: Perfil → Aparência (utils/aparencia.js) */
const mostra = (campo) => mostraNoCartao(config.aparencia, campo)

// nota só aparece com votos suficientes para significar alguma coisa
const nota = computed(() => (mostra('nota') && props.midia.nota && props.midia.votos >= 20
  ? props.midia.nota.toFixed(1)
  : null))
const temSelo = computed(() => Boolean(nota.value) || (mostra('tipo') && props.midia.tipo === 'serie'))
</script>

<template>
  <article ref="cartao" v-pre-carregar="midia" class="cartao pressionavel" :aria-label="soPoster ? midia.titulo : undefined" @click="ui.abrirDetalhes(midia)">
    <div class="poster-wrap">
      <img v-surgir
        v-if="arte"
        class="poster"
        :class="{ cena: emCena }"
        :src="imagemCarregada ? (emCena ? imagemFundo(arte) : imagem(arte, 'c')) : undefined"
        :srcset="imagemCarregada ? (emCena ? srcsetCena(arte) : srcsetPoster(arte)) : undefined"
        :sizes="sizes"
        :alt="emCena ? `Cena de ${midia.titulo}` : `Pôster de ${midia.titulo}`"
        loading="lazy"
      />
      <div v-else class="poster vazio">sem pôster</div>

      <template v-if="mostra('acoes')">
        <BotaoQueroVer :midia="midia" class="canto-sup" />
        <BotaoVisto :midia="midia" class="canto-inf-esq" />
        <BotaoLista :midia="midia" class="canto-inf" />
      </template>
      <div v-if="temSelo" class="selos">
        <span v-if="mostra('tipo') && midia.tipo === 'serie'" class="selo serie">Série</span>
        <span v-if="nota" class="selo nota">★ {{ nota }}</span>
      </div>
    </div>
    <template v-if="!soPoster">
      <h3 class="titulo">{{ midia.titulo }}</h3>
      <p v-if="midia.ano && mostra('ano')" class="ano">{{ midia.ano }}</p>
    </template>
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
    overflow: hidden;
    border-radius: 8px;
}
.poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
border-radius: 8px;
  object-fit: cover;
  background: var(--ink-2);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.55),
    0 0 0 1px rgba(244, 237, 224, 0.07);
  transition: transform 0.18s ease;
}
.poster.cena { aspect-ratio: 16 / 9; }
.poster.vazio {
  display: grid;
  place-items: center;
  color: var(--muted);
font-size: 12px;
}
.cartao:hover .poster{
  transform: scale(1.03);
}
/* "Decide por mim": o escolhido pulsa antes de abrir */
.cartao.destaque .poster {
  animation: pulsar 0.45s ease;
}
@keyframes pulsar {
  50% {
    transform: scale(1.06);
    box-shadow: 0 0 0 3px var(--gold),
      0 18px 40px rgba(var(--gold-rgb), 0.35);
  }
}
.canto-sup {
  position: absolute;
top: 8px;
left: 8px;
}
.canto-inf-esq {
  position: absolute;
bottom: 8px;
left: 8px;
}
.canto-inf {
  position: absolute;
bottom: 8px;
right: 8px;
}
.selos {
  position: absolute;
top: 8px;
right: 8px;
  display: flex;
gap: 8px;
}
.selo {
  background: rgba(20, 16, 10, 0.7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
font-size: 12px;
  font-weight: 700;
padding: 4px 8px;
border-radius: 8px;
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
font-size: 16px;
  line-height: 1.25;
margin: 8px 4px 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ano {
font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--muted);
margin: 4px 4px 0;
}
</style>
