<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useEventListener, useMediaQuery } from '@vueuse/core'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AberturaApp from '@/components/AberturaApp.vue'
import AvisoConexao from '@/components/AvisoConexao.vue'
import AvisoAppCheck from '@/components/app/AvisoAppCheck.vue'
import AvisoVersaoNova from '@/components/app/AvisoVersaoNova.vue'
import AvisoToast from '@/components/AvisoToast.vue'
import IndicadorModoTeste from '@/components/IndicadorModoTeste.vue'
import ModalConfirmacao from '@/components/ModalConfirmacao.vue'
import RodapeApp from '@/components/app/RodapeApp.vue'
import { depoisDaAbertura } from '@/utils/quandoParado'
import { ehDominioAntigo } from '@/utils/dominio'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { useAtualizarAoVoltar } from '@/composables/useAtualizarAoVoltar'
import { useAnunciarPagina } from '@/composables/useAnunciarPagina'
import { useUiStore } from '@/stores/ui'
import { useTraktStore } from '@/stores/trakt'
import { useContaStore } from '@/stores/conta'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useTemaStore } from '@/stores/tema'
import { useConfigStore } from '@/stores/config'
import { temasAnimados } from '@/utils/temas'
import { useMenosMovimento } from '@/composables/usePassarSozinho'
import { focarCampoBusca } from '@/utils/focarBusca'
import { carregarMenu } from '@/utils/carregarMenu'

const route = useRoute()
const router = useRouter()
// troca de página: o foco vai para o conteúdo e o leitor de tela anuncia o título (acessibilidade)
const { anuncio } = useAnunciarPagina()
const ui = useUiStore()
const trakt = useTraktStore()
const conta = useContaStore()

// A navegação principal sai do caminho quando o usuário desce e volta quando
// ele sobe. As barras contextuais (Busca/Detalhes) usam a mesma variável CSS
// para ocupar o espaço liberado sem ficarem atrás da navegação.
const navegacaoOculta = ref(false)
// telas com banner (título, temporada, episódio, pessoa, estúdio, franquia e coleção): no celular o menu do
// topo não aparece — fica só a barra do título (que entra ao rolar) e a barra de baixo,
// onde está o perfil
// (e a Início, que tem o próprio título no topo). Tela com a logo na barra do banner
// (BarraFlutuante logo) TEM de estar aqui: senão a logo do menu e a da barra aparecem juntas
const TELAS_SEM_MENU_NO_CELULAR = new Set(['home', 'detalhes', 'temporada', 'episodio', 'ator', 'diretor', 'estudio', 'franquia', 'colecao'])
const semMenuNoCelular = () => TELAS_SEM_MENU_NO_CELULAR.has(route.name) && window.matchMedia('(max-width: 560px)').matches
const barraBaixoOculta = ref(false)
let ultimoScroll = 0
let frameScroll = 0

function atualizarNavegacaoPeloScroll() {
  frameScroll = 0
  const atual = Math.max(0, window.scrollY || 0)
  const delta = atual - ultimoScroll

  if (semMenuNoCelular()) {
    navegacaoOculta.value = true
  } else if (atual <= 8) {
    navegacaoOculta.value = false
  } else if (Math.abs(delta) >= 8) {
    navegacaoOculta.value = delta > 0
  }

  // barra de baixo (celular): some ao rolar para baixo e volta ao rolar para cima;
  // sempre visível no topo e ao chegar no fim da página
  const noFim = atual + window.innerHeight >= document.documentElement.scrollHeight - 24
  if (atual <= 80 || noFim) barraBaixoOculta.value = false
  else if (Math.abs(delta) >= 8) barraBaixoOculta.value = delta > 0

  ultimoScroll = atual
}

function aoRolar() {
  if (frameScroll) return
  frameScroll = requestAnimationFrame(atualizarNavegacaoPeloScroll)
}

/*
 * Atalho "/" (desktop): vai para a Busca e foca o campo, de qualquer tela.
 * Ignorado enquanto se digita em outro campo ou com Ctrl/Cmd/Alt.
 */
useEventListener(window, 'keydown', async (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
  const alvo = e.target
  if (alvo?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo?.tagName)) return
  e.preventDefault()
  if (route.name !== 'busca') await router.push({ name: 'busca' })
  await focarCampoBusca({ selecionar: true })
})

