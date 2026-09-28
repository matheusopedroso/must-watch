<script setup>
import { computed, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { buscarAtores, imagem } from '@/services/tmdb'
import { limparTemporadas } from '@/utils/temporadas'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  ator: { type: Object, default: null },     // { id, nome, personagem, foto }
  titulo: { type: String, default: '' },     // nome da obra
  atuais: { type: Array, default: () => [] }, // dubladores já salvos
  temporadas: { type: Array, default: () => [] }, // números das temporadas (só séries)
})
const emit = defineEmits(['salvar', 'fechar'])

const lista = ref([])
const texto = ref('')
const resultados = ref([])
const buscando = ref(false)
const salvando = ref(false)
const editandoIndex = ref(-1)

const varios = computed(() => lista.value.length > 1)
const mostrarTemporadas = computed(() => varios.value && props.temporadas.length > 1)

watch(() => props.aberto, (v) => {
  if (!v) return
  lista.value = props.atuais.map((d) => ({ ...d, estudio: d.estudio || '', temporadas: limparTemporadas(d.temporadas) }))
  texto.value = ''
  resultados.value = []
  salvando.value = false
  editandoIndex.value = -1
})

watchDebounced(texto, async (valor) => {
  const busca = valor.trim()
  if (busca.length < 3) { resultados.value = []; return }
  buscando.value = true
  const achados = await buscarAtores(busca)
  if (texto.value.trim() === busca) resultados.value = achados
  buscando.value = false
}, { debounce: 350 })

const jaNaLista = (p, ignorarIndex = -1) => lista.value.some((d, i) => {
  if (i === ignorarIndex) return false
  return (p.id && d.id === p.id) || (!p.id && d.nome.toLowerCase() === p.nome.toLowerCase())
})

function iniciarEdicao(i) {
  if (!lista.value[i]) return
  editandoIndex.value = i
  texto.value = ''
  resultados.value = []
}

function cancelarEdicao() {
  editandoIndex.value = -1
  texto.value = ''
  resultados.value = []
}

function substituir(pessoa) {
  const i = editandoIndex.value
  if (i < 0 || !pessoa?.nome || jaNaLista(pessoa, i)) return
  const atual = lista.value[i]
  lista.value[i] = {
    ...atual,
    id: pessoa.id || null,
    nome: pessoa.nome,
    foto: pessoa.foto || null,
  }
  cancelarEdicao()
}

function adicionar(pessoa) {
  if (editandoIndex.value >= 0) {
    substituir(pessoa)
    return
  }
  if (!pessoa?.nome || jaNaLista(pessoa) || lista.value.length >= 10) return
  lista.value.push({ id: pessoa.id || null, nome: pessoa.nome, foto: pessoa.foto || null, estudio: '', temporadas: [] })
  texto.value = ''
  resultados.value = []
}

function adicionarManual() {
  const nome = texto.value.trim()
  if (nome.length < 2) return
  if (editandoIndex.value >= 0) substituir({ id: null, nome, foto: null })
  else adicionar({ id: null, nome, foto: null })
}

function alternarTemporada(d, numero) {
  d.temporadas = d.temporadas.includes(numero)
    ? d.temporadas.filter((n) => n !== numero)
    : limparTemporadas([...d.temporadas, numero])
}

function remover(i) {
  if (editandoIndex.value === i) cancelarEdicao()
  else if (editandoIndex.value > i) editandoIndex.value -= 1
  lista.value.splice(i, 1)
}

