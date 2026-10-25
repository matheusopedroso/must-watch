<script setup>
import CartaoMidia from './CartaoMidia.vue'
import { computed } from 'vue'
import { useSemOcultos } from '@/composables/useSemOcultos'
import { useConfigStore } from '@/stores/config'
import { formatoDosCartoes } from '@/utils/faixa'
import { densidadeAplicada, sizesDaGrade } from '@/utils/aparencia'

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
  // lista numerada: o "#1" antes do nome de cada cartão (a posição vem em cada item)
  mostrarPosicao: { type: Boolean, default: false },
  // o status de cada título (composables/useStatusDosTitulos.js): a faixa colorida embaixo do pôster
  statusDe: { type: Function, default: null },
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
const formato = computed(() => props.formatoFixo || formatoDosCartoes(visiveis.value, config.aparencia))
/*
 * No formato cena (16:9), o celular em pé mostra 1 por linha: dois cartões deitados lado a lado
 * ficavam espremidos (imagem baixa e o nome cortado). O pôster (2:3) segue com 2.
 */
const densidade = computed(() => {
  const escolhida = densidadeAplicada(props.densidadeFixa ? { densidade: props.densidadeFixa } : config.aparencia)
  const d = props.minColunas && escolhida.colunas < props.minColunas ? densidadeAplicada({ densidade: 'padrao' }) : escolhida
  return formato.value === 'cena' ? { ...d, colunasMovel: 1 } : d
})
const colunas = computed(() => ({
  '--colunas-xl': densidade.value.colunasXl,
  '--colunas-largo': densidade.value.colunasLargo,
  '--colunas': densidade.value.colunas,
  '--colunas-tablet': densidade.value.colunasTablet,
  '--colunas-movel': densidade.value.colunasMovel,
}))
/* o cartão precisa saber quanto da tela ele ocupa para baixar a imagem do tamanho certo */
const sizes = computed(() => sizesDaGrade(densidade.value))
</script>

<template>
  <div class="grade" :style="colunas">
    <template v-if="esqueletos">
      <div v-for="n in esqueletos" :key="n">
        <div class="esqueleto poster-esq"></div>
        <div class="esqueleto linha-esq"></div>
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
      :minha-nota="minhaNota ? (Number(m.notaUsuario) || null) : null"
      @remover="emit('remover', $event)"
    >
      <!-- algo a mais embaixo do cartão (ex.: o "Retomar" das Pausadas) -->
      <template v-if="$slots.extra" #extra><slot name="extra" :midia="m" /></template>
    </CartaoMidia>
  </div>
</template>

<style scoped>
/* colunas por largura de tela (utils/aparencia.js → DENSIDADES): ≥1600 · 1200–1599 · 900–1199 · tablet · celular */
.grade {
  display: grid;
  grid-template-columns: repeat(var(--colunas-xl, 6), minmax(0, 1fr));
  gap: 16px;
  padding: 0 var(--margem-lateral);
  max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral));
  margin: 0 auto;
}
@media (max-width: 1599px) {
  .grade {
    grid-template-columns: repeat(var(--colunas-largo, 5), minmax(0, 1fr));
  }
}
@media (max-width: 1199px) {
  .grade {
    grid-template-columns: repeat(var(--colunas, 4), minmax(0, 1fr));
  }
}
/* tablet e celular deitado: nem a contagem do computador nem a do celular em pé serve */
@media (max-width: 899px) {
  .grade {
    grid-template-columns: repeat(var(--colunas-tablet, 3), minmax(0, 1fr));
  }
}
@media (max-width: 560px) {
  .grade {
    grid-template-columns: repeat(var(--colunas-movel, 2), minmax(0, 1fr));
  }
}
.poster-esq {
  aspect-ratio: 2 / 3;
border-radius: 8px;
}
.linha-esq {
  height: 14px;
  width: 80%;
border-radius: 8px;
margin-top: 8px;
}
</style>
