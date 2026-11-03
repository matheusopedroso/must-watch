<script setup>
/*
 * O corpo de uma página especial (utils/especiais.js): o banner, o texto de abertura, a contagem
 * regressiva, a chamada do bolão e as seções. Quem usa:
 *   views/EspecialView.vue                       a página de verdade (/especial/:slug)
 *   components/admin/especiais/EditorEspecial.vue  a aba "Visualizar" do editor (`previa`: sem o
 *                                                  voltar e o compartilhar, e o banner sem subir
 *                                                  por baixo do menu)
 * O banner alterna as cenas dos títulos da página (HeroPagina.vue → `cenas`), e a página inteira
 * leva o tom da cena da vez (AmbienteCena.vue), a transição do banner para o resto.
 * Pôster | Cena (SeletorFormato) vale para as faixas de títulos da página; a escolha fica na conta,
 * como a das outras telas com o seletor (useFormatoDaTela('especial')).
 * As cores são as do tema escolhido, só aqui (as variáveis do destaque no próprio bloco e a
 * .destaque-local, que recalcula as que derivam delas).
 */
import { computed, ref } from 'vue'
import HeroPagina from '@/components/HeroPagina.vue'
import AmbienteCena from '@/components/AmbienteCena.vue'
import IconeApp from '@/components/IconeApp.vue'
import FiguraTema from '@/components/tema/FiguraTema.vue'
import ChamadaBolao from '@/components/bolao/ChamadaBolao.vue'
import ContagemEspecial from './ContagemEspecial.vue'
import SecaoEspecial from './SecaoEspecial.vue'
import SeletorFormato from '@/components/SeletorFormato.vue'
import { useFormatoDaTela } from '@/composables/useFormatoDaTela'
import { useContaStore } from '@/stores/conta'
import { useAutomaticosDoEspecial } from '@/composables/useAutomaticosDoEspecial'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import { useHistoricoStore } from '@/stores/historico'
import { cenasDoEspecial, estiloDoTema, fundoDoEspecial, progressoDoEspecial, secaoTemConteudo, titulosDoEspecial } from '@/utils/especiais'
import { plural } from '@/utils/numeros'
import { situacaoDoBolao } from '@/utils/bolao'
import { anoDoOscar, temaPorId } from '@/utils/temas'

const MAX_CENAS = 8

const props = defineProps({
  especial: { type: Object, required: true },
  previa: { type: Boolean, default: false },
})
const emit = defineEmits(['voltar', 'compartilhar'])
const conta = useContaStore()

const tema = computed(() => temaPorId(props.especial.tema))
const estilo = computed(() => estiloDoTema(props.especial.tema))
const fundo = computed(() => fundoDoEspecial(props.especial))
// o banner alterna as cenas da página: a escolhida primeiro, depois as dos títulos (os à mão e os
// da automática, que as seções já pediram ao TMDB). Na prévia do Admin, fica parado na escolhida
const { automaticos, porSecao } = useAutomaticosDoEspecial(() => (props.previa ? [] : props.especial.secoes))
const cenas = computed(() => (props.previa ? [] : [...new Set([
  fundo.value,
  ...cenasDoEspecial(props.especial.secoes || [], automaticos.value).map((c) => c.fundo),
].filter(Boolean))].slice(0, MAX_CENAS)))
// o seu progresso: quantos dos títulos da página você já viu (o histórico do aparelho, nada de rede)
const historico = useHistoricoStore()
const progresso = computed(() => progressoDoEspecial(titulosDoEspecial(secoes.value, porSecao.value), historico.jaAssistiu))
const dicaProgresso = computed(() => {
  const { total, vistos } = progresso.value
  return vistos >= total ? 'Você viu todos os títulos do especial' : `Faltam ${plural(total - vistos, 'título', 'títulos')}`
})

// a página inteira leva o tom da cena da vez (como a do título e a da coleção)
const cenaDaVez = ref(null)
const paragrafos = computed(() => String(props.especial.texto || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean))
const secoes = computed(() => (props.especial.secoes || []).filter(secaoTemConteudo))
const formato = useFormatoDaTela('especial')
const comTitulos = computed(() => secoes.value.some((s) => s.tipo !== 'vozes'))
const anoBolao = anoDoOscar()
const bolao = computed(() => (props.especial.bolao ? situacaoDoBolao(anoBolao) : null))
// o rascunho só o admin abre: o aviso para não divulgar antes da hora
const rotulo = computed(() => (props.especial.publicada ? 'Especial Must Watch' : 'Rascunho · só o admin vê'))
</script>

<template>
  <div class="pagina-especial" :class="{ 'destaque-local': tema, 'em-previa': previa }" :style="estilo">
    <AmbienteCena v-if="!previa" :cena="cenaDaVez" />
    <HeroPagina :cena="fundo" :cenas="cenas" @cena="cenaDaVez = $event">
      <button v-if="!previa" class="banner-pagina-voltar d-inline-flex align-center gap-sx p-0" type="button" @click="emit('voltar')">
        <IconeApp nome="seta-esquerda" />Voltar
      </button>
      <span class="banner-pagina-rotulo d-inline-flex align-center gap-sx">
        <span v-if="tema" class="rotulo-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
        {{ rotulo }}
      </span>
      <h1 class="banner-pagina-nome m-0">{{ especial.titulo || 'Sem título' }}</h1>
      <p v-if="especial.subtitulo" class="subtitulo m-0">{{ especial.subtitulo }}</p>
      <!-- o seu progresso (a mesma barra da série e da coleção); some enquanto você não viu nenhum -->
      <ProgressoBanner
        v-if="!previa && progresso.vistos"
        class="progresso-especial"
        :vistos="progresso.vistos"
        :total="progresso.total"
        :pct="progresso.pct"
        :pct-animado="progresso.pct"
        :dica="dicaProgresso"
        rotulo="Seu progresso no especial"
        unidade="títulos"
        completo="Viu todos ✓"
      />
      <template #acoes>
        <button class="btn-principal" type="button" :disabled="previa" @click="emit('compartilhar')">
          <IconeApp nome="compartilhar" />Compartilhar
        </button>
      </template>
    </HeroPagina>

    <div class="largura-conteudo">
      <div v-if="paragrafos.length" class="abertura d-grid gap-default m-b-xl">
        <p v-for="(p, i) in paragrafos" :key="i" class="m-0">{{ p }}</p>
      </div>
      <ContagemEspecial v-if="especial.contagem?.ate" :rotulo="especial.contagem.rotulo" :ate="especial.contagem.ate" />
      <ChamadaBolao v-if="bolao && (previa || conta.acesso || bolao !== 'fechado')" :ano="anoBolao" :situacao="bolao" />
      <div v-if="comTitulos" class="d-flex justify-end m-b-default">
        <SeletorFormato v-model="formato" />
      </div>
      <SecaoEspecial v-for="s in secoes" :key="s.id" :secao="s" :formato="formato" />
    </div>
  </div>
</template>

<style scoped>
/* o voltar, o rótulo e o nome do banner: _banner-pagina.scss */
.rotulo-figura { width: 24px; height: 24px; }
.progresso-especial { max-width: 480px; }
.subtitulo { max-width: 640px; color: var(--cream); font-size: 18px; line-height: 1.5; }
.abertura { max-width: 760px; color: var(--cream); font-size: 16px; line-height: 1.7; }
/* a prévia do Admin: o banner não sobe por baixo do menu (no admin não há menu flutuante) */
.pagina-especial.em-previa { --topo-pagina: 0px; overflow: hidden; padding-bottom: 8px; }
</style>
