<script setup>
/*
 * Trailer do título, com uma aba por versão (Dublado · Legendado · Original).
 * Mostra só a miniatura; o player do YouTube (domínio sem cookies) só carrega
 * no clique — a página não baixa o YouTube inteiro para quem não vai assistir.
 */
import { computed, ref, watch } from 'vue'

const props = defineProps({
  trailers: { type: Array, default: () => [] }, // [{ versao, rotulo, chave, nome }]
  titulo: { type: String, default: '' },
})

const versao = ref('')
const tocando = ref(false)
watch(() => props.trailers, (lista) => {
  versao.value = lista?.[0]?.versao || ''
  tocando.value = false
}, { immediate: true })

const atual = computed(() => props.trailers.find((t) => t.versao === versao.value) || props.trailers[0] || null)
const miniatura = computed(() => (atual.value ? `https://i.ytimg.com/vi/${atual.value.chave}/hqdefault.jpg` : ''))
const player = computed(() => (atual.value
  ? `https://www.youtube-nocookie.com/embed/${atual.value.chave}?autoplay=1&rel=0&modestbranding=1`
  : ''))

function trocar(v) {
  versao.value = v
  tocando.value = false
}
</script>

<template>
  <section v-if="atual" class="trailer">
    <div class="trailer-cabecalho">
      <div class="kicker">Trailer</div>
      <div v-if="trailers.length > 1" class="versoes" role="tablist" aria-label="Versão do trailer">
        <button
          v-for="t in trailers"
          :key="t.versao"
          class="versao"
          :class="{ ativa: t.versao === atual.versao }"
          type="button"
          role="tab"
          :aria-selected="t.versao === atual.versao"
          @click="trocar(t.versao)"
        >{{ t.rotulo }}</button>
      </div>
      <span v-else class="versao-unica">{{ atual.rotulo }}</span>
    </div>

    <div class="tela">
      <iframe
        v-if="tocando"
        :key="atual.chave"
        :src="player"
        :title="`${atual.nome} — ${titulo}`"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
      ></iframe>
      <button v-else class="capa" type="button" :aria-label="`Assistir: ${atual.nome}`" @click="tocando = true">
        <img :src="miniatura" :alt="''" loading="lazy" />
        <span class="play" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
        </span>
        <span class="nome">{{ atual.nome }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.trailer { margin-top: 28px; }
.trailer-cabecalho { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
.kicker { color: var(--muted); font-size: 10px; letter-spacing: 0.18em; text-transform: uppercase; }
.versoes { display: flex; gap: 6px; flex-wrap: wrap; }
.versao, .versao-unica {
  padding: 6px 12px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14); background: none;
  color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.04em;
}
.versao { cursor: pointer; }
.versao:hover { color: var(--cream); }
.versao.ativa { color: var(--cream); border-color: rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.1); }
.tela {
  position: relative; width: 100%; max-width: 860px; aspect-ratio: 16 / 9; overflow: hidden;
  border-radius: 16px; border: 1px solid rgba(244, 237, 224, 0.1); background: #000;
}
iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.capa { position: absolute; inset: 0; width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: pointer; }
.capa img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.82; transition: opacity 0.2s; }
.capa:hover img, .capa:focus-visible img { opacity: 1; }
.play {
  position: absolute; top: 50%; left: 50%; width: 68px; height: 68px; transform: translate(-50%, -50%);
  display: grid; place-items: center; border-radius: 50%; background: rgba(232, 184, 75, 0.92);
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5); transition: transform 0.2s;
}
.capa:hover .play { transform: translate(-50%, -50%) scale(1.06); }
.play svg { width: 28px; height: 28px; margin-left: 4px; fill: #231803; }
.nome {
  position: absolute; left: 0; right: 0; bottom: 0; padding: 28px 16px 12px; text-align: left;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.75)); color: var(--cream);
  font-family: var(--ui); font-size: 13px; font-weight: 700;
}
@media (max-width: 560px) {
  .play { width: 54px; height: 54px; }
  .play svg { width: 22px; height: 22px; }
}
</style>
