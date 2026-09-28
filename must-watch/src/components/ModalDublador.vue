<script setup>
import { ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import ModalBase from '@/components/ModalBase.vue'
import { buscarAtores, imagem } from '@/services/tmdb'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  ator: { type: Object, default: null },       // { id, nome, personagem, foto }
  titulo: { type: String, default: '' },       // nome da obra
  atual: { type: Object, default: null },      // dublador já salvo
})
const emit = defineEmits(['salvar', 'remover', 'fechar'])

const texto = ref('')
const resultados = ref([])
const buscando = ref(false)
const salvando = ref(false)

watch(() => props.aberto, (v) => {
  if (!v) return
  texto.value = ''
  resultados.value = []
  salvando.value = false
})

watchDebounced(texto, async (valor) => {
  const busca = valor.trim()
  if (busca.length < 3) { resultados.value = []; return }
  buscando.value = true
  const lista = await buscarAtores(busca)
  if (texto.value.trim() === busca) resultados.value = lista
  buscando.value = false
}, { debounce: 350 })

function escolher(pessoa) {
  if (salvando.value) return
  salvando.value = true
  emit('salvar', { id: pessoa.id || null, nome: pessoa.nome, foto: pessoa.foto || null })
}

function salvarManual() {
  const nome = texto.value.trim()
  if (!nome) return
  escolher({ id: null, nome, foto: null })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Dublador" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Dublador</h2>
    <p class="descricao">
      Voz brasileira de <b>{{ ator?.nome }}</b>
      <template v-if="ator?.personagem"> como {{ ator.personagem }}</template>
      <template v-if="titulo"> em <i>{{ titulo }}</i></template>
    </p>

    <div v-if="atual" class="atual">
      <img v-if="atual.foto" :src="imagem(atual.foto, 'm')" alt="" />
      <div v-else class="sem-foto">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      </div>
      <span>{{ atual.nome }}</span>
      <button class="remover" type="button" :disabled="salvando" @click="salvando = true; emit('remover')">Remover</button>
    </div>

    <div class="linha">
      <input
        v-model="texto"
        class="campo"
        type="search"
        placeholder="Buscar dublador no TMDB…"
        maxlength="120"
        @keydown.enter.prevent="salvarManual"
      />
    </div>

    <p v-if="buscando" class="aviso">Buscando…</p>

    <div v-if="resultados.length" class="resultados">
      <button v-for="p in resultados" :key="p.id" class="resultado" type="button" @click="escolher(p)">
        <img v-if="p.foto" :src="imagem(p.foto, 'm')" alt="" loading="lazy" />
        <div v-else class="sem-foto">🎭</div>
        <span>{{ p.nome }}</span>
      </button>
    </div>

    <button
      v-if="texto.trim().length >= 2"
      class="manual"
      type="button"
      :disabled="salvando"
      @click="salvarManual"
    >
      Não está no TMDB? Usar “{{ texto.trim() }}”
    </button>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 16px; }
.descricao b { color: var(--cream); }
.atual, .resultado {
  display: flex; align-items: center; gap: 12px; width: 100%;
  padding: 10px; border-radius: 14px; font: inherit; color: inherit; text-align: left;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.atual { border-color: rgba(232, 184, 75, 0.46); margin-bottom: 12px; }
.atual span, .resultado span { flex: 1; min-width: 0; font-family: var(--ui); font-size: 13px; font-weight: 700; }
.resultado { cursor: pointer; }
.resultado:hover { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); }
img, .sem-foto {
  width: 40px; height: 40px; border-radius: 50%; object-fit: cover; flex: 0 0 auto;
  background: var(--ink-2); display: grid; place-items: center;
}
.remover {
  border: 1px solid rgba(217, 138, 120, 0.5); background: none; color: #d98a78;
  border-radius: 999px; padding: 6px 12px; font-family: var(--ui); font-size: 11px; cursor: pointer;
}
.linha { display: flex; }
.campo {
  flex: 1; min-width: 0; background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px;
  padding: 14px 16px; color: var(--cream); font-family: var(--ui); outline: none;
}
.campo:focus { border-color: var(--gold); }
.aviso { font-size: 12px; color: var(--muted); margin: 10px 8px 0; }
.resultados { display: grid; gap: 8px; margin-top: 12px; }
.manual {
  display: block; width: 100%; margin-top: 12px; padding: 12px; border-radius: 999px;
  border: 1px dashed rgba(232, 184, 75, 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; cursor: pointer;
}
</style>
