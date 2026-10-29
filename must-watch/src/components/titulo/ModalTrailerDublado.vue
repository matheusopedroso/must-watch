<script setup>
/*
 * Admin: o trailer dublado de um título, colado do YouTube (o cartão tracejado em "Trailers e
 * extras", components/TrailerTitulo.vue). Aceita qualquer link do YouTube ou o código do vídeo;
 * a miniatura aparece na hora para conferir. Salvo, passa na frente do automático e não vence.
 * "Remover" tira o trailer do título (e a busca automática não põe outro).
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { definirTrailerDublado } from '@/repositorios/trailerDublado'
import { useUiStore } from '@/stores/ui'
import { idDoVideoYoutube, miniaturaYoutube } from '@/utils/youtube'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  obra: { type: Object, default: null }, // { chave, titulo }
  atual: { type: Object, default: null }, // o trailer dublado que já aparece (do YouTube), se houver
})
const emit = defineEmits(['fechar', 'salvo'])
const ui = useUiStore()

const link = ref('')
const salvando = ref(false)
watch(() => props.aberto, (aberto) => { if (aberto) link.value = '' }, { immediate: true })

const videoId = computed(() => idDoVideoYoutube(link.value))

async function salvar(url) {
  if (salvando.value || !props.obra?.chave) return
  salvando.value = true
  try {
    const r = await definirTrailerDublado(props.obra.chave, url)
    ui.avisar(url ? 'Trailer dublado salvo ✓' : 'Trailer removido deste título')
    emit('salvo', r)
    emit('fechar')
  } catch (erro) {
    ui.avisar(erro?.message || 'Não foi possível salvar.', { icone: 'aviso' })
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Trailer dublado" @fechar="emit('fechar')">
    <div class="trailer-dublado d-grid gap-default">
      <div>
        <h2 class="m-b-sx">{{ atual ? 'Trocar o trailer dublado' : 'Adicionar trailer dublado' }}</h2>
        <p class="texto-ajuda">Cole o link do YouTube do trailer dublado de {{ obra?.titulo }}. Ele passa na frente de qualquer outro.</p>
      </div>
      <label class="d-grid gap-sx">
        <span class="rotulo">Link do YouTube</span>
        <input v-model="link" class="campo p-sx radius-sx" type="url" inputmode="url" placeholder="https://www.youtube.com/watch?v=…" />
        <small v-if="link && !videoId" class="erro">Não reconheci um vídeo do YouTube neste link.</small>
      </label>
      <img v-if="videoId" class="previa radius-sx" :src="miniaturaYoutube(videoId)" alt="Miniatura do vídeo" />
      <div class="d-flex flex-wrap gap-sx">
        <button class="btn primary radius-md medium" type="button" :disabled="!videoId || salvando" @click="salvar(link)">
          {{ salvando ? 'Salvando…' : 'Salvar' }}
        </button>
        <a v-if="videoId" class="btn contorno radius-md smaller" :href="`https://www.youtube.com/watch?v=${videoId}`" target="_blank" rel="noopener">Ver no YouTube</a>
        <button v-if="atual" class="btn contorno radius-md smaller" type="button" :disabled="salvando" @click="salvar(null)">Remover o atual</button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.trailer-dublado h2 { font-family: var(--display); font-size: 1.3rem; }
.texto-ajuda { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.5; }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
.campo { width: 100%; border: 1px solid rgba(var(--cream-rgb), 0.15); background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font: inherit; }
.previa { width: 100%; max-width: 320px; aspect-ratio: 16 / 9; object-fit: cover; border: 1px solid rgba(var(--cream-rgb), 0.12); }
.erro { color: var(--erro-vivo); font-size: 12px; }
</style>
