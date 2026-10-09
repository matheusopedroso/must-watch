<script setup>
/*
 * Início: "Suas estreias" — junta duas coisas numa faixa só:
 *   1. das séries que você vê (episódio visto ou em Assistidos, as 20 mais recentes): o episódio que
 *      saiu nos últimos 7 dias e você não viu ("Novo") e o dos próximos 7 dias
 *   2. os títulos que você ACOMPANHA (botão Acompanhar na página do título): filme, série inteira ou
 *      só uma temporada, mesmo que ainda não tenha saído, com a data de lançamento (do próximo
 *      episódio, ou do 1º episódio da temporada), a qualquer distância
 * Séries pausadas ficam de fora. Ordem: o que acabou de sair → o que vem (mais perto antes) → sem data.
 * Custo: só TMDB (resumo de cada série e a data de cada filme acompanhado, em cache); nada no Firestore.
 * Regras em src/utils/inicio.js (testes em tests/inicio.test.mjs).
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from './FaixaTitulos.vue'
import { estreiaDoFilme, resumoSerie, temChave } from '@/services/tmdb'
import { useHistoricoStore } from '@/stores/historico'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { episodiosDaSemana, estreiasAcompanhadas, juntarEstreias, seriesAcompanhadas } from '@/utils/inicio'
import { rotuloEstreia } from '@/utils/midia'

const router = useRouter()
const ui = useUiStore()
const historico = useHistoricoStore()
const acompanhamento = useAcompanhamentoStore()
const resumos = ref([])      // séries que você vê
const dadosSeguidos = ref({}) // chave -> datas dos acompanhados
let token = 0

const pausada = (chave) => acompanhamento.estaPausada(chave)
const series = computed(() => seriesAcompanhadas(historico.episodiosVistos, historico.itens, 20)
  .filter((id) => !pausada(`serie:${id}`)))
// série pausada some com tudo dela (inteira ou temporada)
const seguidos = computed(() => acompanhamento.listaAcompanhando()
  .filter((a) => !pausada(a.tipo === 'filme' ? a.chave : `serie:${a.id}`)))

async function carregar() {
  const meu = ++token
  if (!temChave()) return
  const [lista, dados] = await Promise.all([
    Promise.all(series.value.map((id) => resumoSerie(id).catch(() => null))),
    Promise.all(seguidos.value.map((a) => (a.tipo === 'filme' ? estreiaDoFilme(a.id) : resumoSerie(a.id)).catch(() => null))),
  ])
  if (meu !== token) return
  resumos.value = lista.filter(Boolean)
  dadosSeguidos.value = Object.fromEntries(seguidos.value.map((a, i) => [a.chave, dados[i]]).filter(([, d]) => d))
}
// muda quando entra/sai série vista, título acompanhado ou pausa
watch(() => `${series.value.join(',')}|${seguidos.value.map((a) => a.chave).join(',')}`, carregar, { immediate: true })

const itens = computed(() => juntarEstreias(
  episodiosDaSemana(resumos.value, historico.episodiosVistos),
  estreiasAcompanhadas(seguidos.value, dadosSeguidos.value, Date.now(), { jaVisto: historico.jaAssistiu }),
).map((e) => ({
  ...e,
  chave: e.episodio ? `${e.chave}:s${e.temporada}e${e.episodio}` : e.chave,
  chaveTitulo: e.chave,
  info: e.episodio
    ? `T${e.temporada} · E${e.episodio}${e.nome ? ` · ${e.nome}` : ''}`
    : e.temporadaEstreia ? `Estreia da temporada ${e.temporadaEstreia}` : e.filme ? 'Filme' : 'Estreia da série',
  selo: e.semData ? 'Sem data' : e.novo ? (e.episodio ? 'Novo' : 'Estreou') : rotuloEstreia(e.data),
  seloClasse: e.novo ? 'novo' : '',
})))

function abrir(e) {
  if (e.episodio) router.push({ name: 'episodio', params: { serieId: e.id, temporada: e.temporada, episodio: e.episodio } })
  else if (e.temporadaEstreia) router.push({ name: 'temporada', params: { serieId: e.id, temporada: e.temporadaEstreia } })
  else ui.abrirDetalhes({ chave: e.chaveTitulo, tipo: e.tipo, id: e.id, titulo: e.titulo })
}
</script>

<template>
  <FaixaTitulos
    id="suas-estreias"
    titulo="Suas estreias"
    icone="◷"
    formato="cena"
    :itens="itens"
    :minimo="1"
    rotulo="Episódios novos e estreias dos títulos que você acompanha"
    @abrir="abrir"
  />
</template>
