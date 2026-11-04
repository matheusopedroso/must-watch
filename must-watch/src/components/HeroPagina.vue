<script setup>
/*
 * O banner do topo das telas — o padrão do app: banner em cima, conteúdo organizado embaixo.
 * Usado pelas listas (HeroLista.vue) e pelo Perfil (AjustesView.vue).
 *
 * A cena (`cena`, caminho do TMDB) vai de ponta a ponta, sobe por baixo do menu e some aos poucos
 * embaixo, mostrando o fundo da página (como o banner da Início). Sem cena, um pôster desfocado
 * (`poster`); sem nenhum, só o fundo. O texto (slot padrão) fica à esquerda e as ações (slot
 * "acoes") à direita, encostados embaixo, na largura do conteúdo; no celular, uma coluna só.
 *
 * `cenas` (2 ou mais): as cenas se alternam sozinhas, uma dissolvendo na outra, com uma aproximação
 * lenta na que está à vista (as páginas especiais). O relógio é o do carrossel da Início
 * (composables/usePassarSozinho.js): respeita "Passar sozinho" em Aparência e o "reduzir movimento"
 * do sistema, e para com a aba em segundo plano ou o banner fora da tela. Só a cena à vista e a
 * próxima são baixadas; as outras, quando chega a vez. Avisa a cena da vez (`cena`), para a
 * página levar o tom dela (AmbienteCena.vue), como o banner da Início.
 *
 * Enquanto a cena nítida baixa, aparece o borrão dela (a mesma em tamanho pequeno, que a cor
 * ambiente já baixou: assets/components/_surgir.scss); a nítida surge por cima quando chega. Nas que
 * se alternam, a da vez só entra quando já chegou (senão a anterior fica).
 */
import { computed, ref, watch } from 'vue'
import { imagem, imagemFundo, SIZES_CENA, srcsetBanner } from '@/services/tmdb/imagens'
import { usePassarSozinho } from '@/composables/usePassarSozinho'

const props = defineProps({
  cena: { type: String, default: null },
  cenas: { type: Array, default: () => [] }, // caminhos do TMDB: com 2 ou mais, alternam
  poster: { type: String, default: null },
})

const banner = ref(null)
const alternando = computed(() => props.cenas.length > 1)
const primeira = computed(() => (alternando.value ? props.cenas[0] : props.cena) || null)
const atual = ref(0)
const baixadas = ref(new Set([0, 1])) // a primeira e a próxima
const prontas = ref(new Set()) // as que já chegaram
const visivel = ref(-1) // a que está à vista: a da vez, assim que chega (até lá, a anterior ou o borrão)
function proxima() {
  const n = props.cenas.length
  if (n < 2) return
  atual.value = (atual.value + 1) % n
  baixadas.value = new Set([...baixadas.value, atual.value, (atual.value + 1) % n])
}
function chegou(i) {
  prontas.value = new Set([...prontas.value, i])
}
watch([atual, prontas], () => { if (prontas.value.has(atual.value)) visivel.value = atual.value }, { immediate: true })
watch(() => props.cenas.join(), () => {
  atual.value = 0
  baixadas.value = new Set([0, 1])
  prontas.value = new Set()
  visivel.value = -1
})
usePassarSozinho(proxima, { intervalo: 7000, total: () => props.cenas.length, alvo: banner })

const emit = defineEmits(['cena'])
watch(() => (alternando.value ? props.cenas[atual.value] : props.cena) || null, (c) => emit('cena', c), { immediate: true })
</script>

