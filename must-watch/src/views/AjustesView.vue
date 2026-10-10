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
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import InstalarApp from '@/components/InstalarApp.vue'
import MinhasSugestoes from '@/components/MinhasSugestoes.vue'
import MeusStreamingsAjuste from '@/components/MeusStreamingsAjuste.vue'
import AvisosAjuste from '@/components/AvisosAjuste.vue'
import SecoesInicioAjuste from '@/components/SecoesInicioAjuste.vue'
import Interruptor from '@/components/Interruptor.vue'
import CartaoPerfil from '@/components/perfil/CartaoPerfil.vue'
import LinhaPerfil from '@/components/perfil/LinhaPerfil.vue'
import IconeSecao from '@/components/perfil/IconeSecao.vue'
import { secaoPorId, secoesDe } from '@/components/perfil/secoes'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useAvisosStore } from '@/stores/avisos'
import { useUiStore } from '@/stores/ui'
import { useSairDaConta } from '@/composables/useSairDaConta'

const route = useRoute()
const config = useConfigStore()
const conta = useContaStore()
const ui = useUiStore()
const avisos = useAvisosStore()
avisos.iniciar()

const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso ao beta e não é admin acompanha as próprias sugestões
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)

const minhasSecoes = computed(() => secoesDe(ehAdmin.value))
/* a seção aberta, ou null (= o perfil). ?aba desconhecida, ou de admin sem ser admin, cai no perfil */
const secao = computed(() => {
  const id = typeof route.query.aba === 'string' ? route.query.aba : ''
  const achada = secaoPorId(id)
  return achada && (!achada.soAdmin || ehAdmin.value) ? achada : null
})

const naoVistos = computed(() => avisos.naoVistos.length)
const seloDaSecao = (id) => (id === 'avisos' && naoVistos.value
  ? `${naoVistos.value} ${naoVistos.value === 1 ? 'novo' : 'novos'}`
  : '')

const paraSecao = (id) => ({ name: 'ajustes', query: { aba: id } })

const sair = useSairDaConta()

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
      <CartaoPerfil @entrar="entrar" />

      <nav class="pf-lista d-grid gap-sx m-t-default" aria-label="Seções do perfil">
        <LinhaPerfil
          v-for="s in minhasSecoes"
          :key="s.id"
          :titulo="s.titulo"
          :descricao="s.descricao"
          :para="paraSecao(s.id)"
          :selo="seloDaSecao(s.id)"
        >
          <template #icone><IconeSecao :nome="s.icone" /></template>
        </LinhaPerfil>

        <LinhaPerfil titulo="Sobre o Must Watch" descricao="Versão, créditos e de onde vêm os dados" :para="{ name: 'sobre' }">
          <template #icone><IconeSecao nome="sobre" /></template>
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
      <RouterLink class="pf-voltar d-inline-flex align-center gap-sx radius-md" :to="{ name: 'ajustes' }">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
        Perfil
      </RouterLink>
    </div>

    <CabecalhoTela :titulo="secao.titulo" :subtitulo="secao.subtitulo" />

    <div class="pf d-flex gap-sx">
      <template v-if="secao.id === 'conta'">
        <ContaGoogle />
        <TraktIntegracao />
      </template>

      <template v-else-if="secao.id === 'conteudo'">
        <MeusStreamingsAjuste />
        <SecoesInicioAjuste />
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

      <AvisosAjuste v-else-if="secao.id === 'avisos'" />

      <template v-else-if="secao.id === 'app'">
        <InstalarApp />
        <p class="pf-rodape">
          Dados de filmes e séries: TMDB · Dublagem: <a href="https://dublagem.fandom.com" target="_blank" rel="noopener">Dublagem Wiki</a>
          (CC BY-SA, pode conter erros) · Histórico: Trakt
          <br /><RouterLink :to="{ name: 'sobre' }">Sobre o Must Watch e créditos</RouterLink>
        </p>
      </template>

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
      </template>
    </div>
  </template>
</template>

<style scoped>
/* tudo do Perfil na mesma coluna */
.pf {
  width: min(700px, calc(100% - 32px));
  margin: 0 auto;
  flex-direction: column;
}
.pf-lista { margin-bottom: 24px; }

/* voltar: fica acima do título da seção, alinhado com a coluna */
.pf-voltar-linha { margin-top: 24px; }
.pf-voltar {
  padding: 8px 16px 8px 8px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.04);
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  text-decoration: none;
}
.pf-voltar:hover { border-color: rgba(232, 184, 75, 0.35); color: var(--gold); }
.pf-voltar svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* o cabeçalho da seção não precisa do respiro de topo: o voltar já está acima */
.pf-voltar-linha + :deep(.cabecalho) { padding-top: 8px; }

/* créditos no fim da seção App */
.pf-rodape {
  margin: 16px 0 24px;
  padding: 0 8px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  line-height: 1.6;
  text-align: center;
}
.pf-rodape a {
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.pf-rodape a:hover { color: var(--gold); }
</style>
