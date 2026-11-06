<script setup>
/*
 * Início: as seções na ordem da pessoa (Ajustes → Conteúdo → Seções da Início; utils/secoesInicio.js).
 * Cada seção é um componente; as Sugestões (o sorteio, a seção fixa) ficam em
 * components/inicio/SugestoesDaInicio.vue. No formato banner (o padrão, utils/aparencia.js) elas
 * saem da ordem e ficam no topo, na largura da tela e por baixo do menu. Aqui só a ordem, o atalho "/?abrir=hoje" e a
 * pergunta de boas-vindas sobre os streamings.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import SugestoesDaInicio from '@/components/inicio/SugestoesDaInicio.vue'
import ContinuarAssistindo from '@/components/ContinuarAssistindo.vue'
import TerminouFora from '@/components/TerminouFora.vue'
import QueroVerHoje from '@/components/QueroVerHoje.vue'
import AgoraNaPluto from '@/components/AgoraNaPluto.vue'
import SuasEstreias from '@/components/SuasEstreias.vue'
import SaindoDoStreaming from '@/components/SaindoDoStreaming.vue'
import PorqueVoceViu from '@/components/PorqueVoceViu.vue'
import FaixaDublagem from '@/components/FaixaDublagem.vue'
import FaixaEmAlta from '@/components/FaixaEmAlta.vue'
import GratisNosStreamings from '@/components/GratisNosStreamings.vue'
import ClassicosDominioPublico from '@/components/ClassicosDominioPublico.vue'
import FaixaDeLista from '@/components/FaixaDeLista.vue'
import FaixaColecoes from '@/components/FaixaColecoes.vue'
import SecaoPreguicosa from '@/components/SecaoPreguicosa.vue'
import { SECAO_ESPECIAL, SECAO_TEMA, comFaixaDoTema, ehSecaoDeLista, idDaLista, secoesVisiveis } from '@/utils/secoesInicio'
import { destaqueValendo } from '@/utils/especiais'
import { useTemaStore } from '@/stores/tema'
import { sugestoesAplicadas } from '@/utils/aparencia'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useListasStore } from '@/stores/listas'
import { usePerguntaStreamings } from '@/composables/usePerguntaStreamings'
import EnfeiteLogo from '@/components/tema/EnfeiteLogo.vue'

const config = useConfigStore()
const conta = useContaStore()
const listas = useListasStore()

// só as ligadas, na ordem escolhida; uma lista promovida vira a seção `lista:<id>`
const secoes = computed(() => secoesVisiveis(config.home, listas.listas))
// banner: as Sugestões ficam no topo, fora da ordem; cartões: no lugar escolhido, como as outras
const comBanner = computed(() => sugestoesAplicadas(config.aparencia) === 'banner')
// + o especial em destaque (Admin → Especiais, em indices/tema: sem leitura a mais) e a faixa do
// tema do momento (Halloween, Natal, Oscar), logo depois das Sugestões. O especial do próprio tema
// do momento toma o lugar da faixa do tema (as duas seriam do mesmo assunto)
const temaStore = useTemaStore()
const destaque = computed(() => destaqueValendo(temaStore.ajuste))
const secoesNaOrdem = computed(() => comFaixaDoTema(
  comBanner.value ? secoes.value.filter((s) => s !== 'sugestoes') : secoes.value,
  Boolean(config.temaAplicado) && !(destaque.value?.tema && destaque.value.tema === config.temaAplicado?.id),
  Boolean(destaque.value),
))

/*
 * Atalho "/?abrir=hoje" com a seção escondida: a Início monta só o modal (QueroVerHoje.vue).
 * Liga e não desliga — o modal limpa o endereço ao abrir, e desmontar junto o fecharia.
 */
const route = useRoute()
const hojeSoModal = ref(false)
watch(() => route.query.abrir, (abrir) => {
  if (abrir === 'hoje' && !secoes.value.includes('hoje')) hojeSoModal.value = true
}, { immediate: true })

/* o modal só é baixado quando a pergunta aparece (não pesa para quem abre a Início) */
const ModalStreamings = defineAsyncComponent(() => import('@/components/ModalStreamings.vue'))
const FaixaTema = defineAsyncComponent(() => import('@/components/tema/FaixaTema.vue'))
const FaixaEspecialInicio = defineAsyncComponent(() => import('@/components/especial/FaixaEspecialInicio.vue'))
const { jaAbriu: jaAbriuStreamings, aberto: streamingsAberto } = usePerguntaStreamings()
</script>

