<script setup>
/*
 * Perfil (/ajustes). Duas telas no mesmo endereço:
 *
 *   sem ?aba   → o perfil: cartão de identidade + a lista de seções
 *   com ?aba=x → a seção x, com voltar
 *
 * Cada linha é um link de verdade (push no histórico), então o voltar do navegador e o gesto
 * do celular devolvem para a lista — que é o que a pessoa espera de uma tela que entra em
 * seções. Os endereços antigos continuam valendo: ?aba=avisos é o que as notificações já
 * enviadas abrem, e ?aba=conteudo&abrir=streamings é o atalho do chip de streamings.
 */
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import LetterboxdImportar from '@/components/ajustes/LetterboxdImportar.vue'
import NetflixImportar from '@/components/ajustes/NetflixImportar.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import Abas from '@/components/Abas.vue'
import MinhasSugestoes from '@/components/MinhasSugestoes.vue'
import MeusStreamingsAjuste from '@/components/MeusStreamingsAjuste.vue'
import FocoAjuste from '@/components/ajustes/FocoAjuste.vue'
import AvisosAjuste from '@/components/AvisosAjuste.vue'
import SecoesInicioAjuste from '@/components/SecoesInicioAjuste.vue'
import NaoMostrarAjuste from '@/components/ajustes/NaoMostrarAjuste.vue'
import AparenciaAjuste from '@/components/ajustes/AparenciaAjuste.vue'
import PerfilAjuste from '@/components/ajustes/PerfilAjuste.vue'
import AgendaAjuste from '@/components/ajustes/AgendaAjuste.vue'
import RegiaoAjuste from '@/components/ajustes/RegiaoAjuste.vue'
import PlanosAdmin from '@/components/ajustes/PlanosAdmin.vue'
import MatrizPlanos from '@/components/ajustes/MatrizPlanos.vue'
import ModalEditarPerfil from '@/components/ajustes/ModalEditarPerfil.vue'
import Interruptor from '@/components/Interruptor.vue'
import CartaoPerfil from '@/components/perfil/CartaoPerfil.vue'
import LinhaPerfil from '@/components/perfil/LinhaPerfil.vue'
import IconeSecao from '@/components/perfil/IconeSecao.vue'
import { itensDoPerfil, secaoPorId } from '@/components/perfil/secoes'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useAvisosStore } from '@/stores/avisos'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { useSairDaConta } from '@/composables/useSairDaConta'
import { usePlano } from '@/composables/usePlano'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { nomeDoPlano } from '@/utils/planos'

const route = useRoute()
const config = useConfigStore()
const conta = useContaStore()
const ui = useUiStore()
const avisos = useAvisosStore()
avisos.iniciar()

/* o selo da linha "Seu plano" no Perfil (utils/planos.js decide o que cada plano libera) */
const { plano: meuPlano, versao: versaoDaMatriz } = usePlano()
const nomeDoMeuPlano = computed(() => (versaoDaMatriz.value, nomeDoPlano(meuPlano.value)))
// quantas vozes a pessoa segue: o selo da linha "Vozes que você segue"
const acompanhamento = useAcompanhamentoStore()
const totalVozes = computed(() => acompanhamento.listaDubladoresSeguidos().length)

const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso ao beta e não é admin acompanha as próprias sugestões
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)

const meusItens = computed(() => itensDoPerfil(ehAdmin.value))
/* a seção aberta, ou null (= o perfil). ?aba desconhecida, ou de admin sem ser admin, cai no perfil */
const secao = computed(() => {
  const id = typeof route.query.aba === 'string' ? route.query.aba : ''
  const achada = secaoPorId(id)
  return achada && (!achada.soAdmin || ehAdmin.value) ? achada : null
})

/*
 * Conteúdo e Aparência: duas abas na mesma seção (?parte=aparencia). Quem chega pelo endereço
 * antigo ?aba=aparencia já cai na segunda.
 */
const PARTES = secaoPorId('conteudo').partes
const parte = useAbaNaUrl({
  validas: PARTES.map((p) => p.id),
  padrao: () => (route.query.aba === 'aparencia' ? 'aparencia' : 'conteudo'),
  parametro: 'parte',
})

const naoVistos = computed(() => avisos.naoVistos.length)
/* o selo à direita de cada linha: avisos novos, quantas vozes, o nome do plano */
function seloDe(id) {
  if (id === 'avisos' && naoVistos.value) return `${naoVistos.value} ${naoVistos.value === 1 ? 'novo' : 'novos'}`
  if (id === 'vozes' && totalVozes.value) return String(totalVozes.value)
  if (id === 'plano') return nomeDoMeuPlano.value
  return ''
}

const sair = useSairDaConta()
const editandoPerfil = ref(false)

async function entrar() {
  const ok = await conta.entrarGoogle()
  if (ok && conta.conectadoGoogle) ui.avisar('Conta Google conectada ✓')
}

// Ativar pede confirmação (modal padrão do app); desativar é direto
async function solicitarConteudoAdulto() {
  if (config.mostrarConteudoAdulto) {
    config.mostrarConteudoAdulto = false
    return
  }
  const ok = await ui.confirmar({
    grupo: 'Conteúdo adulto',
    titulo: 'Você tem certeza?',
    mensagem: 'Ao ativar esta opção, conteúdos explícitos poderão aparecer na filmografia dos atores. As imagens desses títulos continuarão com um filtro de blur.',
    confirmar: 'Sim, permitir',
  })
  if (ok) config.mostrarConteudoAdulto = true
}
</script>

