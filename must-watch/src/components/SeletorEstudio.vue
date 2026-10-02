<script setup>
import { computed, onMounted, ref } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useEstudiosStore } from '@/stores/estudios'
import { slugEstudio } from '@/services/firebase'

const modelo = defineModel({ type: String, default: '' })
// semGravar: "adicionar" só usa o nome digitado, sem criar o estúdio (ex.: sugestão de usuário)
const props = defineProps({ semGravar: { type: Boolean, default: false } })
const estudios = useEstudiosStore()

const raiz = ref(null)
const aberto = ref(false)
const texto = ref(modelo.value || '')
const adicionando = ref(false)
const atualizando = ref(false)

onMounted(() => estudios.carregar())
onClickOutside(raiz, () => fechar())

const busca = computed(() => slugEstudio(texto.value))
const opcoes = computed(() => {
  const lista = estudios.ordenados
  if (!busca.value || texto.value === modelo.value) return lista.slice(0, 8)
  return lista.filter((e) => e.id.includes(busca.value)).slice(0, 8)
})
const podeAdicionar = computed(() =>
  texto.value.trim().length >= 2 && !estudios.existente(texto.value))

function escolher(estudio) {
  modelo.value = estudio.nome
  texto.value = estudio.nome
  aberto.value = false
}

async function adicionar() {
  if (!podeAdicionar.value || adicionando.value) return
  if (props.semGravar) {
    escolher({ nome: texto.value.trim() })
    return
  }
  adicionando.value = true
  const novo = await estudios.adicionar(texto.value)
  adicionando.value = false
  if (novo) escolher(novo)
}

// Busca a lista direto do Firestore, ignorando o cache local de 1 dia
async function atualizarLista() {
  if (atualizando.value) return
  atualizando.value = true
  await estudios.carregar(true)
  atualizando.value = false
}

function limpar() {
  modelo.value = ''
  texto.value = ''
}

function fechar() {
  aberto.value = false
  // o que foi digitado e não escolhido volta para o valor salvo
  texto.value = modelo.value || ''
}

function aoEnter() {
  const exato = estudios.existente(texto.value)
  if (exato) escolher(exato)
  else if (opcoes.value.length === 1 && !podeAdicionar.value) escolher(opcoes.value[0])
  else adicionar()
}
</script>

<template>
  <div ref="raiz" class="seletor">
    <div class="campo-wrap">
      <input
        v-model="texto"
        class="campo"
        type="text"
        maxlength="120"
        placeholder="Estúdio de dublagem"
        autocomplete="off"
        @focus="aberto = true"
        @input="aberto = true"
        @keydown.enter.prevent="aoEnter"
        @keydown.esc.stop="fechar"
      />
      <button v-if="modelo" class="limpar" type="button" aria-label="Limpar estúdio" title="Limpar" @click="limpar">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>

    <div v-if="aberto" class="menu" role="listbox">
      <button
        v-for="e in opcoes"
        :key="e.id"
        class="opcao"
        :class="{ ativa: e.nome === modelo }"
        type="button"
        role="option"
        :aria-selected="e.nome === modelo"
        @click="escolher(e)"
      >{{ e.nome }}</button>

      <button v-if="podeAdicionar" class="opcao adicionar" type="button" :disabled="adicionando" @click="adicionar">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        {{ adicionando ? 'Adicionando…' : `Adicionar “${texto.trim()}”` }}
      </button>

      <button class="opcao atualizar" type="button" :disabled="atualizando" @click="atualizarLista">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" /></svg>
        {{ atualizando ? 'Atualizando…' : 'Atualizar lista' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.seletor { position: relative; margin-top: 8px; }
.campo-wrap { position: relative; }
.campo {
  width: 100%; box-sizing: border-box; background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px;
  padding: 10px 40px 10px 14px; color: var(--cream); font-family: var(--ui); font-size: 12px; outline: none;
}
.campo:focus { border-color: var(--gold); }
.limpar {
  position: absolute; right: 6px; top: 50%; transform: translateY(-50%);
  display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 50%;
  background: none; cursor: pointer;
}
svg { width: 14px; height: 14px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
.limpar:hover svg { stroke: var(--cream); }
.menu {
  position: absolute; z-index: 5; left: 0; right: 0; top: calc(100% + 6px);
  display: grid; gap: 2px; padding: 6px; max-height: 240px; overflow-y: auto;
  border-radius: 14px; background: var(--ink-2); border: 1px solid rgba(244, 237, 224, 0.12);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
}
.opcao {
  display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 10px; border: 0; border-radius: 10px;
  background: none; color: var(--cream); font-family: var(--ui); font-size: 12px; text-align: left; cursor: pointer;
}
.opcao:hover { background: rgba(232, 184, 75, 0.1); }
.opcao.ativa { color: var(--gold); font-weight: 700; }
.adicionar { color: var(--gold); border-top: 1px solid rgba(244, 237, 224, 0.08); border-radius: 0 0 10px 10px; }
.adicionar svg { stroke: var(--gold); }
.atualizar { color: var(--muted); border-top: 1px solid rgba(244, 237, 224, 0.08); }
.atualizar:disabled { cursor: default; opacity: 0.7; }
</style>
