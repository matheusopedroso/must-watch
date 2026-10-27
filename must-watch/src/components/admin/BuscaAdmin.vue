<script setup>
/*
 * Busca rápida do admin (Ctrl+K ou ⌘K, e a lupa do menu): telas do admin, dubladores, títulos e
 * "procurar nos testadores", numa lista só. Setas andam, Enter abre, Esc fecha.
 * Dubladores vêm do índice que o app já guarda no aparelho (stores/buscaDubladores.js: nenhuma
 * leitura nova na maioria das vezes); títulos, do TMDB, depois de uma pausa na digitação.
 * Regras: utils/buscaAdmin.js. Quem abre: views/admin/AdminLayout.vue.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDebounceFn } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'
import { buscar as buscarTitulos } from '@/services/tmdb/busca'
import { imagem } from '@/services/tmdb/imagens'
import { useBuscaDubladoresStore } from '@/stores/buscaDubladores'
import { juntarResultados, telasQueCombinam } from '@/utils/buscaAdmin'

const aberto = defineModel('aberto', { type: Boolean, default: false })
const router = useRouter()
const buscaDubladores = useBuscaDubladoresStore()

const campo = ref(null)
const texto = ref('')
const dubladores = ref([])
const titulos = ref([])
const buscandoTitulos = ref(false)
const indice = ref(0)
let rodada = 0

const resultados = computed(() => juntarResultados({ texto: texto.value, telas: telasQueCombinam(texto.value), dubladores: dubladores.value, titulos: titulos.value }))

const buscarDevagar = useDebounceFn(async (termo, minha) => {
  if (termo.length < 2) { titulos.value = []; buscandoTitulos.value = false; return }
  try {
    const r = await buscarTitulos(termo)
    if (minha === rodada) titulos.value = r.midias
  } catch {
    if (minha === rodada) titulos.value = []
  } finally {
    if (minha === rodada) buscandoTitulos.value = false
  }
}, 300)

watch(texto, async (valor) => {
  const termo = valor.trim()
  const minha = ++rodada
  indice.value = 0
  buscandoTitulos.value = termo.length >= 2
  buscarDevagar(termo, minha)
  const achados = termo ? await buscaDubladores.buscar(termo, 6) : []
  if (minha === rodada) dubladores.value = achados
})

watch(aberto, async (sim) => {
  if (!sim) return
  texto.value = ''
  dubladores.value = []
  titulos.value = []
  await nextTick()
  campo.value?.focus()
})

function fechar() { aberto.value = false }
function ir(item) {
  if (!item) return
  fechar()
  router.push(item.para)
}
function teclado(evento) {
  const total = resultados.value.length
  if (evento.key === 'ArrowDown' && total) { indice.value = (indice.value + 1) % total; evento.preventDefault() }
  else if (evento.key === 'ArrowUp' && total) { indice.value = (indice.value - 1 + total) % total; evento.preventDefault() }
  else if (evento.key === 'Enter') { ir(resultados.value[indice.value]); evento.preventDefault() }
  else if (evento.key === 'Escape') { fechar(); evento.preventDefault() }
}
watch(indice, () => nextTick(() => document.querySelector('.busca-admin [aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })))
const novoGrupo = (i) => i === 0 || resultados.value[i - 1].grupo !== resultados.value[i].grupo
</script>

<template>
  <div v-if="aberto" class="busca-admin-fundo" @click.self="fechar">
    <div class="busca-admin d-grid radius-md" role="dialog" aria-modal="true" aria-label="Busca rápida do admin">
      <div class="campo-linha d-flex align-center gap-sx p-i-default">
        <IconeApp nome="lupa" class="icone" />
        <input
          ref="campo"
          v-model="texto"
          class="campo"
          type="search"
          autocomplete="off"
          spellcheck="false"
          placeholder="Tela, dublador, título ou testador…"
          aria-label="Buscar no admin"
          aria-controls="busca-admin-resultados"
          :aria-activedescendant="resultados[indice] ? `busca-admin-${resultados[indice].id}` : undefined"
          @keydown="teclado"
        />
        <kbd class="tecla">Esc</kbd>
      </div>
      <ul v-if="resultados.length" id="busca-admin-resultados" class="resultados" role="listbox">
        <template v-for="(r, i) in resultados" :key="r.id">
          <li v-if="novoGrupo(i)" class="grupo" role="presentation">{{ r.grupo }}</li>
          <li
            :id="`busca-admin-${r.id}`"
            class="resultado d-flex align-center gap-sx radius-sx"
            role="option"
            :aria-selected="i === indice"
            @mousemove="indice = i"
            @click="ir(r)"
          >
            <img v-if="r.poster" class="poster radius-sx" :src="imagem(r.poster, 'p')" alt="" />
            <span v-else class="caixa d-flex flex-center radius-sx"><IconeApp :nome="r.icone" class="icone" /></span>
            <span class="d-grid textos">
              <strong>{{ r.rotulo }}</strong>
              <small v-if="r.detalhe">{{ r.detalhe }}</small>
            </span>
          </li>
        </template>
        <li v-if="buscandoTitulos" class="grupo" role="presentation">Buscando títulos…</li>
      </ul>
      <p v-else class="dica">Digite para buscar. ↑↓ anda, Enter abre.</p>
    </div>
  </div>
</template>

<style scoped>
.busca-admin-fundo {
  position: fixed; inset: 0; z-index: 80; display: grid; justify-items: center; align-items: start;
  padding: max(64px, 10vh) 16px 16px; background: rgba(0, 0, 0, 0.6);
}
.busca-admin {
  width: min(600px, 100%); max-height: min(560px, 80vh); grid-template-rows: auto minmax(0, 1fr); overflow: hidden;
  background: var(--ink-2); border: 1px solid rgba(var(--gold-rgb), 0.3); box-shadow: 0 32px 80px rgba(0, 0, 0, 0.6);
}
.campo-linha { border-bottom: 1px solid rgba(var(--cream-rgb), 0.08); }
.campo {
  flex: 1; min-width: 0; min-height: 56px; border: 0; outline: none; background: none;
  color: var(--cream); font-family: var(--ui); font-size: 16px;
}
.campo::-webkit-search-cancel-button { display: none; }
.tecla { padding: 2px 8px; border-radius: 6px; border: 1px solid rgba(var(--cream-rgb), 0.16); color: var(--muted); font-family: var(--ui); font-size: 11px; }
.icone { width: 18px; height: 18px; flex: 0 0 auto; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.resultados { list-style: none; margin: 0; padding: 8px; overflow-y: auto; }
.grupo { padding: 8px 8px 4px; color: var(--muted); font-family: var(--ui); font-size: 10.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
.resultado { min-height: 48px; padding: 4px 8px; cursor: pointer; }
.resultado[aria-selected="true"] { background: rgba(var(--gold-rgb), 0.14); }
.resultado[aria-selected="true"] .icone { stroke: var(--gold); }
.poster { width: 32px; height: 48px; flex: 0 0 32px; object-fit: cover; background: var(--ink); }
.caixa { width: 32px; height: 32px; flex: 0 0 32px; background: rgba(var(--cream-rgb), 0.05); }
.textos { min-width: 0; gap: 2px; }
.textos strong { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.textos small { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dica { margin: 0; padding: 24px 16px; color: var(--muted); font-size: 13px; text-align: center; }
</style>
