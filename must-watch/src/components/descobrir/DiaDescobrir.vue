<script setup>
/*
 * Um dia do Descobrir (ou um bloco do Cinema): o rótulo com o total e, embaixo, a grade de
 * cartões no tamanho das outras grades do app (composables/useColunasGrade.js, como em
 * Perfil → Filmes / Séries). Sem estar pronto, o esqueleto da grade (a página não pula) ou o
 * "Tentar de novo".
 *
 *   dia:   { rotulo, estado: 'pronto' | 'pendente' | 'carregando' | 'erro', linhas }
 *   linha: { chave, nome, logo?, icone?: 'loja' | 'cinema' | 'calendario', itens }
 *
 * `juntar` (streamings): uma grade só para o dia, sem repetir quem está em dois serviços; o
 * cartão mostra onde assistir (utils/descobrir.js → itensDasLinhas). Sem ele (Cinema), cada linha
 * (semana de estreia…) tem o próprio título e a própria grade.
 *
 * Quem carrega é a tela (DescobrirView, CinemaDescobrir): para observar o esqueleto, ela usa o
 * elemento do componente ($el).
 */
import { computed } from 'vue'
import CartaoNovidade from '@/components/CartaoNovidade.vue'
import { imagem } from '@/services/tmdb/imagens'
import { itensDasLinhas } from '@/utils/descobrir'
import { useColunasGrade } from '@/composables/useColunasGrade'

const props = defineProps({
  dia: { type: Object, required: true },
  juntar: { type: Boolean, default: false },
})
const emit = defineEmits(['tentar'])

// sempre no Padrão (6 por linha no computador), seja qual for a escolha de Aparência
const { estilo, sizes } = useColunasGrade({ densidadeFixa: () => 'padrao' })
const itens = computed(() => (props.juntar ? itensDasLinhas(props.dia.linhas) : []))
const total = computed(() => (props.juntar
  ? itens.value.length
  : (props.dia.linhas || []).reduce((soma, l) => soma + l.itens.length, 0)))

/* linha sem logo: um ícone do que ela é */
const ICONES = {
  loja: ['M6 7h12l-1 13H7L6 7Z', 'M9 7a3 3 0 0 1 6 0'],
  cinema: ['M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8Z', 'M4 11V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v5', 'm8 5 2.5 6m3-6 2.5 6'],
  calendario: ['M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z', 'M4 10h16M8 4v4m8-4v4'],
}
</script>

<template>
  <section v-if="dia.estado === 'pronto'" class="dia d-grid gap-default">
    <h2 class="dia-titulo d-flex align-center gap-sx m-0">{{ dia.rotulo }}<small>{{ total }}</small></h2>

    <div v-if="juntar" class="grade-colunas" :style="estilo">
      <CartaoNovidade v-for="m in itens" :key="m.chave" :midia="m" :sizes="sizes" />
    </div>

    <div v-for="linha in juntar ? [] : dia.linhas" v-else :key="linha.chave" class="linha d-grid gap-default">
      <h3 class="servico d-flex align-center gap-sx m-0">
        <img v-if="linha.logo" loading="lazy" :src="imagem(linha.logo, 'p')" alt="" class="servico-logo" />
        <span v-else class="servico-logo servico-icone" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path v-for="d in ICONES[linha.icone || 'loja']" :key="d" :d="d" /></svg>
        </span>
        {{ linha.nome }}
        <small>{{ linha.itens.length }}</small>
      </h3>
      <div class="grade-colunas" :style="estilo">
        <CartaoNovidade v-for="m in linha.itens" :key="`${linha.chave}-${m.chave}`" :midia="m" :sizes="sizes" :mostrar-onde="false" />
      </div>
    </div>
  </section>

  <section v-else class="dia d-grid gap-default" :aria-busy="dia.estado !== 'erro'" :aria-label="`Carregando ${dia.rotulo}`">
    <h2 class="dia-titulo d-flex align-center gap-sx m-0">{{ dia.rotulo }}</h2>
    <p v-if="dia.estado === 'erro'" class="vazio">
      Não foi possível carregar.
      <button class="pilula destaque" type="button" @click="emit('tentar')">Tentar de novo</button>
    </p>
    <!-- esqueleto: mesmas medidas dos cartões reais, para a tela não pular ao carregar -->
    <div v-else class="grade-colunas" :style="estilo">
      <div v-for="c in 6" :key="c" class="d-grid gap-sx">
        <div class="esqueleto esq-poster"></div>
        <div class="esqueleto esq-texto"></div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dia + .dia { margin-top: 40px; }
/* o dia: "HOJE 12", no mesmo tom do resumo das telas (TopoPagina) */
.dia-titulo {
  color: var(--gold);
  font-family: var(--ui); font-size: 13px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase;
}
.dia-titulo small,
.servico small { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; }
.linha + .linha { margin-top: 16px; }
.servico { font-family: var(--display); font-size: 1.15rem; }
.servico-logo { width: 28px; height: 28px; flex: 0 0 auto; border-radius: 8px; object-fit: cover; }
.servico-icone { display: grid; place-items: center; background: rgba(var(--cream-rgb), 0.06); }
.servico-icone svg { width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

.esq-poster { aspect-ratio: 2 / 3; border-radius: 12px; }
.esq-texto { height: 14px; width: 80%; border-radius: 8px; }
.vazio { margin: 16px 0; color: var(--muted); font-size: 13px; }

@media (max-width: 560px) {
  .dia + .dia { margin-top: 32px; }
  .servico { font-size: 1rem; }
  .servico-logo { width: 24px; height: 24px; }
}
</style>
