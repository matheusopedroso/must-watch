<script setup>
/*
 * Admin → Desempenho: o que os testadores sentem no aparelho deles (services/desempenho.js).
 * O p75 de cada métrica (o número que o Google usa: 3 de cada 4 aberturas ficam abaixo dele),
 * geral e por celular/PC, por tela e por build — compara antes e depois de um deploy.
 * 1 consulta: os envios do período (um por aparelho por dia). Contas: utils/desempenho.js.
 */
import { computed, onMounted, ref, watch } from 'vue'
import TabelaDesempenho from '@/components/admin/TabelaDesempenho.vue'
import { listarDesempenho } from '@/repositorios/desempenho'
import { useUiStore } from '@/stores/ui'
import { CHAVES_METRICAS, METRICAS, formatarMetrica, nomeDaTela, painelDeDesempenho } from '@/utils/desempenho'
import { enviarDesempenho, filaDoAparelho } from '@/services/desempenho'

const ui = useUiStore()
const PERIODOS = [{ id: 7, rotulo: '7 dias' }, { id: 30, rotulo: '30 dias' }]
const APARELHOS = [{ id: '', rotulo: 'Todos' }, { id: 'cel', rotulo: 'Celular' }, { id: 'pc', rotulo: 'PC' }]

const dias = ref(7)
const aparelho = ref('')
const documentos = ref([])
const carregando = ref(false)

async function carregar() {
  carregando.value = true
  try {
    documentos.value = await listarDesempenho(dias.value)
  } catch (e) {
    console.warn('[Must Watch] Não foi possível carregar o desempenho:', e)
    ui.avisar('Não foi possível carregar o desempenho')
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)
watch(dias, carregar)

/*
 * Este aparelho (23/12/2026): o admin fica de fora do envio diário — aqui ele manda as medições e as TRAVADAS do
 * aparelho dele na hora (1 gravação), para achar onde o app trava no celular (scripts/medirDesempenho.cjs).
 */
const doAparelho = ref(filaDoAparelho())
const enviando = ref(false)
async function enviarDoAparelho() {
  enviando.value = true
  try {
    const ok = await enviarDesempenho({ forcar: true })
    ui.avisar(ok ? 'Medições deste aparelho enviadas ✓' : 'Nada para enviar agora')
    if (ok) await carregar()
  } finally {
    enviando.value = false
    doAparelho.value = filaDoAparelho()
  }
}

const painel = computed(() => painelDeDesempenho(documentos.value, { aparelho: aparelho.value }))
const formatarBuild = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `Build de ${v.slice(8, 10)}/${v.slice(5, 7)}` : v)
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Desempenho real</h2>
      <p class="texto">
        Medido no aparelho de cada testador (o admin fica de fora) e enviado uma vez por dia. O número é o p75:
        3 de cada 4 aberturas ou toques ficam abaixo dele. Verde é bom, dourado pode melhorar, vermelho é ruim.
      </p>
      <div class="d-flex flex-wrap align-center gap-sx">
        <button
          v-for="p in PERIODOS"
          :key="p.id"
          class="chip"
          :class="{ ativo: dias === p.id }"
          type="button"
          :aria-pressed="dias === p.id"
          @click="dias = p.id"
        >{{ p.rotulo }}</button>
        <span class="separador" aria-hidden="true" />
        <button
          v-for="a in APARELHOS"
          :key="a.id"
          class="chip"
          :class="{ ativo: aparelho === a.id }"
          type="button"
          :aria-pressed="aparelho === a.id"
          @click="aparelho = a.id"
        >{{ a.rotulo }}</button>
        <button class="btn-secundario m-l-auto" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
      </div>
      <p class="dica">
        {{ carregando ? 'Carregando…' : `${painel.total} medições de ${painel.aparelhos} aparelho(s)` }}
      </p>
      <div class="d-flex flex-wrap align-center gap-sx m-t-default">
        <span class="txt-size-smaller">Este aparelho: {{ doAparelho.total }} medições guardadas, {{ doAparelho.travadas }} travadas</span>
        <button class="btn-secundario pequeno" type="button" :disabled="enviando || !doAparelho.total" @click="enviarDoAparelho">
          {{ enviando ? 'Enviando…' : 'Enviar as deste aparelho' }}
        </button>
      </div>
    </section>

    <template v-if="painel.total">
      <section class="metricas d-grid gap-sx" aria-label="Resumo">
        <div v-for="c in CHAVES_METRICAS" :key="c" class="metrica p-default radius-default" :class="painel.geral[c].nota">
          <span class="rotulo txt-color-muted">{{ METRICAS[c].rotulo }}</span>
          <strong class="valor d-block m-t-sx">{{ formatarMetrica(c, painel.geral[c].p75) }}</strong>
          <span class="detalhe txt-color-muted d-block m-t-sx">{{ METRICAS[c].dica }}</span>
          <span v-if="!aparelho" class="detalhe txt-color-muted d-block">
            celular {{ formatarMetrica(c, painel.porAparelho.cel[c].p75) }} · PC {{ formatarMetrica(c, painel.porAparelho.pc[c].p75) }}
          </span>
        </div>
      </section>

      <TabelaDesempenho titulo="Por tela" :grupos="painel.porTela" :nome-de="nomeDaTela" />
      <TabelaDesempenho titulo="Por build" :grupos="painel.porVersao" :nome-de="formatarBuild" />
    </template>

    <section v-else-if="!carregando" class="cartao">
      <p class="texto">
        Ainda sem medições neste período. Cada aparelho envia uma vez por dia, na abertura seguinte do app: os
        primeiros números chegam no dia seguinte ao deploy.
      </p>
    </section>
  </div>
</template>

<style scoped>
.separador { width: 1px; height: 24px; background: rgba(var(--cream-rgb), 0.12); }
.metricas { grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
.metrica { background: rgba(var(--cream-rgb), 0.035); border: 1px solid rgba(var(--cream-rgb), 0.08); }
.rotulo { font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.04em; }
.valor { font-family: var(--display); font-size: 1.6rem; line-height: 1.1; }
.detalhe { font-size: var(--texto-min); line-height: 1.45; }
.bom .valor { color: var(--teal); }
.melhorar .valor { color: var(--gold); }
.ruim .valor { color: var(--erro); }
</style>