<template>
  <div class="home" :class="{ 'com-banner': comBanner }">
    <!-- celular: a Início não tem o menu do topo, então o logo fica sozinho no canto, por cima do
         banner (ou do começo da página, sem banner) — rola junto com a página -->
    <RouterLink to="/" class="logo-celular" aria-label="Must Watch, início">
      <img src="/must-watch-logo-branca.svg" alt="Must Watch" width="96" height="41" />
      <EnfeiteLogo />
    </RouterLink>
    <!-- Seções na ordem da pessoa (padrão em utils/secoesInicio.js: primeiro o que é seu —
         continuar e as suas estreias —, depois as sugestões e o que puxa pelo gosto, a dublagem
         e o grátis). Desligada nem é montada. -->
    <QueroVerHoje v-if="hojeSoModal" so-modal />
    <SugestoesDaInicio v-if="comBanner" tela-cheia />
    <!-- com o banner, as seções sobem para dentro do esmaecido da cena (--subida-banner): a primeira
         faixa começa ainda no banner, e a Início vira uma coisa só -->
    <div class="secoes">
    <template v-for="secao in secoesNaOrdem" :key="secao">
      <!-- o decide-por-mim: nada é consultado enquanto ninguém abrir, então não vai no preguiçoso -->
      <QueroVerHoje v-if="secao === 'hoje'" />
      <template v-else-if="secao === 'continuar'">
        <!-- o que abriu no Stremio/Nuvio pelo addon: "Terminou de ver?" (só com o recurso pago) -->
        <TerminouFora v-if="conta.pareceGoogle" />
        <SecaoPreguicosa v-if="conta.pareceGoogle"><ContinuarAssistindo /></SecaoPreguicosa>
      </template>
      <SecaoPreguicosa v-else-if="secao === 'estreias'"><SuasEstreias /></SecaoPreguicosa>
      <!-- do Quero ver e das listas, o que sai do catálogo (índice de segunda, 1 leitura por dia) -->
      <SecaoPreguicosa v-else-if="secao === 'saindo'"><SaindoDoStreaming /></SecaoPreguicosa>
      <SugestoesDaInicio v-else-if="secao === 'sugestoes'" />
      <!-- o tema do momento (utils/temas.js): baixado só enquanto um tema vale -->
      <SecaoPreguicosa v-else-if="secao === SECAO_TEMA"><FaixaTema /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="secao === SECAO_ESPECIAL && destaque"><FaixaEspecialInicio :key="destaque.slug" :destaque="destaque" /></SecaoPreguicosa>
      <!-- as faixas só se montam ao chegar perto da tela, porque cada uma consulta ao montar
           (SecaoPreguicosa.vue). O que já estiver visível monta na hora. -->
      <SecaoPreguicosa v-else-if="secao === 'porque'"><PorqueVoceViu /></SecaoPreguicosa>
      <!-- franquias e coleções temáticas do Must Watch (1 leitura guardada no aparelho) -->
      <SecaoPreguicosa v-else-if="secao === 'colecoes'"><FaixaColecoes /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="secao === 'dublagem'"><FaixaDublagem /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="secao === 'emAlta'"><FaixaEmAlta /></SecaoPreguicosa>
      <!-- filmes passando agora nos canais grátis da Pluto TV -->
      <SecaoPreguicosa v-else-if="secao === 'pluto'"><AgoraNaPluto /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="secao === 'gratis'"><GratisNosStreamings /></SecaoPreguicosa>
      <!-- filmes em domínio público, tocados aqui pelo player do Internet Archive -->
      <SecaoPreguicosa v-else-if="secao === 'classicos'"><ClassicosDominioPublico /></SecaoPreguicosa>
      <SecaoPreguicosa v-else-if="ehSecaoDeLista(secao)" :key="secao">
        <FaixaDeLista :lista-id="idDaLista(secao)" />
      </SecaoPreguicosa>
    </template>
    </div>
  </div>

  <ModalStreamings v-if="jaAbriuStreamings" :aberto="streamingsAberto" boas-vindas @fechar="streamingsAberto = false" />
</template>

<style scoped>
.home {
  /* container do conteúdo (--largura-conteudo; o menu do topo fica num maior, --largura-topo): tudo da Início
     começa e termina nesta linha — as seções não têm largura nem margem lateral próprias */
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
  padding-block: 24px;
}
/* celular: sem o menu do topo, a página sobe e o título fica no alto */
@media (max-width: 560px) {
  .home { margin-top: calc(-1 * var(--topo-pagina) + env(safe-area-inset-top, 0px) + 16px); padding-top: 0; }
}
/* o logo do celular: no canto de cima, por cima de tudo (o .wrap é o posicionado: top 0 da página) */
.logo-celular { display: none; }
@media (max-width: 560px) {
  .logo-celular {
    position: absolute; z-index: 6; display: block; line-height: 0;
    top: calc(env(safe-area-inset-top, 0px) + 16px); left: var(--margem-lateral); width: 88px;
  }
  .logo-celular img { display: block; width: 100%; height: auto; filter: drop-shadow(0 2px 12px rgba(0, 0, 0, 0.55)); }
  /* sem banner, a primeira seção desce para o logo caber em cima dela */
  .home:not(.com-banner) { padding-top: 56px; }
}
/* banner no topo: a página começa no alto da tela (o banner passa por baixo do menu e do relógio) */
.home.com-banner { margin-top: calc(-1 * var(--topo-pagina)); padding-top: 0; }
/*
 * As seções sobem para dentro do esmaecido do banner (a referência: a primeira faixa começa
 * ainda na cena). --subida-banner é o quanto entram nele; o banner sobe o texto e os tracinhos na
 * mesma medida (BannerEscolhas.vue), então nada fica por cima de nada. Os 32px a mais desfazem o
 * respiro que as Sugestões deixam embaixo (m-b-md). Banner com erro (sem .banner-palco): não sobe.
 */
.home.com-banner { --subida-banner: 64px; }
.home.com-banner:has(.banner-palco) > .secoes { position: relative; z-index: 1; margin-top: calc(-32px - var(--subida-banner)); }
@media (max-width: 900px) { .home.com-banner { --subida-banner: 32px; } }
/* Continuar assistindo: espaço em cima, não embaixo */
.continuar { margin: 40px auto 0; }
</style>
