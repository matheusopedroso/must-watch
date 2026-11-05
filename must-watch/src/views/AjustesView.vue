<script setup>
/*
 * Perfil (/ajustes). Duas telas no mesmo endereço:
 *
 *   sem ?aba   → o perfil (components/perfil/PainelPerfil.vue): banner, números, faixas e atalhos
 *   com ?aba=x → Configurações, aberta na aba x
 *
 * Configurações é UMA tela no padrão das outras (TopoPagina: "‹ Perfil", o título e as abas à
 * direita), na largura da Início: Conta · Importar · Conteúdo · Aparência · Notificações · Ajuda
 * (· Admin). As abas e a ordem vêm de components/perfil/secoes.js. Trocar de aba troca o ?aba
 * (replace: o voltar sai de Configurações, não passa por cada aba).
 * Os endereços antigos continuam valendo: ?aba=avisos é o que as notificações já enviadas abrem,
 * ?aba=conteudo&abrir=streamings é o atalho do chip de streamings, ?aba=conteudo&parte=aparencia
 * abre a Aparência e ?aba=conta&editar=1 (menu da foto) abre "Editar perfil".
 */
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ConectarApps from '@/components/ajustes/ConectarApps.vue'
import BaixarDados from '@/components/ajustes/BaixarDados.vue'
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
import IconeSecao from '@/components/perfil/IconeSecao.vue'
import PainelPerfil from '@/components/perfil/PainelPerfil.vue'
import { abasDeConfiguracao, secaoDaUrl } from '@/components/perfil/secoes'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useAvisosStore } from '@/stores/avisos'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { usePlano } from '@/composables/usePlano'
import { nomeDoPlano } from '@/utils/planos'
import { EMAIL_CONTATO, mailtoContato } from '@/utils/dominio'

const route = useRoute()
const router = useRouter()
const config = useConfigStore()
const conta = useContaStore()
const ui = useUiStore()
const avisos = useAvisosStore()
const acompanhamento = useAcompanhamentoStore()
const plano = usePlano()
avisos.iniciar()

const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso ao beta e não é admin acompanha as próprias sugestões
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)

/* a aba aberta, ou null (= o perfil). ?aba desconhecida, ou de admin sem ser admin, cai no perfil */
const secao = computed(() => secaoDaUrl(route.query, ehAdmin.value))
const abas = computed(() => abasDeConfiguracao(ehAdmin.value).map((s) => ({
  id: s.id,
  rotulo: s.titulo,
  total: s.id === 'avisos' && avisos.naoVistos.length ? avisos.naoVistos.length : undefined,
})))
const aba = computed({
  get: () => secao.value?.id || '',
  // só o ?aba: o resto (?abrir, ?trakt, ?parte…) é de quem chegou, não da aba nova
  set: (id) => router.replace({ name: 'ajustes', query: { aba: id } }),
})

const nomeDoMeuPlano = computed(() => (plano.versao.value, plano.plano.value ? nomeDoPlano(plano.plano.value) : '')) // vazio enquanto a conta carrega
const totalVozes = computed(() => acompanhamento.listaDubladoresSeguidos().length)