onMounted(() => {
  ultimoScroll = window.scrollY || 0
  window.addEventListener('scroll', aoRolar, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', aoRolar)
  if (frameScroll) cancelAnimationFrame(frameScroll)
})

// path + name: na primeira carga a rota inicial já é "/" antes do roteador ficar
// pronto (sem nome) — só o nome muda, e sem ele a Início abria com o menu aparecendo.
// Só a ?query mudou (a busca dos Dubladores gravando ?q=, uma aba): é a mesma tela, e o menu e a
// barra de baixo ficam como estão (antes voltavam a cada pausa da digitação e a tela "piscava").
watch(() => `${route.path}|${String(route.name || '')}`, () => {
  ultimoScroll = window.scrollY || 0
  barraBaixoOculta.value = false // tela nova: barra de baixo à vista
  navegacaoOculta.value = semMenuNoCelular()
}, { immediate: true })

// o tema do momento (Natal, Halloween, Oscar): o ajuste do admin chega depois da primeira tela
onMounted(() => useTemaStore().iniciar())

onMounted(() => {
  const iniciar = async () => {
    // A identidade precisa estar disponível antes das ações que exigem login.
    // A store deduplica chamadas simultâneas, então isto não cria uma segunda
    // inicialização se alguma ação também precisar recuperar a sessão.
    await conta.atualizar()
    const conectado = await trakt.atualizarStatus()
    if (conectado) void trakt.sincronizar({ silencioso: true })
  }

  // junto com o Firebase, depois da primeira tela (main.js; utils/quandoParado.js)
  depoisDaAbertura(router, iniciar)
})

/* "usou o app hoje" (Admin → Testadores): 1 gravação por pessoa com acesso por dia (services/firebase/uso.js) */
function registrarUso() {
  const uid = conta.usuario?.uid
  if (!uid || !conta.acesso || noEnderecoAntigo) return
  import('@/repositorios/uso').then(({ registrarUsoDoDia }) => registrarUsoDoDia(uid)).catch(() => {})
}
watch(() => [conta.verificada, conta.acesso, conta.usuario?.uid], ([verificada]) => { if (verificada) registrarUso() })
useEventListener(document, 'visibilitychange', () => { if (document.visibilityState === 'visible') registrarUso() })

// No celular o app fica aberto em segundo plano por dias, e o onMounted acima só
// roda uma vez. Ao voltar para o app, busca o que foi assistido em outros lugares
// (Stremio etc.). O intervalo mínimo entre sincronizações fica na store do Trakt.
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible' && trakt.conectado) {
    void trakt.sincronizar({ silencioso: true })
  }
})
// ...e o que OUTRO aparelho da conta gravou (histórico, acompanhamento, "parei no meio"), depois de
// 15 min parado: o computador e o celular mostram a mesma coisa (composables/useAtualizarAoVoltar.js)
useAtualizarAoVoltar()

// Barra e modal de login só depois que a rota inicial foi resolvida: antes disso
// a rota ainda está vazia (a guarda do beta pode estar esperando o Firebase) e a
// barra piscava antes de ir para /entrar.
// Rotas públicas não têm o menu, exceto as abertas por link que também servem a quem tem conta
// (meta.menuComConta, ex.: lista pública): aí o menu aparece para quem tem acesso ao beta.
// Telas de passo a passo (meta.semNavegacao, ex.: /boas-vindas) ficam sem menu e sem rodapé,
// mas com o "Entre para continuar" (seguir uma voz pede o Google).
const comConta = computed(() => route.matched.length > 0
  && (!route.meta.publica || (route.meta.menuComConta && conta.acesso)))
const mostrarNavegacao = computed(() => comConta.value && !route.meta.semNavegacao)

// Beta fechado: se a confirmação com o Firebase disser que não há acesso
// (ou o acesso foi retirado, ou a pessoa saiu da conta), volta para /entrar.
watch(() => [conta.verificada, conta.acesso], ([verificada, acesso]) => {
  if (verificada && !acesso && !route.meta.publica) {
    router.replace({ name: 'entrar', query: route.fullPath !== '/' ? { volta: route.fullPath } : {} })
  }
})

