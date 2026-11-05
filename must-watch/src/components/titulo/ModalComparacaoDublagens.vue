<script setup>
/*
 * "Comparar dublagens" (obra com 2+ dublagens): cada personagem e a voz em cada versão, lado a
 * lado — no computador uma tabela, no celular um cartão por personagem. "Só quem mudou" esconde
 * quem tem a mesma voz em todas. Tocar num nome abre a página do dublador.
 * As regras: utils/compararDublagens.js. Quem abre: DubladoresDestaque (só baixa ao abrir).
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { nomeParaExibir } from '@/services/nomesLatinos'
import { resumoDaComparacao, tabelaDeComparacao } from '@/utils/compararDublagens'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  titulo: { type: String, default: '' },
  grupos: { type: Array, default: () => [] },   // [{ ator, dubladores }]
  versoes: { type: Array, default: () => [] },  // versoesParaExibir(...)
})
const emit = defineEmits(['fechar'])
const router = useRouter()

const tabela = computed(() => tabelaDeComparacao(props.grupos, props.versoes))
const soMudou = ref(false)
const linhas = computed(() => (soMudou.value ? tabela.value.linhas.filter((l) => l.mudou) : tabela.value.linhas))
const resumo = computed(() => resumoDaComparacao(tabela.value))
const colunas = computed(() => ({ '--colunas': tabela.value.colunas.length }))

function abrir(d) {
  const id = idDaPessoa(d)
  if (!id) return
  emit('fechar')
  router.push({ name: 'ator', params: { id } })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="280" largura="880px" rotulo="Comparar dublagens" @fechar="emit('fechar')">
    <h2 class="modal-titulo">Comparar dublagens</h2>
    <p class="modal-desc">{{ titulo }} · {{ tabela.colunas.length }} dublagens<template v-if="resumo"> · {{ resumo }}</template></p>

    <div v-if="tabela.mudaram && tabela.mudaram < tabela.total" class="d-flex flex-wrap gap-sx m-b-default">
      <button class="chip" :class="{ ativo: !soMudou }" type="button" :aria-pressed="!soMudou" @click="soMudou = false">Todos ({{ tabela.total }})</button>
      <button class="chip" :class="{ ativo: soMudou }" type="button" :aria-pressed="soMudou" @click="soMudou = true">Só quem mudou ({{ tabela.mudaram }})</button>
    </div>

    <div class="comparacao" :style="colunas" role="table" :aria-label="`Vozes de ${titulo} em cada dublagem`">
      <div class="linha cabeca" role="row">
        <span role="columnheader">Personagem</span>
        <span v-for="c in tabela.colunas" :key="c.id" role="columnheader">{{ c.rotulo }}</span>
      </div>
      <div v-for="l in linhas" :key="l.ator.id" class="linha" :class="{ mudou: l.mudou }" role="row">
        <span class="personagem d-grid" role="rowheader">
          <strong>{{ l.ator.personagem || nomeParaExibir(l.ator) }}</strong>
          <small v-if="l.ator.personagem" class="txt-color-muted">{{ nomeParaExibir(l.ator) }}</small>
        </span>
        <span v-for="(cel, i) in l.celulas" :key="tabela.colunas[i].id" class="celula" role="cell" :data-versao="tabela.colunas[i].rotulo">
          <template v-if="cel.length">
            <button v-for="d in cel" :key="idDaPessoa(d) || d.nome" class="voz" type="button" :disabled="!idDaPessoa(d)" @click="abrir(d)">{{ d.nome }}</button>
          </template>
          <span v-else class="sem-voz txt-color-muted">—</span>
        </span>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.modal-titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; text-align: center; }
.modal-desc { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; text-align: center; }
.comparacao { display: grid; gap: 0; font-size: 0.8125rem; }
.linha {
  display: grid; grid-template-columns: minmax(140px, 1.1fr) repeat(var(--colunas), minmax(0, 1fr)); gap: 16px;
  align-items: start; padding: 8px 0; border-bottom: 1px solid rgba(var(--cream-rgb), 0.07);
}
.cabeca { color: var(--muted); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.linha.mudou .personagem strong { color: var(--gold); }
.personagem { min-width: 0; gap: 2px; }
.personagem small { font-size: var(--texto-min); }
.celula { display: grid; gap: 2px; min-width: 0; }
.voz {
  justify-self: start; padding: 0; border: 0; background: none; color: var(--cream); font: inherit; text-align: left; cursor: pointer;
}
.voz:hover:not(:disabled) { color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }
.voz:disabled { cursor: default; }

/* celular: um cartão por personagem, cada voz com o nome da dublagem ao lado */
@media (max-width: 560px) {
  .cabeca { display: none; }
  .linha { grid-template-columns: minmax(0, 1fr); gap: 4px; padding: 8px 0; }
  .celula { grid-template-columns: minmax(96px, 40%) minmax(0, 1fr); gap: 8px; }
  .celula::before { content: attr(data-versao); color: var(--muted); font-size: var(--texto-min); }
  .celula > * { grid-column: 2; }
}
</style>
