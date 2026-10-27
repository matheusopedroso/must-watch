<script setup>
/*
 * Admin → Painel → Uso: quantos escolheram cada foco (utils/foco.js), pela função resumoDoFoco,
 * que só conta (nenhum documento de usuário é lido). O painel não lê o banco ao abrir: a
 * contagem sai só no "Contar".
 */
import { computed, ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'
import { distribuicaoDoFoco } from '@/utils/foco'
import { plural } from '@/utils/midia'

const ui = useUiStore()
const contagens = ref(null)
const contando = ref(false)
const resumo = computed(() => (contagens.value ? distribuicaoDoFoco(contagens.value) : null))

async function contar() {
  if (contando.value) return
  contando.value = true
  try {
    contagens.value = await chamarFuncaoFirebase('resumoDoFoco', {})
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para contar agora.', { icone: 'aviso' })
  } finally {
    contando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Foco de quem usa</h2>
    <p class="texto">O que cada pessoa escolheu nas boas-vindas ou em Configurações → Conteúdo: organizar, dublagem ou os dois.</p>

    <div v-if="resumo" class="d-grid gap-sx">
      <div v-for="l in resumo.linhas" :key="l.id" class="linha d-grid align-center gap-default">
        <span class="rotulo">{{ l.rotulo }}</span>
        <span class="trilho radius-pilula" aria-hidden="true"><span class="barra radius-pilula" :style="{ width: `${l.pct}%` }" /></span>
        <span class="numero txt-align-right">{{ l.n }} · {{ l.pct }}%</span>
      </div>
      <p class="dica">
        {{ plural(resumo.escolheram, 'pessoa escolheu', 'pessoas escolheram') }}<template v-if="resumo.semEscolha"> · {{ plural(resumo.semEscolha, 'ainda não escolheu', 'ainda não escolheram') }} (o app age como "os dois")</template>.
        Quem não abriu o app desde que o foco entrou ainda não conta.
      </p>
    </div>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="contando" @click="contar">
        {{ contando ? 'Contando…' : resumo ? 'Contar de novo' : 'Contar' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.linha { grid-template-columns: 88px minmax(0, 1fr) 88px; font-size: 12px; }
.rotulo { font-weight: 700; }
.trilho { display: block; height: 8px; overflow: hidden; background: rgba(var(--cream-rgb), 0.08); }
.barra { display: block; height: 100%; background: var(--gold); transition: width 0.3s; }
.numero { color: var(--muted); font-variant-numeric: tabular-nums; }
</style>