// O menu (topo e barra de baixo) é só de quem tem conta: baixa à parte, com os avisos e o que eles
// leem (stores/avisos.js). Quem chega por um link aberto (o dublador, a lista pública) não baixa nada
// disso; quem está no beta já começa a baixar no main.js, junto com a montagem.
const TabBar = defineAsyncComponent(carregarMenu)
// Modais pesados só entram no bundle quando o usuário realmente os abre.
const ModalLoginObrigatorio = defineAsyncComponent(() => import('@/components/ModalLoginObrigatorio.vue'))
const ModalListas = defineAsyncComponent(() => import('@/components/ModalListas.vue'))
const MarcarVisto = defineAsyncComponent(() => import('@/components/MarcarVisto.vue'))
const PlayerTrailer = defineAsyncComponent(() => import('@/components/PlayerTrailer.vue'))
// o banner de instalar só é baixado por quem ainda não instalou (instalacao.modo)
const BannerInstalar = defineAsyncComponent(() => import('@/components/app/BannerInstalar.vue'))
// endereço antigo (mustwatch-app.web.app): o aviso da mudança no lugar do de instalar (utils/dominio.js)
const AvisoNovoEndereco = defineAsyncComponent(() => import('@/components/app/AvisoNovoEndereco.vue'))
// "De 0 a 10, quanto você indicaria?": baixado só por testadores (não pelo admin); as regras de quando
// aparecer ficam em utils/satisfacao.js
const PerguntaSatisfacao = defineAsyncComponent(() => import('@/components/app/PerguntaSatisfacao.vue'))
const noEnderecoAntigo = ehDominioAntigo(window.location.hostname)
// a decoração do tema do momento (abóboras, neve, holofotes…): só baixa com um tema valendo
const DecoracaoTema = defineAsyncComponent(() => import('@/components/tema/DecoracaoTema.vue'))
const configApp = useConfigStore()
const menosMovimento = useMenosMovimento()
const temaNaTela = computed(() => (route.meta.molduraAdmin ? null : configApp.temaAplicado))
const temaAnimado = computed(() => temasAnimados(configApp.aparencia) && !menosMovimento.value)
// "Reportar um problema": baixa no primeiro uso (ui.abrirRelato, no menu do perfil e no rodapé)
const ModalRelato = defineAsyncComponent(() => import('@/components/app/ModalRelato.vue'))
// "Plano pago — em breve": baixa na 1ª vez que alguém toca num recurso pago (ui.pedirPlano)
const ModalPlanoPago = defineAsyncComponent(() => import('@/components/app/ModalPlanoPago.vue'))
// página aberta pelo link (dublador, lista pública) para quem não tem acesso ao beta: o convite no lugar do menu
const ConviteVisitante = defineAsyncComponent(() => import('@/components/app/ConviteVisitante.vue'))
// …no computador, o topo da vitrine (logo, páginas abertas, convite) no lugar do convite no pé
const TopoVisitante = defineAsyncComponent(() => import('@/components/app/TopoVisitante.vue'))
const telaLarga = useMediaQuery('(min-width: 561px)')
// a vitrine (a "/" sem acesso) já tem os convites dela: sem o rodapé fixo por cima
const mostrarConvite = computed(() => Boolean(route.meta.publica && route.meta.menuComConta) && !conta.acesso && !noEnderecoAntigo && route.name !== 'home')
const montarRelato = useJaAbriu(() => ui.relatoAberto)
const montarPlano = useJaAbriu(() => ui.planoPedido)
const instalacao = useInstalacaoStore()
</script>

<template>
  <div class="app-shell" :class="{ 'nav-escondida': navegacaoOculta }">
  <!-- a luz de fundo das telas sem cena (a administração tem moldura própria: sem ela) -->
  <div v-if="!route.meta.molduraAdmin" class="luz-fundo" aria-hidden="true"></div>
  <div class="grain" aria-hidden="true"></div>
  <DecoracaoTema v-if="temaNaTela" :tema="temaNaTela.id" :animado="temaAnimado" />

  <AberturaApp />
  <AvisoConexao />
  <AvisoAppCheck />
  <AvisoVersaoNova />

  <a class="pular-conteudo" href="#conteudo">Pular para o conteúdo</a>
  <div class="so-leitor" role="status" aria-live="polite" aria-atomic="true">{{ anuncio }}</div>
  <!-- o menu antes do conteúdo no documento (fica preso no topo e embaixo pelo CSS): no teclado e no
       leitor de tela, vem logo depois do "Pular para o conteúdo", como no resto da web -->
  <TabBar v-if="mostrarNavegacao" :navegacao-oculta="navegacaoOculta" :barra-baixo-oculta="barraBaixoOculta" />
  <TopoVisitante v-if="mostrarConvite && telaLarga" :oculto="navegacaoOculta" />
  <main id="conteudo" class="wrap" :class="{ 'wrap-admin': route.meta.molduraAdmin }" tabindex="-1">
    <!-- a tela ocupa pelo menos a altura da janela: o rodapé começa fora da vista e não "pula"
         para baixo quando o conteúdo chega (era a maior mudança de layout da Início) -->
    <div class="area-tela">
      <RouterView v-slot="{ Component }">
        <KeepAlive :include="['BuscaView', 'DescobrirView', 'DubladoresView', 'EstudiosView']">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </div>
    <!-- créditos dos dados, Sobre e "Instalar o app" (antes, em Perfil → App) -->
    <RodapeApp v-if="mostrarNavegacao" />
  </main>

  <template v-if="mostrarNavegacao">
    <!-- na prévia do admin (meta.previa: a moldura de celular do editor), sem o convite de instalar -->
    <BannerInstalar v-if="instalacao.modo && !noEnderecoAntigo && route.name !== 'instalar' && !route.meta.previa" />
    <PerguntaSatisfacao v-if="conta.acesso && conta.verificada && !conta.usuario?.admin && !noEnderecoAntigo" />
  </template>
  <!-- em toda tela: nas abertas, o visitante vê o convite no lugar do login (ui.exigirLogin) -->
  <ModalLoginObrigatorio />
  <ConviteVisitante v-if="mostrarConvite && !telaLarga" />
  <!-- em qualquer tela do endereço antigo, inclusive no /entrar -->
  <AvisoNovoEndereco v-if="noEnderecoAntigo" />

  <!-- Carregados somente quando o estado correspondente existe. -->
  <ModalListas v-if="comConta && typeof route.query.salvar === 'string'" />
  <MarcarVisto v-if="ui.midiaParaMarcar" />
  <AvisoToast />
  <ModalConfirmacao />
  <PlayerTrailer v-if="ui.trailer" />
  <ModalRelato v-if="montarRelato" />
  <ModalPlanoPago v-if="montarPlano" />
  <IndicadorModoTeste />
  </div>
</template>