/* "Editar perfil" do menu da foto: ?aba=conta&editar=1 abre o modal (e o ?editar sai do endereço) */
const editandoPerfil = ref(false)
watch(() => route.query.editar, (editar) => {
  if (!editar) return
  if (conta.conectadoGoogle) editandoPerfil.value = true
  const { editar: _fora, ...resto } = route.query
  router.replace({ query: resto })
}, { immediate: true })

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
  <PainelPerfil v-if="!secao" @entrar="entrar" @editar="editandoPerfil = true" />

  <!-- ─────────────────────── Configurações ────────────────────── -->
  <template v-else>
    <TopoPagina titulo="Configurações" :descricao="secao.descricao">
      <template #voltar><BotaoVoltar :para="{ name: 'ajustes' }" rotulo="Perfil" /></template>
      <template #direita><Abas v-model="aba" :abas="abas" rotulo="Configurações" direita /></template>
    </TopoPagina>

    <div class="config" :class="`config-${secao.layout}`">
      <!-- a seção aberta como título (os cartões são h3): só para o leitor de tela, as abas já mostram -->
      <h2 class="so-leitor">{{ secao.titulo }}</h2>
      <template v-if="secao.id === 'conta'">
        <PerfilAjuste v-if="conta.conectadoGoogle" @editar="editandoPerfil = true" />
        <ContaGoogle />
        <CartaoAjuste titulo="Seu plano" :selo="nomeDoMeuPlano" ligado descricao="O que está liberado para você. Os planos pagos chegam em breve.">
          <template #icone><IconeSecao nome="plano" /></template>
          <template v-if="ehAdmin" #acao>
            <RouterLink class="btn-secundario pequeno" :to="{ name: 'planos' }">Ver planos</RouterLink>
          </template>
        </CartaoAjuste>
        <BaixarDados />
      </template>

      <template v-else-if="secao.id === 'importar'">
        <LetterboxdImportar />
        <NetflixImportar />
      </template>

      <template v-else-if="secao.id === 'conectar'">
        <TraktIntegracao />
        <ConectarApps />
      </template>

      <template v-else-if="secao.id === 'conteudo'">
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
            <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M12 3 4 6v5c0 5 3.4 8.8 8 10 4.6-1.2 8-5 8-10V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
          </template>
          <template #acao>
            <Interruptor :model-value="config.mostrarConteudoAdulto" rotulo="Mostrar conteúdo adulto" @update:model-value="solicitarConteudoAdulto" />
          </template>
        </CartaoAjuste>
      </template>

      <AparenciaAjuste v-else-if="secao.id === 'aparencia'" />

      <template v-else-if="secao.id === 'avisos'">
        <CartaoAjuste titulo="Vozes que você segue" :selo="totalVozes ? String(totalVozes) : ''" descricao="Título novo com a voz de quem você segue vira aviso aqui.">
          <template #icone><IconeSecao nome="vozes" /></template>
          <template #acao>
            <RouterLink class="btn-secundario pequeno" :to="{ name: 'vozes' }">Ver vozes</RouterLink>
          </template>
        </CartaoAjuste>
        <AvisosAjuste />
      </template>

      <template v-else-if="secao.id === 'ajuda'">
        <CartaoAjuste titulo="Reportar um problema" descricao="Algo estranho, uma dublagem errada ou uma ideia: tudo ajuda nesta fase de testes.">
          <template #icone><IconeSecao nome="relatar" /></template>
          <template #acao>
            <button class="btn-secundario pequeno" type="button" @click="ui.abrirRelato()">Reportar</button>
          </template>
        </CartaoAjuste>
        <MinhasSugestoes v-if="podeSugerir" />
        <CartaoAjuste titulo="Sobre o Must Watch" descricao="Versão, créditos e de onde vêm os dados.">
          <template #icone><IconeSecao nome="sobre" /></template>
          <template #acao>
            <RouterLink class="btn-secundario pequeno" :to="{ name: 'sobre' }">Abrir</RouterLink>
          </template>
        </CartaoAjuste>
        <CartaoAjuste titulo="Contato" :descricao="EMAIL_CONTATO">
          <template #icone><IconeSecao nome="ajuda" /></template>
          <template #acao>
            <a class="btn-secundario pequeno" :href="mailtoContato('Contato pelo app')">Escrever</a>
          </template>
        </CartaoAjuste>
      </template>

      <template v-else-if="secao.id === 'admin'">
        <CartaoAjuste titulo="Painel de administração" descricao="Importar dublagens, completar dubladores e convites do beta.">
          <template #icone><IconeSecao nome="admin" /></template>
          <template #acao>
            <RouterLink class="btn-secundario pequeno" :to="{ name: 'admin' }">Abrir</RouterLink>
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
/* Configurações na largura do conteúdo (como a Início) */
.config {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
/* colunas: os cartões fluem em 2 colunas no computador, sem buraco entre alturas diferentes */
@media (min-width: 1100px) {
  .config-colunas { display: block; columns: 2; column-gap: 16px; }
  .config-colunas > * { break-inside: avoid; margin-bottom: 16px; }
}
/* lista: o feed de avisos numa coluna de leitura */
.config-lista > * { width: 100%; max-width: 880px; }
</style>
