<script setup>
/*
 * O resumo da tela de Importação em lote (ImportacaoLoteView), na coluna ao lado — só no computador
 * (tela larga; no celular a página já mostra tudo em sequência). Segue a rolagem (sticky).
 *   Acervo dublado      filmes e séries com voz no app (indices/obrasDubladas: o índice que o app já
 *                       guarda no aparelho / pela borda — nenhuma leitura a mais na maioria das vezes)
 *   Hoje                leituras e gravações deste navegador contra a franquia grátis (contadorFirestore)
 *   Importação          a categoria, a situação, até onde foi (páginas da categoria na wiki: 1 consulta
 *                       à wiki por categoria, nada no banco) e os totais
 *   Completar versões e Nomes dos personagens: os totais que as duas ferramentas guardam no navegador
 */
import { computed, ref, watch } from 'vue'
import Carregando from '@/components/Carregando.vue'
import { useLocalStorage } from '@vueuse/core'
import { usoDoDia } from '@/services/contadorFirestore'
import { FRANQUIA_GRAVACOES, FRANQUIA_LEITURAS, LIMITE_DA_IMPORTACAO, proximaRenovacao } from '@/utils/franquiaDiaria'
import { hora } from '@/utils/datas'
import { numero, numeroRedondo } from '@/utils/numeros'

const props = defineProps({
  estado: { type: Object, required: true }, // o da importação (motorImportacaoLote)
  categoria: { type: Object, required: true }, // categoriaAtual
  rodando: { type: Boolean, default: false },
  esperando: { type: Number, default: 0 },
})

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

/* hoje, neste navegador */
const renova = computed(() => hora(proximaRenovacao()))
const pct = (n, total) => Math.min(100, Math.round((Number(n) / total) * 100))
const leituras = computed(() => usoDoDia.value.leituras)
const gravacoes = computed(() => usoDoDia.value.gravacoes)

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
const n = (v) => numero(Number(v) || 0)
</script>

