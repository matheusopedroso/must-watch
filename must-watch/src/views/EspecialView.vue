<script setup>
/*
 * /especial/:slug — uma página especial montada no Admin → Especiais (utils/especiais.js): o banner,
 * o texto de abertura, a contagem regressiva, a chamada do bolão e as seções (títulos automáticos
 * ou escolhidos à mão, e dubladores em destaque). Aberta a todos, com link para divulgar.
 * As cores são as do tema escolhido, só nesta página (as variáveis do destaque no próprio bloco e a
 * .destaque-local, que recalcula as que derivam delas).
 * Custo: 1 leitura (especiais/{slug}, guardada 30 min no aparelho) + o TMDB das seções automáticas.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HeroPagina from '@/components/HeroPagina.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import IconeApp from '@/components/IconeApp.vue'
import FiguraTema from '@/components/tema/FiguraTema.vue'
import ChamadaBolao from '@/components/bolao/ChamadaBolao.vue'
import ContagemEspecial from '@/components/especial/ContagemEspecial.vue'
import SecaoEspecial from '@/components/especial/SecaoEspecial.vue'
import { carregarEspecial } from '@/repositorios/especiais'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useContaStore } from '@/stores/conta'
import { estiloDoTema, secaoTemConteudo } from '@/utils/especiais'
import { situacaoDoBolao } from '@/utils/bolao'
import { anoDoOscar, temaPorId } from '@/utils/temas'
import { definirSeo, seoNaoEncontrado } from '@/utils/seo'
import { imagemCompleta } from '@/utils/textosSeo'

const route = useRoute()
const router = useRouter()
const conta = useContaStore()
const compartilhar = useCompartilhar()

const especial = ref(null)
const erro = ref(null)

watch(() => route.params.slug, async (slug) => {
  especial.value = null
  erro.value = null
  try {
    const dados = await carregarEspecial(String(slug || ''))
    if (route.params.slug !== slug) return
    if (dados?.titulo) {
      especial.value = dados
      seo(dados)
    } else {
      erro.value = { titulo: 'Página não encontrada', texto: 'Ela pode ter saído do ar.' }
      seoNaoEncontrado('Página especial não encontrada')
    }
  } catch {
    erro.value = { titulo: 'Não deu para carregar a página', texto: 'Confira a internet e tente de novo.' }
  }
}, { immediate: true })

const tema = computed(() => temaPorId(especial.value?.tema))
const estilo = computed(() => estiloDoTema(especial.value?.tema))
// o topo: a cena escolhida, ou a do primeiro título à mão que tiver uma
const fundo = computed(() => especial.value?.fundo
  || (especial.value?.secoes || []).flatMap((s) => s.titulos || []).find((t) => t.fundo)?.fundo
  || null)
const paragrafos = computed(() => String(especial.value?.texto || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean))
const secoes = computed(() => (especial.value?.secoes || []).filter(secaoTemConteudo))
const anoBolao = anoDoOscar()
const bolao = computed(() => (especial.value?.bolao ? situacaoDoBolao(anoBolao) : null))
// o rascunho só o admin abre: o aviso para não divulgar antes da hora
const rascunho = computed(() => especial.value && !especial.value.publicada)

function seo(e) {
  definirSeo({
    titulo: `${e.titulo} | Must Watch`,
    descricao: e.subtitulo || e.texto || `${e.titulo}: a seleção especial do Must Watch, com a dublagem brasileira no centro.`,
    imagem: imagemCompleta(fundo.value, 'w1280'),
    robots: e.publicada ? 'index,follow' : 'noindex,nofollow',
  })
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}
const partilhar = () => compartilhar({ titulo: especial.value?.titulo, texto: especial.value?.subtitulo || '' })
</script>

<template>
  <div class="especial-page" :class="{ 'destaque-local': tema }" :style="estilo">
    <EstadoVazio v-if="erro" class="m-t-md" :titulo="erro.titulo" :texto="erro.texto">
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </EstadoVazio>

    <div v-else-if="!especial" class="largura-conteudo d-grid gap-default m-t-md" aria-busy="true" aria-label="Carregando a página">
      <div class="esqueleto linha destaque radius-sx" />
      <div class="esqueleto linha radius-sx" />
      <div class="esqueleto linha radius-sx" />
    </div>

    <template v-else>
      <HeroPagina :cena="fundo">
        <button class="banner-pagina-voltar d-inline-flex align-center gap-sx p-0" type="button" @click="voltar">
          <IconeApp nome="seta-esquerda" />Voltar
        </button>
        <span class="banner-pagina-rotulo d-inline-flex align-center gap-sx">
          <span v-if="tema" class="rotulo-figura" aria-hidden="true"><FiguraTema :nome="tema.enfeite" /></span>
          {{ rascunho ? 'Rascunho · só o admin vê' : 'Especial Must Watch' }}
        </span>
        <h1 class="banner-pagina-nome m-0">{{ especial.titulo }}</h1>
        <p v-if="especial.subtitulo" class="subtitulo m-0">{{ especial.subtitulo }}</p>
        <template #acoes>
          <button class="btn-principal" type="button" @click="partilhar">
            <IconeApp nome="compartilhar" />Compartilhar
          </button>
        </template>
      </HeroPagina>

      <div class="largura-conteudo">
        <div v-if="paragrafos.length" class="abertura d-grid gap-default m-b-xl">
          <p v-for="(p, i) in paragrafos" :key="i" class="m-0">{{ p }}</p>
        </div>
        <ContagemEspecial v-if="especial.contagem?.ate" :rotulo="especial.contagem.rotulo" :ate="especial.contagem.ate" />
        <ChamadaBolao v-if="bolao && (conta.acesso || bolao !== 'fechado')" :ano="anoBolao" :situacao="bolao" />
        <SecaoEspecial v-for="s in secoes" :key="s.id" :secao="s" />
      </div>
    </template>
  </div>
</template>

<style scoped>
/* o voltar, o rótulo e o nome do banner: _banner-pagina.scss */
.rotulo-figura { width: 24px; height: 24px; }
.subtitulo { max-width: 640px; color: var(--cream); font-size: 18px; line-height: 1.5; }
.abertura { max-width: 760px; color: var(--cream); font-size: 16px; line-height: 1.7; }
</style>
