<script setup>
/*
 * Trailers do título, discretos: uma fileira de miniaturas pequenas (uma por versão:
 * Dublado · Legendado · Original). O player do YouTube (domínio sem cookies) só carrega
 * ao tocar, numa janela por cima da página — quem não vai assistir não baixa o YouTube.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  trailers: { type: Array, default: () => [] }, // [{ versao, rotulo, chave, nome }]
  titulo: { type: String, default: '' },
})

const aberto = ref(null) // trailer tocando na janela

/*
 * Vídeo removido/privado no YouTube: a miniatura vem como a imagem cinza padrão
 * de 120×90 (a real tem 320×180). Ao carregar, essas saem da lista.
 */
const indisponiveis = ref(new Set())
const visiveis = computed(() => props.trailers.filter((t) => !indisponiveis.value.has(t.chave)))
function conferirMiniatura(evento, t) {
  const img = evento.target
  if (img.naturalWidth && img.naturalWidth <= 120) indisponiveis.value = new Set([...indisponiveis.value, t.chave])
}
const marcarIndisponivel = (t) => { indisponiveis.value = new Set([...indisponiveis.value, t.chave]) }

const miniatura = (t) => `https://i.ytimg.com/vi/${t.chave}/mqdefault.jpg`
const player = (t) => `https://www.youtube-nocookie.com/embed/${t.chave}?autoplay=1&rel=0&modestbranding=1`

function abrir(t) {
  aberto.value = t
  document.body.style.overflow = 'hidden'
}
function fechar() {
  aberto.value = null
  document.body.style.overflow = ''
}
const tecla = (e) => { if (e.key === 'Escape' && aberto.value) fechar() }
window.addEventListener('keydown', tecla)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', tecla)
  document.body.style.overflow = ''
})
watch(() => props.trailers, () => {
  if (aberto.value) fechar()
  indisponiveis.value = new Set()
})
</script>

<template>
  <section v-if="visiveis.length" class="trailers">
    <h2 class="titulo-secao">Trailers e extras</h2>
    <TrilhoComSetas largura="240px" largura-movel="200px" espaco="12px" rotulo="Trailers">
      <button
        v-for="t in visiveis"
        :key="t.versao + t.chave"
        class="video"
        type="button"
        :aria-label="`Assistir: ${t.nome} (${t.rotulo})`"
        @click="abrir(t)"
      >
        <span class="capa">
          <img :src="miniatura(t)" alt="" loading="lazy" @load="conferirMiniatura($event, t)" @error="marcarIndisponivel(t)" />
          <span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg></span>
        </span>
        <span class="nome">{{ t.nome }}</span>
        <span class="rotulo">Trailer · {{ t.rotulo }}</span>
      </button>
    </TrilhoComSetas>

    <Teleport to="body">
      <div v-if="aberto" class="janela" role="dialog" aria-modal="true" :aria-label="`${aberto.nome} — ${titulo}`" @click.self="fechar">
        <div class="janela-conteudo">
          <button class="fechar" type="button" aria-label="Fechar trailer" @click="fechar">×</button>
          <div class="tela">
            <iframe
              :key="aberto.chave"
              :src="player(aberto)"
              :title="`${aberto.nome} — ${titulo}`"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowfullscreen
              referrerpolicy="strict-origin-when-cross-origin"
            ></iframe>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.trailers { margin-top: 28px; }
.titulo-secao { margin: 0 0 12px; font-family: var(--display); font-size: 18px; font-weight: 700; }
.video {
  padding: 0; border: 0; background: none; cursor: pointer;
  color: inherit; text-align: left; display: grid; gap: 4px;
}
.capa {
  position: relative; display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 10px;
  border: 1px solid rgba(244, 237, 224, 0.12); background: #000;
}
.capa img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.9; transition: opacity 0.2s, transform 0.3s; }
.video:hover .capa, .video:focus-visible .capa { border-color: rgba(232, 184, 75, 0.6); }
.video:hover .capa img { opacity: 1; transform: scale(1.03); }
.video:focus-visible { outline: none; }
.play {
  position: absolute; top: 50%; left: 50%; width: 40px; height: 40px; transform: translate(-50%, -50%);
  display: grid; place-items: center; border-radius: 50%; background: rgba(0, 0, 0, 0.55);
  opacity: 0; transition: opacity 0.2s;
}
.video:hover .play, .video:focus-visible .play { opacity: 1; }
.play svg { width: 18px; height: 18px; margin-left: 3px; fill: #fff; }
.nome { margin-top: 4px; font-family: var(--ui); font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rotulo { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 600; }

.janela {
  position: fixed; inset: 0; z-index: 400; display: grid; place-items: center; padding: 16px;
  background: rgba(0, 0, 0, 0.82); animation: aparecer 0.2s ease-out;
}
.janela-conteudo { position: relative; width: min(1000px, 100%); }
.tela { position: relative; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 12px; background: #000; }
iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.fechar {
  position: absolute; top: -44px; right: 0; width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.2); background: rgba(20, 16, 10, 0.8); color: var(--cream); font-size: 22px; line-height: 1;
}
@keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .janela { animation: none; }
  .capa img { transition: none; }
}
</style>
