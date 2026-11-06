<script setup>
import CartaoMidia from './CartaoMidia.vue'
import { computed } from 'vue'
import { useSemOcultos } from '@/composables/useSemOcultos'
import { useConfigStore } from '@/stores/config'
import { formatoDosCartoes } from '@/utils/faixa'
import { useColunasGrade } from '@/composables/useColunasGrade'

const props = defineProps({
  midias: { type: Array, default: () => [] },
  esqueletos: { type: Number, default: 0 }, // > 0 mostra cartões "carregando"
  destaque: { type: String, default: null }, // chave do cartão que deve "pulsar"
  /*
   * Fixa o formato da grade ('poster' | 'cena'), ignorando o escolhido em Aparência.
   * A Busca usa 'poster': lá o cartão é sempre o padrão. Sem a prop, segue Aparência.
   */
  formatoFixo: { type: String, default: null },
  /*
   * O formato escolhido na própria tela (SeletorFormato.vue, utils/aparencia.js → formatoDaTela), no
   * lugar do de Aparência. Diferente do fixo: com poucas cenas na lista, ainda cai no pôster.
   */
  formatoEscolhido: { type: String, default: null },
  /*
   * Fixa quantos por linha (id em DENSIDADES: 'grande' | 'padrao' | 'compacto'), ignorando
   * Aparência. A Busca usa 'padrao': 4 no computador, 3 no tablet, 2 no celular.
   */
  densidadeFixa: { type: String, default: null },
  // lista sua: cada cartão ganha o × para tirar dela (CartaoMidia.vue → `remover`)
  removivel: { type: Boolean, default: false },
  // lista sua: o que você guardou aparece mesmo se estiver em "Não me mostre"
  comOcultos: { type: Boolean, default: false },
  /*
   * O mínimo por linha no computador: com o Grande de Aparência (3), a lista e o Quero ver ficavam
   * com pôster do tamanho da tela. Abaixo do mínimo, vale o Padrão (4 · 3 no tablet · 2 no celular).
   */
  minColunas: { type: Number, default: 0 },
  // dentro de um bloco que já tem a largura do conteúdo (ex.: a página especial): sem a própria
  semMargem: { type: Boolean, default: false },
  // lista numerada: o "#1" antes do nome de cada cartão (a posição vem em cada item)
  mostrarPosicao: { type: Boolean, default: false },
  // o status de cada título (composables/useStatusDosTitulos.js): a faixa colorida embaixo do pôster
  statusDe: { type: Function, default: null },
  // lista sua: (midia) → { texto, info } do "sai do catálogo" (composables/useSaidasDoStreaming.js)
  saidaDe: { type: Function, default: null },
  // a sua nota no selo, no lugar da do IMDb (Perfil → Filmes / Séries)
  minhaNota: { type: Boolean, default: false },
})
const emit = defineEmits(['remover'])

// o que está em "Não me mostre" nem chega a virar cartão (menos nas suas listas)
const semOcultos = useSemOcultos(() => props.midias)
const visiveis = computed(() => (props.comOcultos ? props.midias : semOcultos.value))

/* quantos por linha: Perfil → Aparência (utils/aparencia.js) */
const config = useConfigStore()
/*
 * O formato vale para a grade inteira, não para cada cartão: numa linha de grade a altura é a
 * do item mais alto, então um pôster 2:3 no meio de cenas 16:9 deixava a linha com buraco
 * embaixo dos deitados (utils/faixa.js).
 */
const formato = computed(() => props.formatoFixo
  || formatoDosCartoes(visiveis.value, props.formatoEscolhido ? { cartao: props.formatoEscolhido } : config.aparencia))
/*
 * Quantos por linha (Aparência; no formato cena, o celular em pé mostra 1 por linha: dois cartões
 * deitados lado a lado ficavam espremidos) e o `sizes` das imagens: composables/useColunasGrade.js
 */
const { estilo: colunas, sizes } = useColunasGrade({
  formato: () => formato.value,
  densidadeFixa: () => props.densidadeFixa,
  minColunas: () => props.minColunas,
})
</script>

<template>
  <div class="grade grade-colunas" :class="{ 'sem-margem': semMargem }" :style="colunas">
    <template v-if="esqueletos">
      <div v-for="n in esqueletos" :key="n">
        <div class="esqueleto poster-esq"></div>
        <!-- o lugar do nome (duas linhas) e do ano, do tamanho do cartão pronto (CartaoMidia) -->
        <div class="nome-esq d-grid">
          <span class="esqueleto linha-esq"></span>
          <span class="esqueleto linha-esq curta"></span>
        </div>
      </div>
    </template>
    <CartaoMidia
      v-for="m in visiveis"
      v-else
      :key="m.chave"
      :midia="m"
      :sizes="sizes"
      :formato="formato"
      :removivel="removivel"
      :posicao="mostrarPosicao ? (m.posicao ?? null) : null"
      :class="{ destaque: m.chave === destaque }"
      :status="statusDe ? statusDe(m) : null"
      :saida="saidaDe ? saidaDe(m) : null"
      :minha-nota="minhaNota ? (Number(m.notaUsuario) || null) : null"
      @remover="emit('remover', $event)"
    >
      <!-- algo a mais embaixo do cartão (ex.: o "Retomar" das Pausadas) -->
      <template v-if="$slots.extra" #extra><slot name="extra" :midia="m" /></template>
    </CartaoMidia>
  </div>
</template>

<style scoped>
/* as colunas vêm da .grade-colunas (assets/components/_grade-colunas.scss); aqui, a largura da página */
.grade {
  padding: 0 var(--margem-lateral);
  max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral));
  margin: 0 auto;
}
.grade.sem-margem { padding: 0; max-width: none; }
.poster-esq {
  aspect-ratio: 2 / 3;
border-radius: var(--raio-sx);
}
/* nome em duas linhas (1.3 × 0.875rem cada) + 4px + o ano (1.25 × 0.75rem): a altura do cartão pronto */
.nome-esq { align-content: start; gap: 4px; min-height: calc(2.6 * 0.875rem + 4px + 1.25 * 0.75rem); margin-top: 8px; }
.linha-esq { width: 80%; height: 14px; border-radius: var(--raio-sx); }
.linha-esq.curta { width: 40%; height: 12px; }
</style>
