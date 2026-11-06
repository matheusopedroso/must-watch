<script setup>
/*
 * Cartão da timeline da Descobrir: pôster, título, o que é a novidade
 * ("No digital", "Estreia", "Episódio novo") e, opcionalmente, onde assistir.
 * O pôster só carrega quando o cartão aparece na tela. "Onde assistir" usa
 * midia.provedores se já vier pronto; senão busca ao aparecer (fica no cache).
 * Dentro de uma linha de streaming, use :mostrar-onde="false" (a linha já diz onde).
 * Na grade (DiaDescobrir), `sizes` diz quanto da tela o cartão ocupa: a imagem vem por srcset.
 * Filme do VOD traz `lojas` no lugar de `provedores`: vale o mesmo, sem consultar de novo.
 */
import { computed, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { imagem, srcsetPoster } from '@/services/tmdb/imagens'
import { ondeAssistir } from '@/services/tmdb/descoberta'
import { analisarProvedor, resumoOndeAssistir } from '@/utils/provedores'
import { useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { useMarcaDublagemAdmin, useSeloDublado } from '@/composables/useObrasDubladas'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useSeloRedublagem } from '@/composables/useRedublagens'

const props = defineProps({
  midia: { type: Object, required: true },
  mostrarOnde: { type: Boolean, default: true },
  sizes: { type: String, default: '' },
})
const ui = useUiStore()
const config = useConfigStore()
const router = useRouter()

// série com episódio do dia: abre a série já na temporada, rolando até o episódio
// (mesmo caminho do "Continuar assistindo"); o resto abre a página normalmente
function abrir() {
  const alvo = props.midia.episodioAlvo
  if (props.midia.tipo !== 'serie' || !alvo) return ui.abrirDetalhes(props.midia)
  ui.lembrar(props.midia)
  router.push({
    name: 'temporada',
    params: { serieId: String(props.midia.id), temporada: String(alvo.temporada) },
    query: { episodio: String(alvo.episodio) },
  })
}
// foco na dublagem: "Dublado" nos títulos com voz cadastrada no app; o admin vê o "D" no lugar
const marcaAdmin = useMarcaDublagemAdmin(() => props.midia)
const seloDublado = useSeloDublado(() => props.midia)
const redublagem = useSeloRedublagem(() => props.midia) // mais de uma dublagem: para todos
const dublado = computed(() => (seloDublado.value || redublagem.value) && !marcaAdmin.value)
const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))

const cartao = ref(null)
const visivel = ref(false)
const provedores = ref(props.midia.provedores ?? props.midia.lojas ?? null)
const carregouProvedores = ref(props.midia.provedores !== undefined || props.midia.lojas !== undefined)

const { stop } = useIntersectionObserver(cartao, async ([entrada]) => {
  if (!entrada?.isIntersecting) return
  visivel.value = true
  stop()
  if (!props.mostrarOnde || carregouProvedores.value) return
  provedores.value = await ondeAssistir(props.midia.tipo, props.midia.id)
  carregouProvedores.value = true
}, { rootMargin: '200px' })

// Assinatura/grátis primeiro (os de "Meus streamings" na frente); sem eles, alugar ou comprar
const onde = computed(() => resumoOndeAssistir(provedores.value, meus.value))
const nomeProvedor = (x) => analisarProvedor(x.nome).nome

// séries: o episódio que saiu ("T1 · E5"); estreia: "Estreia · T1 · E1"
const selo = computed(() => {
  const ep = props.midia.episodio
  if (!ep) return props.midia.novidade === 'Episódio novo' ? 'Novo' : props.midia.novidade
  return props.midia.novidade === 'Estreia' ? `Estreia · ${ep}` : ep
})
</script>

<template>
  <button ref="cartao" v-pre-carregar="midia" class="cartao pressionavel" type="button" @click="abrir">
    <span class="poster com-esqueleto">
      <img
        v-if="visivel && midia.poster"
        v-surgir
        loading="lazy"
        :src="imagem(midia.poster, 'c')"
        :srcset="sizes ? srcsetPoster(midia.poster) : undefined"
        :sizes="sizes || undefined"
        :alt="`Pôster de ${midia.titulo}`" />
      <span v-if="dublado" class="selo selo-dublado">{{ redublagem ? `${redublagem} dublagens` : 'Dublado' }}</span>
      <MarcaDublagem v-if="marcaAdmin" class="marca" />
      <span class="selo" :class="{ estreia: midia.novidade === 'Estreia', vod: midia.novidade === 'VOD' }">{{ selo }}</span>
    </span>
    <span class="titulo" :title="midia.titulo">{{ midia.titulo }}</span>
    <span v-if="mostrarOnde" class="onde">
      <template v-if="onde.lista.length">
        <img
          v-for="p in onde.lista"
          :key="p.id"
          class="logo"
          :src="imagem(p.logo, 'p')"
          :alt="nomeProvedor(p)"
          :title="nomeProvedor(p)"
          loading="lazy"
        />
        <small v-if="onde.rotulo">{{ onde.rotulo }}</small>
      </template>
      <small v-else-if="carregouProvedores" class="sem">Sem streaming no Brasil</small>
    </span>
  </button>
</template>

<style scoped>
.cartao {
  display: grid; align-content: start; gap: 4px; width: 100%; min-width: 0; padding: 0;
  border: 0; background: none; color: var(--cream); text-align: left; font: inherit; cursor: pointer;
}
.poster {
  position: relative; display: block; aspect-ratio: 2 / 3; overflow: hidden; margin-bottom: 4px;
  border-radius: 12px; border: 1px solid rgba(var(--cream-rgb), 0.08); background: var(--ink-3);
  transition: border-color 0.15s, transform 0.15s;
}
.cartao:hover .poster, .cartao:focus-visible .poster { border-color: rgba(var(--gold-rgb), 0.5); transform: translateY(-2px); }
.cartao:focus-visible { outline: none; }
.poster img { width: 100%; height: 100%; object-fit: cover; display: block; }
.selo {
  position: absolute; left: 8px; bottom: 8px; padding: 4px 8px; border-radius: 999px;
  background: rgba(var(--veu-rgb), 0.82); color: var(--cream); backdrop-filter: blur(6px);
  font-family: var(--ui); font-size: 0.6562rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap;
}
.selo.estreia { background: var(--gold); color: var(--sobre-destaque); }
.selo.selo-dublado { top: 8px; bottom: auto; border: 1px solid rgba(var(--gold-rgb), 0.45); }
.marca { position: absolute; top: 8px; right: 8px; }
.selo.vod { background: var(--teal); color: var(--sobre-teal); letter-spacing: 0.12em; }
/* uma linha só: o pôster é o destaque, o título confirma (pôster costuma vir em inglês) */
.titulo {
  color: rgba(var(--cream-rgb), 0.9); font-family: var(--ui); font-size: 0.875rem; font-weight: 700; line-height: 1.3;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.onde { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-height: 22px; margin-top: 4px; }
.logo { width: 22px; height: 22px; border-radius: 6px; object-fit: cover; }
.onde small { color: var(--muted); font-size: 0.6875rem; }
.onde .sem { opacity: 0.7; }
</style>
