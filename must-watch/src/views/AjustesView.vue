<script setup>
/*
 * Ajustes em abas por tipo — Conta (Google, Trakt) · Conteúdo (streamings, seções da Início, adulto, sugestões) ·
 * Avisos (episódio novo, estreias; o Perfil abre aqui quando há novidade) · App (instalar) · Admin. Os cartões ficam um embaixo do outro (CartaoAjuste.vue).
 * A aba fica na URL (?aba=conteudo): voltar reabre a mesma e o chip de streamings leva direto
 * para /ajustes?aba=conteudo&abrir=streamings.
 */
import { RouterLink } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { computed } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import InstalarApp from '@/components/InstalarApp.vue'
import MinhasSugestoes from '@/components/MinhasSugestoes.vue'
import MeusStreamingsAjuste from '@/components/MeusStreamingsAjuste.vue'
import AvisosAjuste from '@/components/AvisosAjuste.vue'
import SecoesInicioAjuste from '@/components/SecoesInicioAjuste.vue'
import Interruptor from '@/components/Interruptor.vue'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

const config = useConfigStore()
const conta = useContaStore()
const ui = useUiStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso ao beta e não é admin acompanha as próprias sugestões
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)

const ABAS = computed(() => [
  { id: 'conta', rotulo: 'Conta' },
  { id: 'conteudo', rotulo: 'Conteúdo' },
  { id: 'avisos', rotulo: 'Avisos' },
  { id: 'app', rotulo: 'App' },
  ...(ehAdmin.value ? [{ id: 'admin', rotulo: 'Admin' }] : []),
])
const aba = useAbaNaUrl({ validas: ['conta', 'conteudo', 'avisos', 'app', 'admin'], padrao: 'conta' })
// ?aba=admin sem ser admin cai na primeira aba
const abaAtual = computed(() => (ABAS.value.some((a) => a.id === aba.value) ? aba.value : 'conta'))
const SUBTITULOS = {
  conta: 'login e sincronização',
  conteudo: 'o que aparece para você',
  avisos: 'episódios novos e estreias',
  app: 'instalação e créditos',
  admin: 'ferramentas de administração',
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
  <CabecalhoTela titulo="Ajustes" :subtitulo="SUBTITULOS[abaAtual]" />

  <nav v-indicador class="abas-pagina aj-abas" role="tablist" aria-label="Seções dos ajustes">
    <button
      v-for="a in ABAS"
      :key="a.id"
      type="button"
      role="tab"
      :class="{ ativa: abaAtual === a.id }"
      :aria-selected="abaAtual === a.id"
      @click="aba = a.id"
    >
      {{ a.rotulo }}
    </button>
  </nav>

  <!-- um cartão embaixo do outro, cada um com a ação compacta à direita (CartaoAjuste.vue) -->
  <div class="aj" role="tabpanel">
    <template v-if="abaAtual === 'conta'">
      <ContaGoogle />
      <TraktIntegracao />
    </template>

    <template v-else-if="abaAtual === 'conteudo'">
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

    <AvisosAjuste v-else-if="abaAtual === 'avisos'" />

    <template v-else-if="abaAtual === 'app'">
      <InstalarApp />
      <p class="aj-rodape">
        Dados de filmes e séries: TMDB · Dublagem: <a href="https://dublagem.fandom.com" target="_blank" rel="noopener">Dublagem Wiki</a>
        (CC BY-SA, pode conter erros) · Histórico: Trakt
        <br /><RouterLink :to="{ name: 'sobre' }">Sobre o Must Watch e créditos</RouterLink>
      </p>
    </template>

    <template v-else-if="abaAtual === 'admin'">
      <CartaoAjuste
        titulo="Painel de administração"
        descricao="Importar dublagens, completar dubladores e convites do beta."
      >
        <template #icone>
          <svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" /></svg>
        </template>
        <template #acao>
          <RouterLink class="btn contorno smaller" :to="{ name: 'admin' }">Abrir</RouterLink>
        </template>
      </CartaoAjuste>
    </template>
  </div>
</template>



<style scoped>
/* abas e cartões na mesma coluna */
.aj-abas,
.aj {
  width: min(700px, calc(100% - 32px));
}
/* o .abas-pagina é preso abaixo da barra do título nas páginas de obra; aqui não há barra */
.aj-abas {
  position: relative;
  top: auto;
  margin: 0 auto 24px;
}
.aj {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 auto;
}
/* créditos no fim da aba App */
.aj-rodape {
  margin: 16px 0 24px;
  padding: 0 8px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  line-height: 1.6;
  text-align: center;
}
.aj-rodape a {
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.aj-rodape a:hover {
  color: var(--gold);
}
</style>
