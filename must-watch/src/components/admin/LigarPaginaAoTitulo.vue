<script setup>
/*
 * Auditoria → "Não casou com o TMDB": escolher à mão o título certo de uma página da wiki. Busca
 * no TMDB (filmes e séries) com o nome da página já preenchido e, ao escolher, abre o título com o
 * Importar dublagem já nessa página (DetalhesView → ?reimportar=<página>): a prévia mostra o que
 * entra antes de gravar. Custo: só o TMDB.
 *   <LigarPaginaAoTitulo :pagina="item.pagina" />
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { buscar } from '@/services/tmdb/busca'

const props = defineProps({ pagina: { type: String, required: true } })
const router = useRouter()

const MAX_RESULTADOS = 6
// "Toy Story (filme)", "Friends (2ª dublagem)" → o nome sem o sufixo da wiki
const nomeDaPagina = (p) => String(p || '').replace(/\s*\([^)]*\)\s*$/, '').trim()

const aberto = ref(false)
const texto = ref(nomeDaPagina(props.pagina))
const resultados = ref([])
const buscando = ref(false)
const erro = ref('')

async function procurar() {
  const q = texto.value.trim()
  if (!q || buscando.value) return
  buscando.value = true
  erro.value = ''
  try {
    resultados.value = (await buscar(q)).midias.slice(0, MAX_RESULTADOS)
    if (!resultados.value.length) erro.value = 'Nada encontrado no TMDB: tente o título original.'
  } catch (e) {
    erro.value = `O TMDB não respondeu (${e?.message || e}).`
  } finally {
    buscando.value = false
  }
}

function abrir() {
  aberto.value = !aberto.value
  if (aberto.value && !resultados.value.length) procurar()
}

function escolher(m) {
  router.push({ name: 'detalhes', params: { tipo: m.tipo, id: m.id }, query: { aba: 'elenco', reimportar: props.pagina } })
}
</script>

<template>
  <div class="d-grid gap-sx">
    <button class="link justify-self-start" type="button" :aria-expanded="aberto" @click="abrir">
      {{ aberto ? 'Fechar a busca' : 'Escolher o título' }}
    </button>
    <div v-if="aberto" class="ligar d-grid gap-sx p-default radius-default">
      <form class="d-flex gap-sx" @submit.prevent="procurar">
        <input v-model="texto" class="campo" type="search" placeholder="Título no TMDB" aria-label="Título no TMDB" />
        <button class="btn-secundario pequeno" type="submit" :disabled="buscando || !texto.trim()">{{ buscando ? 'Buscando…' : 'Buscar' }}</button>
      </form>
      <p v-if="erro" class="dica">{{ erro }}</p>
      <ul v-if="resultados.length" class="lista-limpa d-grid gap-sx">
        <li v-for="m in resultados" :key="`${m.tipo}:${m.id}`">
          <button class="opcao d-flex align-center gap-sx p-sx radius-default" type="button" @click="escolher(m)">
            <strong>{{ m.titulo }}</strong>
            <small class="txt-color-muted">{{ m.tipo === 'serie' ? 'Série' : 'Filme' }}<template v-if="m.ano"> · {{ m.ano }}</template></small>
          </button>
        </li>
      </ul>
      <small class="txt-color-muted">Ao escolher, o título abre com o Importar dublagem já nesta página: confira a prévia e importe.</small>
    </div>
  </div>
</template>

<style scoped>
.ligar { background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08); }
.campo { flex: 1; min-width: 0; }
.opcao { width: 100%; border: 1px solid transparent; background: none; color: var(--cream); text-align: left; cursor: pointer; font: inherit; }
.opcao:hover, .opcao:focus-visible { border-color: rgba(var(--selecao-rgb), 0.5); background: rgba(var(--selecao-rgb), 0.08); outline: none; }
</style>
