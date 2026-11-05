<script setup>
/*
 * "Prêmios" da aba Detalhes: a lista das vitórias e indicações da obra, pelo Wikidata
 * (services/premiosDaObra.js). A consulta só sai quando o modal abre — e uma vez por sessão.
 * O resumo do OMDb ("5 vitórias no total") fica no topo: ele conta tudo, a lista mostra o que
 * o Wikidata tem cadastrado (às vezes menos).
 */
import { ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { buscarPremiosDaObra } from '@/services/premiosDaObra'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, required: true },
})
const emit = defineEmits(['fechar'])

const carregando = ref(false)
const erro = ref(false)
const premios = ref(null) // { vitorias, indicacoes, wikidata } | null (fora do Wikidata)

async function carregar() {
  carregando.value = true
  erro.value = false
  try {
    premios.value = await buscarPremiosDaObra(props.midia)
  } catch {
    erro.value = true
  } finally {
    carregando.value = false
  }
}
watch(() => [props.aberto, props.midia?.chave], ([aberto], antes) => {
  if (antes && antes[1] !== props.midia?.chave) premios.value = null
  if (aberto && !premios.value && !carregando.value) carregar()
}, { immediate: true })

const linkImdb = () => (props.midia?.imdb ? `https://www.imdb.com/title/${props.midia.imdb}/awards/` : '')
</script>

<template>
  <ModalBase :aberto="aberto" :camada="280" largura="560px" rotulo="Prêmios" @fechar="emit('fechar')">
    <h2 class="modal-titulo">Prêmios</h2>
    <p class="modal-desc">{{ midia.titulo }}<template v-if="midia.premios"> · {{ midia.premios }}</template></p>

    <div v-if="carregando" class="d-grid gap-sx" aria-busy="true">
      <div v-for="n in 4" :key="n" class="esqueleto linha-esqueleto radius-sx"></div>
    </div>

    <p v-else-if="erro" class="vazio txt-color-muted">
      Não deu para buscar a lista agora.
      <button class="link-texto" type="button" @click="carregar">Tentar de novo</button>
    </p>

    <template v-else-if="premios && (premios.vitorias.length || premios.indicacoes.length)">
      <section v-for="grupo in [['Vitórias', premios.vitorias], ['Indicações', premios.indicacoes]]" v-show="grupo[1].length" :key="grupo[0]" class="grupo">
        <h3 class="section-kicker m-0">{{ grupo[0] }} · {{ grupo[1].length }}</h3>
        <ul class="lista d-grid">
          <li v-for="p in grupo[1]" :key="p.chave" class="item d-flex justify-between gap-default">
            <span><span v-if="grupo[0] === 'Vitórias'" aria-hidden="true">🏆 </span>{{ p.nome }}</span>
            <span v-if="p.quando" class="txt-color-muted quando">{{ p.quando }}</span>
          </li>
        </ul>
      </section>
      <p class="nota txt-color-muted">Lista do Wikidata: pode faltar algum prêmio que o resumo conta.</p>
    </template>

    <p v-else class="vazio txt-color-muted">O Wikidata ainda não tem a lista dos prêmios deste título.</p>

    <p v-if="!carregando && linkImdb()" class="nota">
      <a class="link-texto" :href="linkImdb()" target="_blank" rel="noopener">Ver todos no IMDb</a>
    </p>
  </ModalBase>
</template>

<style scoped>
.modal-titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; text-align: center; }
.modal-desc { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; text-align: center; }
.grupo + .grupo { margin-top: 24px; }
.lista { margin: 8px 0 0; padding: 0; list-style: none; }
.item { padding: 8px 0; border-bottom: 1px solid rgba(var(--cream-rgb), 0.07); color: var(--cream); font-size: 0.8125rem; line-height: 1.4; }
.quando { flex: 0 0 auto; font-size: 0.75rem; text-align: right; }
.linha-esqueleto { height: 32px; }
.vazio { margin: 16px 0; font-size: 0.8125rem; text-align: center; }
.nota { margin: 16px 0 0; font-size: 0.75rem; text-align: center; }
.link-texto { padding: 0; border: 0; background: none; color: var(--cream); font: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link-texto:hover { color: var(--gold); }
</style>
