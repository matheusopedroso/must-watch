<script setup>
/*
 * Escolher um título (o filme da vida, a série da vida): busca no TMDB enquanto se digita e
 * devolve o título escolhido já enxuto (utils/perfil.js → tituloEscolhido).
 *
 * É escolha, não texto livre, de propósito: o que fica guardado tem chave, pôster e ano, então
 * vira cartão com imagem e link para a página do título. "O poderoso chefao" digitado à mão
 * não leva a lugar nenhum.
 *
 * Busca só a partir de 3 letras e com 350 ms de pausa — a consulta ao TMDB é barata, mas uma
 * por tecla não serve para nada.
 */
import Carregando from '@/components/Carregando.vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { buscar } from '@/services/tmdb/busca'
import { imagem } from '@/services/tmdb/imagens'
import { temChave } from '@/services/tmdb/cliente'
import { tituloEscolhido } from '@/utils/perfil'

const props = defineProps({
  modelValue: { type: Object, default: null },
  tipo: { type: String, default: 'filme' }, // 'filme' | 'serie': filtra o resultado
  rotulo: { type: String, required: true },
  semRotulo: { type: Boolean, default: false }, // dentro da lista (EscolherTitulos.vue): o rótulo é dela
  textoVazio: { type: String, default: '' }, // o botão de escolher ("Adicionar um filme")
})
const emit = defineEmits(['update:modelValue'])

const MINIMO = 3
const PAUSA = 350
const MAXIMO = 6

const procurando = ref(false)
const texto = ref('')
const resultados = ref([])
const buscando = ref(false)
const erro = ref('')
const campo = ref(null)
let tempo = null
let pedido = 0

const escolhido = computed(() => props.modelValue)
const semChave = !temChave()

async function procurar() {
  const termo = texto.value.trim()
  resultados.value = []
  erro.value = ''
  if (termo.length < MINIMO) { buscando.value = false; return }

  const meu = ++pedido
  buscando.value = true
  try {
    const { midias } = await buscar(termo)
    if (meu !== pedido) return
    const soDoTipo = midias.filter((m) => m.tipo === props.tipo)
    resultados.value = soDoTipo.slice(0, MAXIMO)
    if (!resultados.value.length) erro.value = `Nenhum${props.tipo === 'serie' ? 'a série' : ' filme'} com esse nome.`
  } catch {
    if (meu === pedido) erro.value = 'A busca não respondeu. Tente de novo.'
  } finally {
    if (meu === pedido) buscando.value = false
  }
}

watch(texto, () => {
  clearTimeout(tempo)
  tempo = setTimeout(procurar, PAUSA)
})
onBeforeUnmount(() => clearTimeout(tempo))

async function abrir() {
  procurando.value = true
  await nextTick()
  campo.value?.focus()
}
function fechar() {
  procurando.value = false
  texto.value = ''
  resultados.value = []
  erro.value = ''
}
function escolher(m) {
  emit('update:modelValue', tituloEscolhido(m))
  fechar()
}
const tirar = () => emit('update:modelValue', null)
</script>

<template>
  <div class="escolher">
    <p v-if="!semRotulo" class="rotulo">{{ rotulo }}</p>

    <!-- já escolhido: o cartão com pôster, e a opção de trocar -->
    <div v-if="escolhido && !procurando" class="escolhido d-flex align-center gap-default p-sx radius-sx">
      <img loading="lazy" v-if="escolhido.poster" class="capa radius-sx" :src="imagem(escolhido.poster, 'm')" :alt="`Pôster de ${escolhido.titulo}`" />
      <span v-else class="capa capa-vazia radius-sx" aria-hidden="true" />
      <span class="dados">
        <strong>{{ escolhido.titulo }}</strong>
        <small v-if="escolhido.ano">{{ escolhido.ano }}</small>
      </span>
      <span class="botoes d-flex gap-sx m-l-auto">
        <button type="button" class="btn-secundario pequeno" @click="abrir">Trocar</button>
        <button type="button" class="btn-link" @click="tirar">Tirar</button>
      </span>
    </div>

    <button v-else-if="!procurando" type="button" class="vazio p-sx radius-sx" :disabled="semChave" @click="abrir">
      {{ semChave ? 'Busca indisponível (falta a chave do TMDB)' : textoVazio || `Escolher ${tipo === 'serie' ? 'uma série' : 'um filme'}` }}
    </button>

    <!-- procurando -->
    <div v-else class="busca d-grid gap-sx">
      <input
        ref="campo"
        v-model="texto"
        type="search"
        class="campo p-sx radius-sx"
        :placeholder="`Nome d${tipo === 'serie' ? 'a série' : 'o filme'}…`"
        :aria-label="rotulo"
        autocomplete="off"
        @keydown.esc.prevent="fechar"
      />

      <p v-if="texto.trim().length && texto.trim().length < MINIMO" class="dica">Escreva pelo menos {{ MINIMO }} letras.</p>
      <Carregando v-else-if="buscando" texto="Procurando…" />
      <p v-else-if="erro" class="dica">{{ erro }}</p>

      <ul v-if="resultados.length" class="resultados d-grid gap-sx lista-limpa">
        <li v-for="m in resultados" :key="m.chave">
          <button type="button" class="resultado d-flex align-center gap-sx p-sx radius-sx" @click="escolher(m)">
            <img v-if="m.poster" class="capa-pequena radius-sx" :src="imagem(m.poster, 'm')" alt="" loading="lazy" />
            <span v-else class="capa-pequena capa-vazia radius-sx" aria-hidden="true" />
            <span class="dados">
              <strong>{{ m.titulo }}</strong>
              <small v-if="m.ano">{{ m.ano }}</small>
            </span>
          </button>
        </li>
      </ul>

      <button type="button" class="btn-link" @click="fechar">Cancelar</button>
    </div>
  </div>
</template>

<style scoped>
.rotulo {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.escolhido,
.vazio,
.campo,
.resultado {
  width: 100%;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
}
.vazio,
.resultado { cursor: pointer; text-align: left; font-size: 0.875rem; }
.vazio { color: var(--muted); min-height: 48px; }
.vazio:hover:not(:disabled) { color: var(--cream); border-color: rgba(var(--cream-rgb), 0.28); }
.vazio:disabled { cursor: default; opacity: 0.6; }
.resultado:hover { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.08); }
.campo { font-size: 0.875rem; min-height: 48px; }
.campo:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
.capa { width: 40px; height: 60px; object-fit: cover; flex: 0 0 auto; }
.capa-pequena { width: 32px; height: 48px; object-fit: cover; flex: 0 0 auto; }
.capa-vazia { background: var(--ink-3); }
.dados { display: grid; min-width: 0; }
.dados strong { font-size: 0.875rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dados small { color: var(--muted); font-size: 0.75rem; }
.dica { margin: 0; color: var(--muted); font-size: 0.75rem; }
.botoes { flex: 0 0 auto; }
</style>
