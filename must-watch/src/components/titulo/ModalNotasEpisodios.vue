<script setup>
/*
 * Notas dos episódios (página do título → Temporadas → "Notas dos episódios"): uma coluna por
 * temporada, uma linha por episódio, cada nota com a cor da faixa dela e a média embaixo
 * (utils/notasEpisodios.js). Tocar numa nota abre o episódio.
 *
 * Fonte TMDB: UMA consulta para até 20 temporadas, em cache (services/tmdb/series.js →
 * notasDosEpisodios), feita só quando o modal abre. A aba IMDb é do plano pago (recurso
 * 'notasImdbEpisodios', utils/planos.js) e está preparada para ser ligada depois.
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import SeloPlano from '@/components/SeloPlano.vue'
import { imagem } from '@/services/tmdb/imagens'
import { notasDosEpisodios } from '@/services/tmdb/series'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { nomeDoPlano } from '@/utils/planos'
import { FAIXAS_NOTA, gradeDeNotas } from '@/utils/notasEpisodios'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  serie: { type: Object, required: true }, // { id, titulo, ano, poster }
  temporadas: { type: Array, default: () => [] }, // números das temporadas
})
const emit = defineEmits(['fechar'])

const router = useRouter()
const ui = useUiStore()
const plano = usePlano()

const dados = ref(null) // null = carregando
const erro = ref(false)
watch(() => [props.aberto, props.serie.id], async ([aberto, id]) => {
  if (!aberto || !id || (dados.value && dados.value.id === id)) return
  dados.value = null
  erro.value = false
  try {
    const temporadas = await notasDosEpisodios(id, props.temporadas)
    if (props.serie.id === id) dados.value = { id, ...gradeDeNotas(temporadas) }
  } catch {
    erro.value = true
  }
}, { immediate: true })

const grade = computed(() => dados.value || { temporadas: [], linhas: 0 })
const linhas = computed(() => Array.from({ length: grade.value.linhas }, (_, i) => i + 1))
const vazio = computed(() => dados.value && !grade.value.temporadas.some((t) => t.media !== null))

/* fonte: TMDB (livre) ou IMDb (plano pago, preparado) */
const fonte = ref('tmdb')
function escolherImdb() {
  if (!plano.pode('notasImdbEpisodios')) {
    const libera = plano.exige('notasImdbEpisodios')
    ui.avisar(libera ? `As notas do IMDb fazem parte do plano ${nomeDoPlano(libera)}` : 'As notas do IMDb ainda não estão disponíveis', { icone: 'aviso' })
    return
  }
  fonte.value = 'imdb'
}

function abrirEpisodio(temporada, episodio) {
  emit('fechar')
  router.push({ name: 'episodio', params: { serieId: props.serie.id, temporada, episodio } })
}
</script>