<template>
  <section ref="banner" class="banner-pagina">
    <div class="fundo" aria-hidden="true">
      <img v-if="primeira" :key="`borrao${primeira}`" class="fundo-img borrao" :src="imagem(primeira, 'c')" alt="" />
      <template v-if="alternando">
        <img
          v-for="(c, i) in cenas"
          :key="c"
          class="fundo-img alternada"
          :class="{ ativa: i === visivel }"
          :src="baixadas.has(i) ? imagemFundo(c) : undefined"
          :srcset="baixadas.has(i) ? srcsetBanner(c) : undefined"
          :sizes="SIZES_CENA"
          alt=""
          :fetchpriority="i === 0 ? 'high' : 'auto'"
          decoding="async"
          @load="chegou(i)"
          @error="chegou(i)"
        />
      </template>
      <img
        v-else-if="cena"
        :key="cena"
        v-surgir
        class="fundo-img"
        :src="imagemFundo(cena)"
        :srcset="srcsetBanner(cena)"
        :sizes="SIZES_CENA"
        alt=""
        fetchpriority="high"
      />
      <img v-else-if="poster" class="fundo-img desfocado" :src="imagem(poster, 'c')" alt="" />
      <div class="veu" />
    </div>

    <div class="miolo d-grid gap-md">
      <div class="texto d-grid gap-default">
        <slot />
      </div>
      <div v-if="$slots.acoes" class="acoes d-flex flex-wrap align-center gap-sx">
        <slot name="acoes" />
      </div>
    </div>
  </section>
</template>

<style scoped>
/* sobe por baixo do menu (o .wrap reserva --topo-pagina) e vai de ponta a ponta */
.banner-pagina {
  position: relative;
  isolation: isolate;
  margin-top: calc(-1 * var(--topo-pagina));
  margin-bottom: 24px;
}
/* some aos poucos embaixo, mostrando o fundo de verdade da página (como o banner da Início). A
   máscara fica no bloco, não em cada imagem: a cena que se aproxima (maior que o bloco) não corta
   o degradê, e a curva desce suave até sumir na borda (sem a linha onde o banner acaba) */
.fundo {
  position: absolute; inset: 0; z-index: -1; overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 40%, rgba(0, 0, 0, 0.75) 60%, rgba(0, 0, 0, 0.35) 80%, rgba(0, 0, 0, 0.1) 92%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 40%, rgba(0, 0, 0, 0.75) 60%, rgba(0, 0, 0, 0.35) 80%, rgba(0, 0, 0, 0.1) 92%, transparent 100%);
}
.fundo-img,
.veu { position: absolute; inset: 0; }
.fundo-img { width: 100%; height: 100%; object-fit: cover; object-position: center 30%; }
/* as cenas que se alternam: a da vez aparece por cima, dissolvendo, e se aproxima devagar */
.fundo-img.alternada { opacity: 0; transform: scale(1.06); transition: opacity 1.2s ease, transform 8s linear; }
.fundo-img.alternada.ativa { opacity: 1; transform: scale(1); }
@media (prefers-reduced-motion: reduce) {
  .fundo-img.alternada { transition: none; transform: none; }
}
.fundo-img.borrao { transform: scale(1.08); }
.fundo-img.surge { transition-duration: 0.5s; }
.fundo-img.desfocado { filter: blur(32px) saturate(1.2); transform: scale(1.2); opacity: 0.6; }
.veu {
  background:
    linear-gradient(to bottom, rgba(var(--ink-rgb), 0.6) 0%, rgba(var(--ink-rgb), 0) 28%),
    linear-gradient(to right, rgba(var(--ink-rgb), 0.85) 0%, rgba(var(--ink-rgb), 0.35) 55%, rgba(var(--ink-rgb), 0.2) 100%),
    linear-gradient(to top, rgba(var(--ink-rgb), 0.7) 0%, rgba(var(--ink-rgb), 0) 50%);
}

/* texto à esquerda, ações à direita, na largura do conteúdo, encostados embaixo */
.miolo {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  min-height: clamp(400px, 60vh, 600px);
  margin: 0 auto;
  padding: calc(var(--topo-pagina) + 48px) 0 32px;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
}
.texto { max-width: 640px; }
.acoes { justify-content: flex-end; }

/* celular e tablet: tudo numa coluna, as ações embaixo do texto */
@media (max-width: 760px) {
  .miolo { grid-template-columns: 1fr; min-height: clamp(360px, 56vh, 520px); padding-bottom: 24px; }
  .acoes { justify-content: flex-start; }
}
</style>