function salvar() {
  if (salvando.value) return
  salvando.value = true
  editandoIndex.value = -1
  emit('salvar', lista.value.map((d) => ({
    id: d.id || null,
    nome: d.nome,
    foto: d.foto || null,
    estudio: (d.estudio || '').trim() || null,
    temporadas: mostrarTemporadas.value ? limparTemporadas(d.temporadas) : [],
  })))
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Dubladores" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Dubladores</h2>
    <p class="descricao">
      Vozes brasileiras de <b>{{ ator?.nome }}</b>
      <template v-if="ator?.personagem"> como {{ ator.personagem }}</template>
      <template v-if="titulo"> em <i>{{ titulo }}</i></template>
    </p>

    <div v-if="lista.length" class="lista">
      <div v-for="(d, i) in lista" :key="d.id || d.nome" class="item" :class="{ editando: editandoIndex === i }">
        <div class="item-linha">
          <img v-if="d.foto" :src="imagem(d.foto, 'm')" alt="" />
          <div v-else class="sem-foto">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </div>
          <span class="nome">{{ d.nome }}</span>
          <button
            class="editar"
            type="button"
            :aria-label="`Editar ${d.nome}`"
            :title="`Editar ${d.nome}`"
            @click="iniciarEdicao(i)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
          </button>
          <button class="remover" type="button" aria-label="Remover" title="Remover" @click="remover(i)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <SeletorEstudio v-model="d.estudio" />
        <div v-if="mostrarTemporadas" class="temporadas">
          <span class="temporadas-rotulo">Temporadas</span>
          <button
            v-for="n in temporadas"
            :key="n"
            class="chip-temporada"
            :class="{ ativa: d.temporadas.includes(n) }"
            type="button"
            :aria-pressed="d.temporadas.includes(n)"
            @click="alternarTemporada(d, n)"
          >T{{ n }}</button>
        </div>
      </div>
    </div>
    <p v-else class="aviso">Nenhum dublador cadastrado.</p>

    <input
      v-model="texto"
      class="campo"
      type="search"
      :placeholder="editandoIndex >= 0 ? 'Buscar substituto no TMDB…' : (lista.length ? 'Adicionar outro dublador…' : 'Buscar dublador no TMDB…')"
      maxlength="120"
      @keydown.enter.prevent="adicionarManual"
    />

    <div v-if="editandoIndex >= 0" class="modo-edicao">
      <span>Substituindo <b>{{ lista[editandoIndex]?.nome }}</b></span>
      <button type="button" @click="cancelarEdicao">Cancelar</button>
    </div>

    <p v-if="buscando" class="aviso">Buscando…</p>

    <div v-if="resultados.length" class="resultados">
      <button
        v-for="p in resultados"
        :key="p.id"
        class="resultado"
        type="button"
        :disabled="jaNaLista(p, editandoIndex)"
        @click="adicionar(p)"
      >
        <img v-if="p.foto" :src="imagem(p.foto, 'm')" alt="" loading="lazy" />
        <div v-else class="sem-foto">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
        </div>
        <span class="nome">{{ p.nome }}</span>
        <small v-if="jaNaLista(p, editandoIndex)">na lista</small>
      </button>
    </div>


    <button v-if="texto.trim().length >= 2" class="manual" type="button" @click="adicionarManual">
      {{ editandoIndex >= 0 ? `Não está no TMDB? Substituir por “${texto.trim()}”` : `Não está no TMDB? Adicionar “${texto.trim()}”` }}
    </button>

    <button class="salvar" type="button" :disabled="salvando" @click="salvar">
      {{ salvando ? 'Salvando…' : 'Salvar' }}
    </button>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 16px; }
.descricao b { color: var(--cream); }
.lista, .resultados { display: grid; gap: 8px; margin-bottom: 12px; }
.resultados { margin-top: 12px; }
.item, .resultado {
  padding: 10px; border-radius: 14px; font: inherit; color: inherit; text-align: left;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.item { border-color: rgba(232, 184, 75, 0.36); }
.item.editando { border-color: var(--gold); box-shadow: 0 0 0 1px rgba(232, 184, 75, 0.18); }
.item-linha, .resultado { display: flex; align-items: center; gap: 12px; width: 100%; }
.resultado { cursor: pointer; }
.resultado:hover:not(:disabled) { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); }
.resultado:disabled { opacity: 0.5; cursor: default; }
.resultado small { color: var(--muted); font-size: 11px; }
.nome { flex: 1; min-width: 0; font-family: var(--ui); font-size: 13px; font-weight: 700; }
img, .sem-foto {
  width: 40px; height: 40px; border-radius: 50%; object-fit: cover; flex: 0 0 auto;
  background: var(--ink-2); display: grid; place-items: center;
}
svg { width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.editar, .remover {
  display: grid; place-items: center; width: 30px; height: 30px; flex: 0 0 auto;
  border-radius: 50%; background: none; cursor: pointer;
}
.editar { border: 1px solid rgba(232, 184, 75, 0.25); }
.editar:hover, .editar:focus-visible { border-color: var(--gold); outline: none; }
.editar:hover svg, .editar:focus-visible svg { stroke: var(--gold); }
.remover { border: 1px solid rgba(244, 237, 224, 0.12); }
.editar svg, .remover svg { width: 14px; height: 14px; }
.remover:hover { border-color: #d98a78; }
.remover:hover svg { stroke: #d98a78; }
.campo {
  width: 100%; box-sizing: border-box; background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px;
  padding: 14px 16px; color: var(--cream); font-family: var(--ui); outline: none;
}
.campo:focus { border-color: var(--gold); }
.temporadas { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
.temporadas-rotulo { color: var(--muted); font-family: var(--ui); font-size: 11px; margin-right: 4px; }
.chip-temporada {
  padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  background: none; color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; cursor: pointer;
}
.chip-temporada.ativa { border-color: var(--gold); background: rgba(232, 184, 75, 0.14); color: var(--gold); }
.campo-estudio { margin-top: 8px; padding: 10px 14px; font-size: 12px; }
.aviso { font-size: 12px; color: var(--muted); margin: 0 8px 12px; }
.modo-edicao { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 12px 0 0; padding: 8px 12px; border: 1px solid rgba(232, 184, 75, 0.28); border-radius: 8px; color: var(--muted); font-size: 11px; }
.modo-edicao b { color: var(--cream); }
.modo-edicao button { border: 0; background: none; color: var(--gold); font: inherit; font-weight: 700; cursor: pointer; }
.manual {
  display: block; width: 100%; margin-top: 12px; padding: 12px; border-radius: 999px;
  border: 1px dashed rgba(232, 184, 75, 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; cursor: pointer;
}
.salvar {
  display: block; width: 100%; margin-top: 16px; padding: 14px; border: 0; border-radius: 999px;
  background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer;
}
.salvar:disabled { opacity: 0.6; cursor: default; }
</style>