<template>
  <!-- ───────────────────────── o perfil ───────────────────────── -->
  <template v-if="!secao">
    <CabecalhoTela titulo="Perfil" :subtitulo="conta.conectadoGoogle ? 'sua conta e seus ajustes' : 'seus ajustes'" />

    <div class="pf">
      <CartaoPerfil @entrar="entrar" @editar="editandoPerfil = true" />

      <nav class="pf-lista d-grid gap-sx m-t-default" aria-label="Seções do perfil">
        <!-- a ordem é a de ORDEM_PERFIL (components/perfil/secoes.js), a mesma do menu do topo no PC -->
        <LinhaPerfil
          v-for="item in meusItens"
          :key="item.id"
          :titulo="item.titulo"
          :descricao="item.descricao"
          :para="item.para"
          :selo="seloDe(item.id)"
        >
          <template #icone><IconeSecao :nome="item.icone" /></template>
        </LinhaPerfil>

        <LinhaPerfil titulo="Reportar um problema" descricao="Algo estranho, dublagem errada ou uma ideia" @acionar="ui.abrirRelato()">
          <template #icone><IconeSecao nome="relatar" /></template>
        </LinhaPerfil>

        <LinhaPerfil v-if="conta.conectadoGoogle" titulo="Sair da conta" descricao="Seus dados continuam salvos na conta" perigo @acionar="sair">
          <template #icone><IconeSecao nome="sair" /></template>
        </LinhaPerfil>
      </nav>
    </div>
  </template>

  <!-- ──────────────────────── uma seção ───────────────────────── -->
  <template v-else>
    <div class="pf pf-voltar-linha">
      <!-- quem chegou pelo link de uma notificação não tem o Perfil no histórico: o chip
           abre o Perfil mesmo assim (ver BotaoVoltar) -->
      <BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" />
    </div>

    <CabecalhoTela :titulo="secao.titulo" :subtitulo="secao.subtitulo" />

    <div class="pf d-flex gap-sx">
      <template v-if="secao.id === 'conta'">
        <PerfilAjuste v-if="conta.conectadoGoogle" @editar="editandoPerfil = true" />
        <ContaGoogle />
        <TraktIntegracao />
        <LetterboxdImportar />
        <NetflixImportar />
      </template>

      <template v-else-if="secao.id === 'conteudo'">
        <Abas v-model="parte" :abas="PARTES" variante="capsula" rotulo="Conteúdo e Aparência" class="pf-partes" />
      </template>

      <template v-if="secao.id === 'conteudo' && parte === 'conteudo'">
        <FocoAjuste />
        <MeusStreamingsAjuste />
        <SecoesInicioAjuste />
        <AgendaAjuste />
        <RegiaoAjuste />
        <NaoMostrarAjuste />
        <CartaoAjuste
          titulo="Conteúdo adulto"
          :selo="config.mostrarConteudoAdulto ? 'Permitido' : 'Oculto'"
          :ligado="config.mostrarConteudoAdulto"
          descricao="Títulos marcados como adultos na filmografia de atores. Ficam ocultos por padrão."
        >
          <template #icone>
            <svg viewBox="0 0 24 24"><path d="M12 3 4 6v5c0 5 3.4 8.8 8 10 4.6-1.2 8-5 8-10V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
          </template>
          <template #acao>
            <Interruptor :model-value="config.mostrarConteudoAdulto" rotulo="Mostrar conteúdo adulto" @update:model-value="solicitarConteudoAdulto" />
          </template>
        </CartaoAjuste>
        <MinhasSugestoes v-if="podeSugerir" />
      </template>

      <AparenciaAjuste v-else-if="secao.id === 'conteudo' && parte === 'aparencia'" />

      <AvisosAjuste v-else-if="secao.id === 'avisos'" />

      <template v-else-if="secao.id === 'admin'">
        <CartaoAjuste
          titulo="Painel de administração"
          descricao="Importar dublagens, completar dubladores e convites do beta."
        >
          <template #icone><IconeSecao nome="admin" /></template>
          <template #acao>
            <RouterLink class="btn contorno smaller" :to="{ name: 'admin' }">Abrir</RouterLink>
          </template>
        </CartaoAjuste>
        <PlanosAdmin />
        <MatrizPlanos />
      </template>
    </div>
  </template>

  <ModalEditarPerfil :aberto="editandoPerfil" @fechar="editandoPerfil = false" />
</template>

<style scoped>
/* tudo do Perfil na mesma coluna */
.pf {
  width: min(700px, calc(100% - 32px));
  margin: 0 auto;
  flex-direction: column;
}
.pf-lista { margin-bottom: 24px; }

/* voltar: fica acima do título da seção, alinhado com a coluna (BotaoVoltar.vue) */
.pf-voltar-linha { margin-top: 24px; }
/* o cabeçalho da seção não precisa do respiro de topo: o voltar já está acima */
.pf-voltar-linha + :deep(.cabecalho) { padding-top: 8px; }

/* Conteúdo e Aparência: a cápsula das duas abas, sem o respiro de cima (o título já está logo acima) */
.pf .pf-partes { margin-block: 0 8px; }
</style>
