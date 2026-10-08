<script setup>
/*
 * Início: "Esta semana nas suas séries" — das séries que a pessoa acompanha (episódio visto ou em
 * Assistidos, as 20 mais recentes): o episódio que saiu nos últimos 7 dias e ainda não foi visto
 * ("Novo") e o que estreia nos próximos 7 ("Hoje", "Sexta"…). Tocar abre a página do episódio.
 * Custo: só TMDB (resumo de cada série, em cache; o Continuar Assistindo já usa os mesmos).
 * Regras em src/utils/inicio.js (testes em tests/inicio.test.mjs).
 * Sem esqueleto: quando não há nada na semana a faixa nem aparece (não "pisca" e some).
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from './FaixaTitulos.vue'
import { resumoSerie, temChave } from '@/services/tmdb'
import { useHistoricoStore } from '@/stores/historico'
import { episodiosDaSemana, seriesAcompanhadas } from '@/utils/inicio'
import { rotuloEstreia } from '@/utils/midia'

const router = useRouter()
const historico = useHistoricoStore()
const resumos = ref([])
let token = 0

const series = computed(() => seriesAcompanhadas(historico.episodiosVistos, historico.itens, 20))

async function carregar() {
  const meu = ++token
  if (!temChave() || !series.value.length) { resumos.value = []; return }
  const lista = await Promise.all(series.value.map((id) => resumoSerie(id).catch(() => null)))
  if (meu === token) resumos.value = lista.filter(Boolean)
}
// muda quando entra/sai série acompanhada (ex.: depois de sincronizar)
watch(() => series.value.join(','), carregar, { immediate: true })

const itens = computed(() => episodiosDaSemana(resumos.value, historico.episodiosVistos).map((e) => ({
  ...e,
  chave: `${e.chave}:s${e.temporada}e${e.episodio}`,
  info: `T${e.temporada} · E${e.episodio}${e.nome ? ` · ${e.nome}` : ''}`,
  selo: e.novo ? 'Novo' : rotuloEstreia(e.data),
  seloClasse: e.novo ? 'novo' : '',
})))

const abrir = (e) => router.push({ name: 'episodio', params: { serieId: e.id, temporada: e.temporada, episodio: e.episodio } })
</script>

<template>
  <FaixaTitulos
    id="semana-series"
    titulo="Esta semana nas suas séries"
    icone="◷"
    formato="cena"
    :itens="itens"
    :minimo="1"
    @abrir="abrir"
  />
</template>
