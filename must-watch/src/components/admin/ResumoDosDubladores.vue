<script setup>
/*
 * O resumo da tela Completar dubladores (CompletarDubladoresView), na coluna ao lado — só no
 * computador (≥1440px). Segue a rolagem. Nada aqui lê o banco:
 *   Vozes no app        do índice da Busca (stores/dubladores: o que o app já guarda no aparelho)
 *   Hoje                leituras e gravações deste navegador (admin/resumo/BlocoUsoDoDia.vue)
 *   Completar dados     a fila, a situação e os totais (o estado da tela, salvo no navegador)
 *   Vozes da wiki       os totais das amostras de voz (AmostrasEmLote, salvos no navegador)
 * Estilo: assets/components/_resumo-lateral.scss (o mesmo do resumo de Importar dublagens).
 */
import '@/assets/components/_resumo-lateral.scss'
import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import Carregando from '@/components/Carregando.vue'
import BlocoUsoDoDia from '@/components/admin/resumo/BlocoUsoDoDia.vue'
import { useDubladoresStore } from '@/stores/dubladores'
import { dataHora } from '@/utils/datas'
import { numero } from '@/utils/numeros'

const props = defineProps({
  estado: { type: Object, required: true }, // { fila, listadoEm, totais } da tela
  vistos: { type: Number, default: 0 },
  rodando: { type: Boolean, default: false },
  listando: { type: Boolean, default: false },
})
const n = (v) => numero(Number(v) || 0)
const pct = (v, total) => (total ? Math.min(100, Math.round((Number(v) / total) * 100)) : 0)

/* as vozes do app (o índice da Busca, já no aparelho) */
const dubladores = useDubladoresStore()
dubladores.carregar().catch(() => {})
const vozes = computed(() => {
  const lista = dubladores.itens || []
  if (!lista.length) return null
  const comFoto = lista.filter((d) => d.foto).length
  return { total: lista.length, comFoto, semFoto: lista.length - comFoto, maisDe50: lista.filter((d) => Number(d.obras) >= 50).length }
})

const situacao = computed(() => {
  if (props.listando) return { texto: 'Listando', tom: 'atencao' }
  if (props.rodando) return { texto: 'Completando', tom: 'sucesso' }
  if (props.estado.fila?.length) return { texto: 'Pausada', tom: 'neutro' }
  if (props.estado.listadoEm) return { texto: 'Fila concluída', tom: 'sucesso' }
  return { texto: 'Não começou', tom: 'neutro' }
})
// quanto da fila desta lista já passou (os totais contam desde o último "Zerar")
const naFila = computed(() => props.estado.fila?.length || 0)
const feitos = computed(() => Number(props.estado.totais?.processados) || 0)

const amostras = useLocalStorage('mustwatch:amostras-wiki', { fila: [], totais: {} }, { mergeDefaults: true })
</script>

<template>
  <aside class="resumo-lateral" aria-label="Resumo dos dubladores">
    <section class="bloco-resumo">
      <h3 class="titulo-bloco">Vozes no app</h3>
      <template v-if="vozes">
        <div class="pares">
          <div><strong>{{ n(vozes.total) }}</strong><span>dubladores</span></div>
          <div><strong>{{ n(vozes.comFoto) }}</strong><span>com foto</span></div>
          <div><strong>{{ n(vozes.maisDe50) }}</strong><span>com 50+ títulos</span></div>
        </div>
        <div class="medidor">
          <div class="d-flex justify-between"><span>Com foto</span><b>{{ pct(vozes.comFoto, vozes.total) }}%</b></div>
          <div class="barra-progresso" role="progressbar" aria-label="Dubladores com foto" :aria-valuenow="pct(vozes.comFoto, vozes.total)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${pct(vozes.comFoto, vozes.total)}%` }"></span></div>
        </div>
        <p class="miudo">Pelo índice da Busca (atualiza no domingo). A foto enviada no app depois disso ainda não conta.</p>
      </template>
      <Carregando v-else em-linha texto="Contando…" />
    </section>

    <BlocoUsoDoDia />

    <section class="bloco-resumo">
      <div class="d-flex align-center justify-between gap-sx">
        <h3 class="titulo-bloco">Completar dados</h3>
        <span class="selo-resumo" :class="`tom-${situacao.tom}`">{{ situacao.texto }}</span>
      </div>
      <p class="miudo">
        {{ n(naFila) }} na fila · {{ n(vistos) }} já vistos
        <template v-if="estado.listadoEm"> · lista de {{ dataHora(estado.listadoEm) }}</template>
      </p>
      <div v-if="naFila || feitos" class="medidor">
        <div class="d-flex justify-between"><span>Processados</span><b>{{ n(feitos) }} / {{ n(feitos + naFila) }}</b></div>
        <div class="barra-progresso" role="progressbar" aria-label="Fila processada" :aria-valuenow="pct(feitos, feitos + naFila)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${pct(feitos, feitos + naFila)}%` }"></span></div>
      </div>
      <div class="pares">
        <div><strong>{{ n(estado.totais?.completados) }}</strong><span>completados</span></div>
        <div><strong>{{ n(estado.totais?.campos) }}</strong><span>campos preenchidos</span></div>
        <div><strong>{{ n(estado.totais?.nadaNovo) }}</strong><span>nada novo</span></div>
        <div><strong>{{ n(estado.totais?.semPagina) }}</strong><span>sem página</span></div>
        <div :class="{ erro: estado.totais?.erros }"><strong>{{ n(estado.totais?.erros) }}</strong><span>erros</span></div>
      </div>
    </section>

    <section class="bloco-resumo">
      <h3 class="titulo-bloco">Vozes da wiki</h3>
      <p class="miudo">{{ n(amostras.fila?.length) }} na fila</p>
      <div class="pares">
        <div><strong>{{ n(amostras.totais?.puxados) }}</strong><span>com amostra</span></div>
        <div><strong>{{ n(amostras.totais?.audios) }}</strong><span>áudios</span></div>
        <div><strong>{{ n(amostras.totais?.semAmostra) }}</strong><span>sem amostra</span></div>
      </div>
    </section>
  </aside>
</template>
