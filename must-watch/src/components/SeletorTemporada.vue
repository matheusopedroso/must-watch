<script setup>
/*
 * Seletor de temporada para séries com muitas temporadas (no lugar da linha de
 * botões): um botão com a temporada atual que abre uma lista com busca.
 * A busca aceita o número ("12") ou parte do nome ("especial", "2019").
 * Mostra o mesmo progresso dos botões: "em breve", ✓, 3/10 ou o total de episódios.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'

const props = defineProps({
  temporadas: { type: Array, default: () => [] }, // [{ numero, nome, episodios }]
  progresso: { type: Map, default: () => new Map() }, // numero -> { lancados, vistos, completa }
})
const selecionada = defineModel({ type: Number, default: null })

const aberto = ref(false)
const busca = ref('')
const raiz = ref(null)
const campo = ref(null)
const lista = ref(null)

onClickOutside(raiz, () => { aberto.value = false })

const atual = computed(() => props.temporadas.find((t) => t.numero === selecionada.value) || null)

const filtradas = computed(() => {
  const termo = busca.value.trim().toLowerCase()
  if (!termo) return props.temporadas
  if (/^\d+$/.test(termo)) return props.temporadas.filter((t) => String(t.numero).startsWith(termo))
  return props.temporadas.filter((t) => String(t.nome || '').toLowerCase().includes(termo))
})

function resumo(t) {
  const p = props.progresso.get(t.numero)
  if (!p?.lancados) return 'em breve'
  if (p.completa) return '✓ vista'
  if (p.vistos) return `${p.vistos}/${p.lancados}`
  return `${t.episodios} ep.`
}

async function abrir() {
  aberto.value = !aberto.value
  if (!aberto.value) return
  busca.value = ''
  await nextTick()
  campo.value?.focus()
  // a temporada atual aparece na lista, mesmo lá no meio
  lista.value?.querySelector('.ativa')?.scrollIntoView({ block: 'center' })
}

function escolher(t) {
  selecionada.value = t.numero
  aberto.value = false
}

// Enter escolhe o primeiro resultado da busca
function confirmar() {
  if (filtradas.value[0]) escolher(filtradas.value[0])
}

watch(selecionada, () => { aberto.value = false })
</script>

<template>
  <div ref="raiz" class="seletor" @keydown.esc="aberto = false">
    <button class="atual" type="button" :aria-expanded="aberto" aria-haspopup="listbox" @click="abrir">
      <span class="atual-nome">{{ atual ? `Temporada ${atual.numero}` : 'Escolher temporada' }}</span>
      <small v-if="atual">{{ resumo(atual) }}</small>
      <span class="atual-total">de {{ temporadas.length }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>

    <div v-if="aberto" class="painel">
      <input
        ref="campo"
        v-model="busca"
        class="busca"
        type="search"
        inputmode="search"
        placeholder="Buscar temporada (número ou nome)"
        aria-label="Buscar temporada"
        @keydown.enter.prevent="confirmar"
      />
      <ul ref="lista" class="lista" role="listbox" aria-label="Temporadas">
        <li v-for="t in filtradas" :key="t.numero">
          <button
            class="opcao"
            :class="{ ativa: t.numero === selecionada, completa: progresso.get(t.numero)?.completa }"
            type="button"
            role="option"
            :aria-selected="t.numero === selecionada"
            @click="escolher(t)"
          >
            <span class="opcao-nome">
              Temporada {{ t.numero }}
              <small v-if="t.nome && t.nome !== `Temporada ${t.numero}`">{{ t.nome }}</small>
            </span>
            <span class="opcao-resumo">{{ resumo(t) }}</span>
          </button>
        </li>
        <li v-if="!filtradas.length" class="nada">Nenhuma temporada encontrada</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.seletor { position: relative; display: inline-block; max-width: 100%; }
.atual {
  display: inline-flex; align-items: center; gap: 10px; max-width: 100%; min-height: 44px; padding: 0 16px;
  border-radius: 999px; border: 1px solid rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.1);
  color: var(--cream); font-family: var(--ui); font-size: 13px; font-weight: 700; cursor: pointer;
}
.atual small { color: var(--gold); font-size: 11px; }
.atual-total { color: var(--muted); font-size: 11px; font-weight: 600; }
.atual svg { width: 16px; height: 16px; fill: none; stroke: var(--cream); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.painel {
  position: absolute; z-index: 30; top: calc(100% + 8px); left: 0; width: min(340px, calc(100vw - 32px));
  padding: 10px; border-radius: 16px; border: 1px solid rgba(244, 237, 224, 0.12);
  background: linear-gradient(180deg, rgba(33, 27, 19, 0.99), rgba(20, 16, 10, 0.99)); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
}
.busca {
  width: 100%; box-sizing: border-box; min-height: 40px; padding: 0 14px; margin-bottom: 8px; border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.14); background: rgba(244, 237, 224, 0.05); color: var(--cream);
  font-family: var(--ui); font-size: 13px; outline: none;
}
.busca:focus { border-color: rgba(232, 184, 75, 0.5); }
.busca::-webkit-search-cancel-button { display: none; }
.lista { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; display: grid; gap: 2px; }
.opcao {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 10px 12px;
  border: 0; border-radius: 10px; background: none; color: var(--cream); text-align: left; font-family: var(--ui); font-size: 13px; cursor: pointer;
}
.opcao:hover, .opcao:focus-visible { background: rgba(244, 237, 224, 0.06); outline: none; }
.opcao.ativa { background: rgba(232, 184, 75, 0.14); color: var(--gold); font-weight: 700; }
.opcao-nome { display: grid; gap: 2px; min-width: 0; }
.opcao-nome small { color: var(--muted); font-size: 11px; font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opcao-resumo { flex: 0 0 auto; color: var(--muted); font-size: 11px; }
.opcao.completa .opcao-resumo { color: var(--teal); }
.nada { padding: 14px 12px; color: var(--muted); font-size: 12.5px; }
</style>
