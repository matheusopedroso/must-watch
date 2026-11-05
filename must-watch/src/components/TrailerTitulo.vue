<script setup>
/*
 * Trailers do título, discretos: uma fileira de miniaturas pequenas (uma por versão:
 * Dublado · Legendado · Original). O player do YouTube só carrega ao tocar — quem não vai
 * assistir não baixa o YouTube. O player fica no App (PlayerTrailer.vue): abre grande e vira
 * mini no canto ao minimizar, rolar a página ou trocar de tela.
 * Sem trailer dublado no TMDB: quando a seção aparece na tela, procura um no YouTube
 * (services/firebase/trailerDublado.js, com cache no servidor e no aparelho) e põe na frente.
 * Admin: um cartão tracejado no fim ("Adicionar trailer dublado") quando falta o dublado, e
 * "Trocar" no dublado que veio do YouTube (titulo/ModalTrailerDublado.vue). Só ele vê os dois.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import { buscarTrailerDublado } from '@/repositorios/trailerDublado'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const ModalTrailerDublado = defineAsyncComponent(() => import('@/components/titulo/ModalTrailerDublado.vue'))

const props = defineProps({
  trailers: { type: Array, default: () => [] }, // [{ versao, rotulo, chave, nome }]
  titulo: { type: String, default: '' },
  obra: { type: Object, default: null }, // { chave, titulo, tituloOriginal, ano }: para buscar o dublado no YouTube
})

const ui = useUiStore()
const conta = useContaStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin) && Boolean(props.obra?.chave))

/*
 * Vídeo removido/privado no YouTube: a miniatura vem como a imagem cinza padrão
 * de 120×90 (a real tem 320×180). Ao carregar, essas saem da lista.
 */
const indisponiveis = ref(new Set())

/* o dublado do YouTube: só se o TMDB não tem, e só quando a seção chega na tela */
const raiz = ref(null)
const doYoutube = ref(null)
let procurado = ''
useIntersectionObserver(raiz, ([entrada]) => {
  const obra = props.obra
  // visitante (página aberta): a função pede acesso ao beta — nem chama (criaria uma conta anônima à toa)
  if (!entrada?.isIntersecting || !obra?.chave || procurado === obra.chave || !conta.acesso) return
  if (props.trailers.some((t) => t.versao === 'dublado')) return
  procurado = obra.chave
  buscarTrailerDublado(obra).then((r) => { if (procurado === obra.chave) usarDoYoutube(r) })
}, { rootMargin: '200px' })
watch(() => props.obra?.chave, () => { doYoutube.value = null; procurado = '' })
const usarDoYoutube = (r) => {
  doYoutube.value = r?.videoId ? { versao: 'dublado', rotulo: 'Dublado', chave: r.videoId, nome: r.titulo || 'Trailer dublado', youtube: true, manual: r.manual } : null
}

/* admin: colar, trocar ou tirar o trailer dublado */
const editando = ref(false)
const temDublado = computed(() => Boolean(doYoutube.value) || props.trailers.some((t) => t.versao === 'dublado'))
const podeAdicionar = computed(() => ehAdmin.value && !temDublado.value)

const todos = computed(() => (doYoutube.value ? [doYoutube.value, ...props.trailers] : props.trailers))
const visiveis = computed(() => todos.value.filter((t) => !indisponiveis.value.has(t.chave)))
function conferirMiniatura(evento, t) {
  const img = evento.target
  if (img.naturalWidth && img.naturalWidth <= 120) indisponiveis.value = new Set([...indisponiveis.value, t.chave])
}
const marcarIndisponivel = (t) => { indisponiveis.value = new Set([...indisponiveis.value, t.chave]) }

const miniatura = (t) => `https://i.ytimg.com/vi/${t.chave}/mqdefault.jpg`
const abrir = (t) => ui.abrirTrailer(t, props.titulo)

watch(() => props.trailers, () => { indisponiveis.value = new Set() })
</script>

