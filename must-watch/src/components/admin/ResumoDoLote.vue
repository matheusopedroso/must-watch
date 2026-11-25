<script setup>
/*
 * O resumo da tela de Importação em lote (ImportacaoLoteView), na coluna ao lado — só no computador
 * (≥1440px; no celular a página já mostra tudo em sequência). Segue a rolagem.
 *   Acervo dublado      filmes e séries com voz no app (indices/obrasDubladas: o índice que o app já
 *                       guarda no aparelho / pela borda — nenhuma leitura a mais na maioria das vezes)
 *   Hoje                leituras e gravações deste navegador (admin/resumo/BlocoUsoDoDia.vue)
 *   Importação          a categoria, a situação, até onde foi (páginas da categoria na wiki: 1 consulta
 *                       à wiki por categoria, nada no banco) e os totais
 *   Completar versões e Nomes dos personagens: os totais que as duas ferramentas guardam no navegador
 * Estilo: assets/components/_resumo-lateral.scss (o mesmo do resumo de Completar dubladores).
 */
import '@/assets/components/_resumo-lateral.scss'
import { computed, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import Carregando from '@/components/Carregando.vue'
import BlocoUsoDoDia from '@/components/admin/resumo/BlocoUsoDoDia.vue'
import { numero } from '@/utils/numeros'

const props = defineProps({
  estado: { type: Object, required: true }, // o da importação (motorImportacaoLote)
  categoria: { type: Object, required: true }, // categoriaAtual
  rodando: { type: Boolean, default: false },
  esperando: { type: Number, default: 0 },
})
const n = (v) => numero(Number(v) || 0)
const pct = (v, total) => Math.min(100, Math.round((Number(v) / total) * 100))

/* acervo: o índice das obras com voz ("f603", "s1399") */
const acervo = ref(null)
import('@/repositorios/indices').then(({ carregarObrasDubladas }) => carregarObrasDubladas()).then((dubladas) => {
  let filmes = 0
  let series = 0
  for (const c of dubladas || []) {
    if (c.startsWith('f')) filmes++
    else if (c.startsWith('s')) series++
  }
  acervo.value = { filmes, series }
}).catch(() => { acervo.value = null })

/* a categoria na wiki: quantas páginas tem (1 consulta por categoria, guardada na sessão) */
const tamanhos = ref({})
watch(() => props.categoria, async (c) => {
  if (!c || c.novidades || tamanhos.value[c.nome] !== undefined) return
  try {
    const { contarPaginasDasCategorias } = await import('@/services/dublagemWiki/api')
    const r = await contarPaginasDasCategorias([c.nome])
    tamanhos.value = { ...tamanhos.value, [c.nome]: r?.[c.nome] ?? null }
  } catch {
    tamanhos.value = { ...tamanhos.value, [c.nome]: null }
  }
}, { immediate: true })
const totalDaCategoria = computed(() => tamanhos.value[props.categoria?.nome] || 0)
const vistas = computed(() => (Number(props.estado.totais?.processadas) || 0) + (Number(props.estado.totais?.puladas) || 0))

const situacao = computed(() => {
  if (props.rodando) return props.esperando ? { texto: 'Esperando a franquia', tom: 'atencao' } : { texto: 'Importando', tom: 'sucesso' }
  if (props.estado.terminou && !props.estado.fila?.length) return { texto: 'Concluída', tom: 'sucesso' }
  if ((props.estado.totais?.processadas || 0) > 0) return { texto: 'Pausada', tom: 'neutro' }
  return { texto: 'Não começou', tom: 'neutro' }
})

/* as outras ferramentas da página (os totais que elas guardam neste navegador) */
const versoes = useLocalStorage('mustwatch:completar-versoes', { totais: {} }, { mergeDefaults: true })
const nomes = useLocalStorage('mustwatch:nomes-personagens', { totais: {} }, { mergeDefaults: true })
</script>

<template>
  <aside class="resumo-lateral" aria-label="Resumo da importação">
    <section class="bloco-resumo">
      <h3 class="titulo-bloco">Acervo dublado</h3>
      <div v-if="acervo" class="pares">
        <div><strong>{{ n(acervo.filmes) }}</strong><span>filmes</span></div>
        <div><strong>{{ n(acervo.series) }}</strong><span>séries</span></div>
        <div><strong>{{ n(acervo.filmes + acervo.series) }}</strong><span>no total</span></div>
      </div>
      <Carregando v-else em-linha texto="Contando…" />
    </section>

    <BlocoUsoDoDia />

    <section class="bloco-resumo">
      <div class="d-flex align-center justify-between gap-sx">
        <h3 class="titulo-bloco">Importação</h3>
        <span class="selo-resumo" :class="`tom-${situacao.tom}`">{{ situacao.texto }}</span>
      </div>
      <p class="m-0"><b>{{ categoria.nome }}</b><template v-if="estado.ultima"> · parou em {{ estado.ultima }}</template></p>
      <div v-if="totalDaCategoria" class="medidor">
        <div class="d-flex justify-between"><span>Páginas vistas</span><b>{{ n(vistas) }} / {{ n(totalDaCategoria) }}</b></div>
        <div class="barra-progresso" role="progressbar" aria-label="Páginas vistas da categoria" :aria-valuenow="pct(vistas, totalDaCategoria)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${pct(vistas, totalDaCategoria)}%` }"></span></div>
      </div>
      <div class="pares">
        <div><strong>{{ n(estado.totais?.importadas) }}</strong><span>títulos importados</span></div>
        <div><strong>{{ n(estado.totais?.atores) }}</strong><span>atores com voz</span></div>
        <div><strong>{{ n(estado.totais?.jaTinham) }}</strong><span>já tinham</span></div>
        <div><strong>{{ n(estado.totais?.semCorrespondencia) }}</strong><span>sem correspondência</span></div>
        <div :class="{ erro: estado.totais?.erros }"><strong>{{ n(estado.totais?.erros) }}</strong><span>erros</span></div>
      </div>
    </section>

    <section class="bloco-resumo">
      <h3 class="titulo-bloco">Completar versões</h3>
      <div class="pares">
        <div><strong>{{ n(versoes.totais?.processadas) }}</strong><span>obras vistas</span></div>
        <div><strong>{{ n(versoes.totais?.completadas) }}</strong><span>completadas</span></div>
        <div><strong>{{ n(versoes.totais?.vozes) }}</strong><span>vozes marcadas</span></div>
      </div>
    </section>

    <section class="bloco-resumo">
      <h3 class="titulo-bloco">Nomes dos personagens</h3>
      <div class="pares">
        <div><strong>{{ n(nomes.totais?.processadas) }}</strong><span>obras vistas</span></div>
        <div><strong>{{ n(nomes.totais?.nomes) }}</strong><span>nomes</span></div>
        <div><strong>{{ n(nomes.totais?.fotos) }}</strong><span>fotos</span></div>
      </div>
    </section>
  </aside>
</template>
