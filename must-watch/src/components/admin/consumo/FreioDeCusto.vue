<script setup>
/*
 * Admin → Análise → "Freio de custo": a chave de emergência (functions/freioDeCusto.js).
 * Mostra se está ligada (e por quê), o último gasto do mês que o orçamento do Google Cloud
 * informou, o limite que liga a chave sozinha, e os botões de ligar/desligar à mão.
 * Sem aviso do orçamento ainda: o passo a passo para ligar o orçamento ao tópico "orcamento".
 */
import { computed, ref, watch } from 'vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { useFreioDeCusto } from '@/composables/useFreioDeCusto'
import { dataHora } from '@/utils/datas'
import { fracaoDoLimite, limiteDoDia, limiteDoFreio, valorDoOrcamento } from '@/utils/freioDeCusto'

// controle: o mesmo estado da tela que monta (a Análise exporta o freio junto); sem ele, lê sozinho
const props = defineProps({ controle: { type: Object, default: null } })
const { freio, ocupado, erro, mexer, mexerVarias } = props.controle || useFreioDeCusto()

const limite = ref(null)
const limiteDia = ref(null)
watch(freio, (f) => { limite.value = limiteDoFreio(f); limiteDia.value = limiteDoDia(f) }, { immediate: true })
const fracao = computed(() => fracaoDoLimite(freio.value))
const pct = computed(() => Math.min(100, Math.round((fracao.value || 0) * 100)))
const mudouMes = computed(() => Number(limite.value) !== limiteDoFreio(freio.value))
const mudouDia = computed(() => Number(limiteDia.value) !== limiteDoDia(freio.value))
const limiteMudou = computed(() => mudouMes.value || mudouDia.value)
const salvarLimites = () => mexerVarias([
  ...(mudouMes.value ? [['limite', Number(limite.value), false]] : []),
  ...(mudouDia.value ? [['limite', Number(limiteDia.value), true]] : []),
])
const PROJETO = 'filmtoday-1276'
// a função que recebe o aviso (functions/freioDeCusto.js → freioDeCustoAviso), no endereço do Cloud Run do projeto
const enderecoDoAviso = computed(() => `https://freiodecustoaviso-pbh6aee3pa-rj.a.run.app/?chave=${freio.value?.chave || ''}`)
const copiado = ref(false)
async function copiar() {
  try { await navigator.clipboard.writeText(enderecoDoAviso.value); copiado.value = true; setTimeout(() => { copiado.value = false }, 2000) } catch { /* sem área de transferência: o texto está na tela */ }
}
</script>