<template>
  <aside class="resumo-lote d-grid gap-default" aria-label="Resumo da importação">
    <section class="bloco d-grid gap-sx p-default radius-default">
      <h3 class="titulo-bloco m-0">Acervo dublado</h3>
      <div v-if="acervo" class="pares d-grid gap-sx">
        <div><strong>{{ n(acervo.filmes) }}</strong><span>filmes</span></div>
        <div><strong>{{ n(acervo.series) }}</strong><span>séries</span></div>
        <div><strong>{{ n(acervo.filmes + acervo.series) }}</strong><span>no total</span></div>
      </div>
      <Carregando v-else em-linha texto="Contando…" />
    </section>

    <section class="bloco d-grid gap-sx p-default radius-default">
      <h3 class="titulo-bloco m-0">Hoje neste navegador</h3>
      <div class="medidor d-grid">
        <div class="d-flex justify-between"><span>Leituras</span><b>{{ numeroRedondo(leituras) }} / {{ numeroRedondo(FRANQUIA_LEITURAS) }}</b></div>
        <div class="barra" :class="{ alto: pct(leituras, FRANQUIA_LEITURAS) >= 80 }"><i :style="{ width: `${pct(leituras, FRANQUIA_LEITURAS)}%` }"></i></div>
      </div>
      <div class="medidor d-grid">
        <div class="d-flex justify-between"><span>Gravações</span><b>{{ numeroRedondo(gravacoes) }} / {{ numeroRedondo(FRANQUIA_GRAVACOES) }}</b></div>
        <div class="barra" :class="{ alto: gravacoes >= LIMITE_DA_IMPORTACAO }"><i :style="{ width: `${pct(gravacoes, FRANQUIA_GRAVACOES)}%` }"></i></div>
      </div>
      <p class="m-0 txt-color-muted miudo">A importação pausa em {{ numeroRedondo(LIMITE_DA_IMPORTACAO) }} gravações. Renova às {{ renova }}. O uso das pessoas e das rotinas não entra aqui.</p>
    </section>

    <section class="bloco d-grid gap-sx p-default radius-default">
      <div class="d-flex align-center justify-between gap-sx">
        <h3 class="titulo-bloco m-0">Importação</h3>
        <span class="selo" :class="`tom-${situacao.tom}`">{{ situacao.texto }}</span>
      </div>
      <p class="m-0"><b>{{ categoria.nome }}</b><template v-if="estado.ultima"> · parou em {{ estado.ultima }}</template></p>
      <div v-if="totalDaCategoria" class="medidor d-grid">
        <div class="d-flex justify-between"><span>Páginas vistas</span><b>{{ n(vistas) }} / {{ n(totalDaCategoria) }}</b></div>
        <div class="barra"><i :style="{ width: `${pct(vistas, totalDaCategoria)}%` }"></i></div>
      </div>
      <div class="pares d-grid gap-sx">
        <div><strong>{{ n(estado.totais?.importadas) }}</strong><span>títulos importados</span></div>
        <div><strong>{{ n(estado.totais?.atores) }}</strong><span>atores com voz</span></div>
        <div><strong>{{ n(estado.totais?.jaTinham) }}</strong><span>já tinham</span></div>
        <div><strong>{{ n(estado.totais?.semCorrespondencia) }}</strong><span>sem correspondência</span></div>
        <div :class="{ erro: estado.totais?.erros }"><strong>{{ n(estado.totais?.erros) }}</strong><span>erros</span></div>
      </div>
    </section>

    <section class="bloco d-grid gap-sx p-default radius-default">
      <h3 class="titulo-bloco m-0">Completar versões</h3>
      <div class="pares d-grid gap-sx">
        <div><strong>{{ n(versoes.totais?.processadas) }}</strong><span>obras vistas</span></div>
        <div><strong>{{ n(versoes.totais?.completadas) }}</strong><span>completadas</span></div>
        <div><strong>{{ n(versoes.totais?.vozes) }}</strong><span>vozes marcadas</span></div>
      </div>
    </section>

    <section class="bloco d-grid gap-sx p-default radius-default">
      <h3 class="titulo-bloco m-0">Nomes dos personagens</h3>
      <div class="pares d-grid gap-sx">
        <div><strong>{{ n(nomes.totais?.processadas) }}</strong><span>obras vistas</span></div>
        <div><strong>{{ n(nomes.totais?.nomes) }}</strong><span>nomes</span></div>
        <div><strong>{{ n(nomes.totais?.fotos) }}</strong><span>fotos</span></div>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.resumo-lote { position: sticky; top: 96px; align-content: start; }
.bloco { background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08); }
.titulo-bloco { font-family: var(--ui); font-size: 0.6875rem; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
.miudo { font-size: 0.6875rem; line-height: 1.5; }
.pares { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pares div { display: grid; min-width: 0; }
.pares strong { font-size: 1.125rem; color: var(--cream); line-height: 1.2; }
.pares span { font-size: 0.6875rem; color: var(--muted); line-height: 1.3; }
.pares .erro strong { color: rgb(var(--alerta-erro-rgb)); }
.medidor { gap: 4px; font-size: 0.75rem; color: var(--muted); }
.medidor b { color: var(--cream); font-weight: 700; }
.barra { height: 6px; overflow: hidden; border-radius: var(--raio-pilula); background: rgba(var(--cream-rgb), 0.08); }
.barra i { display: block; height: 100%; border-radius: inherit; background: rgb(var(--alerta-sucesso-rgb)); }
.barra.alto i { background: rgb(var(--alerta-atencao-rgb)); }
.selo { padding: 4px 8px; border-radius: var(--raio-pilula); font-size: 0.6875rem; font-weight: 700; }
.selo.tom-sucesso { color: rgb(var(--alerta-sucesso-rgb)); background: rgba(var(--alerta-sucesso-rgb), 0.12); }
.selo.tom-atencao { color: rgb(var(--alerta-atencao-rgb)); background: rgba(var(--alerta-atencao-rgb), 0.12); }
.selo.tom-neutro { color: var(--muted); background: rgba(var(--cream-rgb), 0.06); }
</style>
