<script setup>
/*
 * Admin → Especiais: um campo que busca enquanto digita (depois de uma pausa) e mostra os
 * resultados para escolher. Quem usa passa a busca: (texto) → [{ id, nome, sub?, imagem?, valor }]
 * e recebe `escolher` com o `valor` do resultado. Serve aos títulos e às franquias (TMDB), às
 * vozes (a lista de dubladores do aparelho) e às palavras-chave (TMDB).
 *
 * Para escolher vários seguidos (o padrão): depois de escolher, a busca e os resultados ficam, o
 * escolhido aparece com ✓ e o cursor volta ao campo. Com `alternar`, tocar num escolhido emite
 * `tirar` (desfaz sem sair da busca). `fecharAoEscolher`: para escolhas de um só (a cena, o título
 * das vozes). Esc ou o ✕ limpam a busca.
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
  alternar: { type: Boolean, default: false }, // tocar no escolhido tira
  fecharAoEscolher: { type: Boolean, default: false },
  maximo: { type: Number, default: 8 },
  textoJaTem: { type: String, default: 'adicionado' },
})
const emit = defineEmits(['escolher', 'tirar'])

const campo = ref(null)
const texto = ref('')
const resultados = ref([])
const buscando = ref(false)
let rodada = 0

const procurar = useDebounceFn(async (t) => {
  const minha = ++rodada
  try {
    const achados = await props.buscar(t)
    if (minha === rodada) resultados.value = (achados || []).slice(0, props.maximo)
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

function limpar() {
  texto.value = ''
  campo.value?.focus()
}
function tocar(r) {
  if (props.jaTem(r.valor)) {
    if (props.alternar) emit('tirar', r.valor)
    return
  }
  emit('escolher', r.valor)
  if (props.fecharAoEscolher) texto.value = ''
  campo.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="campo-busca d-grid gap-sx">
    <span class="linha-campo position-relative d-flex align-center">
      <input
        ref="campo"
        v-model="texto"
        class="campo compacto"
        type="search"
        :placeholder="placeholder"
        :aria-label="rotulo"
        @keydown.esc.prevent="limpar"
      />
      <button v-if="texto" class="limpar botao-icone" type="button" aria-label="Limpar a busca" title="Limpar (Esc)" @click="limpar">✕</button>
    </span>
    <p v-if="buscando && !resultados.length" class="vazio m-0">Buscando…</p>
    <p v-else-if="!buscando && texto.trim().length >= 2 && !resultados.length" class="vazio m-0">Nada encontrado.</p>
    <ul v-if="resultados.length" class="lista-limpa d-grid m-0 radius-sx">
      <li v-for="r in resultados" :key="r.id">
        <button
          class="resultado d-flex align-center gap-sx p-sx"
          :class="{ escolhido: jaTem(r.valor) }"
          type="button"
          :disabled="jaTem(r.valor) && !alternar"
          :aria-pressed="jaTem(r.valor)"
          :title="jaTem(r.valor) && alternar ? 'Tocar para tirar' : ''"
          @click="tocar(r)"
        >
          <span v-if="imagens" class="miniatura radius-sx" :class="imagens">
            <img v-if="r.imagem" :src="urlImagem(r.imagem, 'c')" alt="" loading="lazy" referrerpolicy="no-referrer" />
          </span>
          <span class="d-grid">
            <strong>{{ r.nome }}</strong>
            <small v-if="r.sub">{{ r.sub }}</small>
          </span>
          <small v-if="jaTem(r.valor)" class="marca m-l-auto">✓ {{ textoJaTem }}</small>
          <small v-else class="acao m-l-auto">+ adicionar</small>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.vazio { color: var(--muted); font-size: 0.75rem; }
.linha-campo .campo { flex: 1; padding-right: 48px; }
.linha-campo .campo::-webkit-search-cancel-button { display: none; } /* o ✕ é o nosso */
.limpar { position: absolute; right: 8px; width: 24px; height: 24px; font-size: 0.75rem; }
ul { overflow: hidden; border: 1px solid rgba(var(--cream-rgb), 0.08); }
.resultado { width: 100%; border: 0; background: none; color: var(--cream); font: inherit; font-size: 0.8125rem; text-align: left; cursor: pointer; }
.resultado:hover:not(:disabled), .resultado:focus-visible { background: rgba(var(--cream-rgb), 0.06); }
.resultado:disabled { cursor: default; }
.resultado.escolhido { background: rgba(var(--selecao-rgb), 0.08); }
li + li { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
small { color: var(--muted); font-size: 0.75rem; }
.marca { color: var(--gold); font-weight: 700; }
.acao { opacity: 0; }
.resultado:hover .acao, .resultado:focus-visible .acao { opacity: 1; }
.miniatura { flex: 0 0 auto; width: 32px; overflow: hidden; background: rgba(var(--cream-rgb), 0.06); }
.miniatura.poster { aspect-ratio: 2 / 3; }
.miniatura.foto { aspect-ratio: 1; border-radius: 50%; }
.miniatura img { width: 100%; height: 100%; object-fit: cover; }
</style>
