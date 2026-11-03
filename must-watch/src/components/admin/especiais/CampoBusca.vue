<script setup>
/*
 * Admin → Especiais: um campo que busca enquanto digita (depois de uma pausa) e mostra até 6
 * resultados para escolher. Quem usa passa a busca: (texto) → [{ id, nome, sub?, imagem?, valor }]
 * e recebe `escolher` com o `valor` do resultado. Serve aos títulos (TMDB), às vozes (a lista de
 * dubladores do aparelho) e às palavras-chave (TMDB).
 */
import { ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { imagem as urlImagem } from '@/services/tmdb/imagens'

const props = defineProps({
  buscar: { type: Function, required: true },
  rotulo: { type: String, required: true },
  placeholder: { type: String, default: '' },
  imagens: { type: String, default: '' }, // 'poster' | 'foto' | '' (sem imagem)
  jaTem: { type: Function, default: () => false }, // (valor) → já foi escolhido?
})
const emit = defineEmits(['escolher'])

const texto = ref('')
const resultados = ref([])
const buscando = ref(false)
let rodada = 0

const procurar = useDebounceFn(async (t) => {
  const minha = ++rodada
  try {
    const achados = await props.buscar(t)
    if (minha === rodada) resultados.value = (achados || []).slice(0, 6)
  } catch {
    if (minha === rodada) resultados.value = []
  }
  if (minha === rodada) buscando.value = false
}, 400)

watch(texto, (t) => {
  if (t.trim().length < 2) { rodada += 1; resultados.value = []; buscando.value = false; return }
  buscando.value = true
  procurar(t.trim())
})

function escolher(r) {
  emit('escolher', r.valor)
  texto.value = ''
}
</script>

<template>
  <div class="campo-busca d-grid gap-sx">
    <input v-model="texto" class="campo compacto" type="search" :placeholder="placeholder" :aria-label="rotulo" />
    <p v-if="buscando && !resultados.length" class="vazio m-0">Buscando…</p>
    <ul v-if="resultados.length" class="lista-limpa d-grid m-0 radius-sx">
      <li v-for="r in resultados" :key="r.id">
        <button class="resultado d-flex align-center gap-sx p-sx" type="button" :disabled="jaTem(r.valor)" @click="escolher(r)">
          <span v-if="imagens" class="miniatura radius-sx" :class="imagens">
            <img v-if="r.imagem" :src="urlImagem(r.imagem, 'c')" alt="" loading="lazy" referrerpolicy="no-referrer" />
          </span>
          <span class="d-grid">
            <strong>{{ r.nome }}</strong>
            <small v-if="r.sub">{{ r.sub }}</small>
          </span>
          <small v-if="jaTem(r.valor)" class="m-l-auto">já está</small>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.vazio { color: var(--muted); font-size: 12px; }
ul { overflow: hidden; border: 1px solid rgba(var(--cream-rgb), 0.08); }
.resultado { width: 100%; border: 0; background: none; color: var(--cream); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.resultado:hover:not(:disabled), .resultado:focus-visible { background: rgba(var(--cream-rgb), 0.06); }
.resultado:disabled { opacity: 0.5; cursor: default; }
li + li { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
small { color: var(--muted); font-size: 12px; }
.miniatura { flex: 0 0 auto; width: 32px; overflow: hidden; background: rgba(var(--cream-rgb), 0.06); }
.miniatura.poster { aspect-ratio: 2 / 3; }
.miniatura.foto { aspect-ratio: 1; border-radius: 50%; }
.miniatura img { width: 100%; height: 100%; object-fit: cover; }
</style>