<template>
  <!-- a raiz existe mesmo sem trailer: é ela que avisa quando a seção chegou na tela -->
  <div ref="raiz">
  <section v-if="visiveis.length || podeAdicionar" class="trailers">
    <h2 class="titulo-secao">Trailers e extras</h2>
    <TrilhoComSetas largura="240px" largura-movel="200px" espaco="16px" rotulo="Trailers">
      <div v-for="t in visiveis" :key="t.versao + t.chave" class="d-grid gap-sx">
      <button
        class="video"
        type="button"
        @click="abrir(t)"
      >
        <span class="so-leitor">Assistir: </span>
        <span class="capa">
          <img :src="miniatura(t)" alt="" loading="lazy" @load="conferirMiniatura($event, t)" @error="marcarIndisponivel(t)" />
          <span class="play" aria-hidden="true"><svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg></span>
        </span>
        <span class="nome">{{ t.nome }}</span>
        <span class="rotulo">Trailer · {{ t.rotulo }}<template v-if="t.youtube && !t.manual"> · achado no YouTube</template></span>
      </button>
      <button v-if="ehAdmin && t.youtube" class="trocar" type="button" @click="editando = true">Trocar ou remover</button>
      </div>
      <!-- admin: o lugar do trailer dublado que falta -->
      <button v-if="podeAdicionar" class="adicionar d-grid radius-sx" type="button" @click="editando = true">
        <span class="mais" aria-hidden="true">+</span>
        <span>Adicionar trailer dublado</span>
      </button>
    </TrilhoComSetas>
    <ModalTrailerDublado
      v-if="ehAdmin"
      :aberto="editando"
      :obra="obra"
      :atual="doYoutube"
      @fechar="editando = false"
      @salvo="usarDoYoutube"
    />

  </section>
  </div>
</template>

<style scoped>
.trailers { margin-top: 32px; }
/* admin: o cartão tracejado do trailer dublado que falta (o mesmo tamanho da miniatura) */
.adicionar {
  align-self: start; aspect-ratio: 16 / 9; place-content: center; justify-items: center; gap: 8px; padding: 0; cursor: pointer;
  border: 1px dashed rgba(var(--cream-rgb), 0.28); background: rgba(var(--cream-rgb), 0.02);
  color: var(--cream); font-family: var(--ui); font-size: 0.8125rem; font-weight: 700;
}
.adicionar:hover, .adicionar:focus-visible { border-color: rgba(var(--gold-rgb), 0.7); color: var(--gold); outline: none; }
.mais { font-size: 1.5rem; line-height: 1; color: var(--gold); }
.trocar {
  justify-self: start; padding: 0; border: 0; background: none; cursor: pointer;
  color: var(--gold); font-family: var(--ui); font-size: 0.75rem; text-decoration: underline; text-underline-offset: 3px;
}
.titulo-secao { margin-bottom: 16px; }
.video {
  padding: 0; border: 0; background: none; cursor: pointer;
  color: inherit; text-align: left; display: grid; gap: 4px;
}
.capa {
  position: relative; display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: var(--raio-sx);
  border: 1px solid rgba(var(--cream-rgb), 0.12); background: #000;
}
.capa img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.9; transition: opacity 0.2s, transform 0.3s; }
.video:hover .capa, .video:focus-visible .capa { border-color: rgba(var(--gold-rgb), 0.6); }
.video:hover .capa img { opacity: 1; transform: scale(1.03); }
.video:focus-visible { outline: none; }
.play {
  position: absolute; top: 50%; left: 50%; width: 40px; height: 40px; transform: translate(-50%, -50%);
  display: grid; place-items: center; border-radius: 50%; background: rgba(0, 0, 0, 0.55);
  opacity: 0; transition: opacity 0.2s;
}
.video:hover .play, .video:focus-visible .play { opacity: 1; }
.play svg { width: 18px; height: 18px; margin-left: 4px; fill: #fff; }
.nome { margin-top: 4px; font-family: var(--ui); font-size: 0.8125rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rotulo { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 600; }

@media (prefers-reduced-motion: reduce) {
  .capa img { transition: none; }
}
</style>