<template>
  <ModalBase :aberto="aberto" largura="960px" rotulo="Notas dos episódios" @fechar="emit('fechar')">
    <header class="topo d-flex align-center gap-default">
      <img v-if="serie.poster" class="poster radius-sx" :src="imagem(serie.poster, 'p')" alt="" />
      <div class="d-grid">
        <span class="kicker">Notas dos episódios</span>
        <h2 class="nome m-0">{{ serie.titulo }} <span v-if="serie.ano" class="ano">{{ serie.ano }}</span></h2>
      </div>
    </header>

    <div class="barra d-flex flex-wrap align-center gap-default">
      <div class="fontes d-flex gap-sx radius-pilula" role="group" aria-label="Fonte das notas">
        <button type="button" class="fonte radius-pilula" :class="{ ativa: fonte === 'tmdb' }" :aria-pressed="fonte === 'tmdb'" @click="fonte = 'tmdb'">TMDB</button>
        <button type="button" class="fonte radius-pilula d-flex align-center gap-sx" :class="{ ativa: fonte === 'imdb' }" :aria-pressed="fonte === 'imdb'" @click="escolherImdb">
          IMDb <SeloPlano v-if="!plano.pode('notasImdbEpisodios')" recurso="notasImdbEpisodios" :link="false" />
        </button>
      </div>
      <ul class="legenda d-flex flex-wrap gap-default m-0 p-0" aria-label="Legenda das cores">
        <li v-for="f in FAIXAS_NOTA" :key="f.id" class="d-flex align-center gap-sx">
          <i class="bolinha radius-full" :style="{ background: `var(--nota-${f.id})` }" aria-hidden="true" />{{ f.rotulo }}
        </li>
      </ul>
    </div>

    <p v-if="fonte === 'imdb'" class="aviso">As notas do IMDb por episódio chegam em breve.</p>
    <p v-else-if="erro" class="aviso">Não deu para carregar as notas agora. Tente de novo daqui a pouco.</p>
    <div v-else-if="!dados" class="esqueletos d-flex gap-sx" aria-busy="true" aria-label="Carregando as notas">
      <span v-for="n in 6" :key="n" class="esqueleto celula-esq" />
    </div>
    <p v-else-if="vazio" class="aviso">Os episódios ainda não têm votos suficientes para uma nota.</p>

    <!-- a grade: rola de lado quando há muitas temporadas -->
    <div v-else class="grade-rolagem">
      <table class="grade">
        <thead>
          <tr>
            <th scope="col" />
            <th v-for="t in grade.temporadas" :key="t.numero" scope="col">T{{ t.numero }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="n in linhas" :key="n">
            <th scope="row">E{{ n }}</th>
            <td v-for="t in grade.temporadas" :key="t.numero">
              <template v-if="t.episodios[n - 1]">
                <button
                  type="button"
                  class="celula"
                  :class="t.episodios[n - 1].faixa ? `faixa-${t.episodios[n - 1].faixa}` : 'sem-nota'"
                  :title="`T${t.numero}E${n}${t.episodios[n - 1].nome ? ` · ${t.episodios[n - 1].nome}` : ''}`"
                  @click="abrirEpisodio(t.numero, n)"
                >{{ t.episodios[n - 1].nota !== null ? t.episodios[n - 1].nota.toFixed(1) : '—' }}</button>
              </template>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Média</th>
            <td v-for="t in grade.temporadas" :key="t.numero">
              <span class="media" :style="t.faixaMedia ? { '--cor': `var(--nota-${t.faixaMedia})` } : undefined">
                {{ t.media !== null ? t.media.toFixed(1) : '—' }}
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </ModalBase>
</template>

<style scoped>
.topo { margin-bottom: 16px; padding-right: 48px; }
.poster { width: 40px; aspect-ratio: 2 / 3; object-fit: cover; }
.kicker { color: var(--muted); font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.nome { font-family: var(--display); font-size: 20px; line-height: 1.2; }
.ano { color: var(--muted); font-weight: 600; }

.barra { margin-bottom: 24px; }
.fontes { padding: 4px; border: 1px solid rgba(244, 237, 224, 0.12); }
.fonte {
  padding: 8px 16px; border: 0; background: none; color: var(--muted);
  font-family: var(--ui); font-size: 12px; font-weight: 800; cursor: pointer;
}
.fonte.ativa { background: var(--cream); color: var(--ink); }
.legenda { list-style: none; color: var(--cream); font-size: 12px; font-weight: 700; }
.bolinha { display: block; width: 8px; height: 8px; }
.aviso { margin: 0; padding: 32px 0; color: var(--muted); font-size: 13px; text-align: center; }
.esqueletos { padding: 8px 0 16px 40px; }
.celula-esq { width: 56px; height: 40px; border-radius: 8px; }

.grade-rolagem { overflow-x: auto; padding-bottom: 8px; }
.grade { border-collapse: separate; border-spacing: 8px; margin: -8px; }
.grade th {
  color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 800; text-align: center; white-space: nowrap;
}
.grade th[scope='row'] { padding-right: 8px; text-align: right; }
.celula {
  display: block; width: 56px; height: 40px; padding: 0; border: 0; border-radius: 8px;
  color: #fff; font-family: var(--ui); font-size: 14px; font-weight: 800; cursor: pointer;
  transition: transform 0.15s ease, filter 0.15s ease;
}
.celula:hover, .celula:focus-visible { transform: translateY(-2px); filter: brightness(1.12); outline: none; }
.faixa-absoluto { background: var(--nota-absoluto); }
.faixa-incrivel { background: var(--nota-incrivel); }
.faixa-otimo { background: var(--nota-otimo); color: #0b2417; }
.faixa-bom { background: var(--nota-bom); color: #2a2005; }
.faixa-mediano { background: var(--nota-mediano); color: #2a1405; }
.faixa-ruim { background: var(--nota-ruim); }
.sem-nota { background: rgba(244, 237, 224, 0.06); color: var(--muted); }
/* a média: o número com um traço da cor da faixa embaixo */
.media {
  display: block; width: 56px; padding-bottom: 8px; border-bottom: 3px solid var(--cor, rgba(244, 237, 224, 0.2));
  color: var(--cream); font-family: var(--display); font-size: 18px; font-weight: 800; text-align: center;
}
@media (max-width: 560px) {
  .celula, .media, .celula-esq { width: 48px; }
  .celula { height: 36px; font-size: 13px; }
}
</style>