<template>
  <section class="cartao d-grid gap-default" aria-labelledby="analise-freio">
    <div class="d-flex align-center justify-between gap-sx flex-wrap">
      <h2 id="analise-freio" class="m-0">Freio de custo</h2>
      <span v-if="freio" class="selo-freio" :class="{ ligado: freio.ativo }">{{ freio.ativo ? 'Ligado' : 'Desligado' }}</span>
    </div>

    <template v-if="freio">
      <CaixaAviso v-if="freio.ativo" tipo="erro" titulo="O freio está ligado">
        {{ freio.motivo }}<template v-if="freio.desde"> Desde {{ dataHora(freio.desde) }}.</template>
        Robôs recebem "volte depois" e as páginas saem sem a prévia (menos o link compartilhado no WhatsApp e afins);
        para as pessoas, o app funciona normal.
        {{ freio.automatico ? (freio.porDia ? 'Desliga sozinho amanhã.' : 'Desliga sozinho no mês que vem.') : '' }}
      </CaixaAviso>

      <div v-if="freio.ultimo" class="d-grid gap-sx">
        <div class="d-flex align-center justify-between gap-sx">
          <span class="consumo-nome">Gasto do mês (orçamento do Google Cloud)</span>
          <span class="consumo-valor" :class="{ passou: fracao >= 1, quase: fracao >= 0.8 && fracao < 1 }">
            {{ valorDoOrcamento(freio.ultimo.custo, freio.ultimo.moeda) }} <small>de {{ valorDoOrcamento(limiteDoFreio(freio), freio.ultimo.moeda) }}</small>
          </span>
        </div>
        <div class="consumo-trilho" role="img" :aria-label="`Gasto do mês: ${pct}% do limite do freio`">
          <span class="cheio" :class="{ passou: fracao >= 1, quase: fracao >= 0.8 && fracao < 1 }" :style="{ width: `${pct}%` }" />
        </div>
        <span class="consumo-tom">Informado às {{ dataHora(freio.ultimo.em) }}. O Google manda o gasto algumas vezes por dia, com algumas horas de atraso.</span>
      </div>
      <CaixaAviso v-else tipo="info" titulo="Falta ligar o orçamento ao freio">
        1) Faturamento → Orçamentos e alertas → o seu orçamento → "Gerenciar notificações": conecte o tópico
        "orcamento" do projeto {{ PROJETO }}. 2) Pub/Sub → Tópicos → orcamento → Criar assinatura: tipo de entrega
        <strong>Push</strong>, com o endereço abaixo. Em algumas horas o gasto do mês aparece aqui.
      </CaixaAviso>
      <div v-if="!freio.ultimo" class="d-grid gap-sx">
        <span class="consumo-nome">Endereço da assinatura push</span>
        <div v-if="freio.chave" class="d-flex align-center gap-sx flex-wrap">
          <code class="endereco-aviso consumo-quebra">{{ enderecoDoAviso }}</code>
          <button class="btn-secundario pequeno" type="button" @click="copiar">{{ copiado ? 'Copiado ✓' : 'Copiar' }}</button>
        </div>
        <button v-else class="btn-secundario pequeno justify-self-start" type="button" :disabled="ocupado" @click="mexer('endereco')">Gerar o endereço</button>
        <span class="consumo-tom">Leva uma chave secreta: só o seu orçamento consegue mandar o gasto.</span>
      </div>

      <form class="d-flex align-end gap-sx flex-wrap" @submit.prevent="salvarLimites">
        <label class="d-grid gap-sx">
          <span class="consumo-nome">Liga sozinho: o mês passar de (R$)</span>
          <input v-model.number="limite" class="campo campo-limite" type="number" min="1" max="100000" step="1" inputmode="numeric" />
        </label>
        <label class="d-grid gap-sx">
          <span class="consumo-nome">ou subir num só dia (R$)</span>
          <input v-model.number="limiteDia" class="campo campo-limite" type="number" min="1" max="100000" step="1" inputmode="numeric" />
        </label>
        <button class="btn-secundario pequeno" type="submit" :disabled="ocupado || !limiteMudou">Salvar limites</button>
        <button v-if="freio.ativo" class="btn-principal pequeno m-l-auto" type="button" :disabled="ocupado" @click="mexer('desligar')">Desligar o freio</button>
        <button v-else class="btn-secundario pequeno m-l-auto" type="button" :disabled="ocupado" @click="mexer('ligar')">Ligar agora</button>
      </form>
    </template>
    <span v-else-if="!erro" class="esqueleto radius-sx d-block linha-freio" aria-busy="true" />
    <CaixaAviso v-if="erro" tipo="erro">{{ erro }}</CaixaAviso>
  </section>
</template>

<style scoped>
.selo-freio {
  padding: 4px 8px; border-radius: var(--raio-pilula); font-size: 0.75rem; font-weight: 700;
  background: rgba(var(--alerta-sucesso-rgb), 0.16); color: rgb(var(--alerta-sucesso-rgb));
}
.selo-freio.ligado { background: rgba(var(--alerta-erro-rgb), 0.16); color: rgb(var(--alerta-erro-rgb)); }
.campo-limite { width: 160px; }
.linha-freio { height: 96px; }
.endereco-aviso { padding: 8px; border-radius: var(--raio-sx); background: rgba(var(--cream-rgb), 0.06); font-size: 0.75rem; }
</style>
