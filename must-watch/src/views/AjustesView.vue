<script setup>
import { RouterLink } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { computed } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import InstalarApp from '@/components/InstalarApp.vue'
import MinhasSugestoes from '@/components/MinhasSugestoes.vue'
import MeusStreamingsAjuste from '@/components/MeusStreamingsAjuste.vue'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const config = useConfigStore()
const conta = useContaStore()
const ui = useUiStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// quem tem acesso ao beta e não é admin acompanha as próprias sugestões
const podeSugerir = computed(() => Boolean(conta.usuario?.acesso) && !ehAdmin.value && conta.usuario?.anonimo === false)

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
  <CabecalhoTela titulo="Ajustes" subtitulo="conta, sincronização e preferências" />

  <div class="aj">
    <section class="aj-grupo">
      <h2 class="aj-grupo-titulo">Conta e sincronização</h2>
      <ContaGoogle />
      <TraktIntegracao />
    </section>

    <section class="aj-grupo">
      <h2 class="aj-grupo-titulo">Conteúdo</h2>
      <MeusStreamingsAjuste />
      <CartaoAjuste
        titulo="Conteúdo adulto"
        :selo="config.mostrarConteudoAdulto ? 'Permitido' : 'Oculto'"
        :ligado="config.mostrarConteudoAdulto"
        descricao="Permitir títulos marcados como conteúdo adulto na filmografia de atores. Eles ficam ocultos por padrão."
      >
        <template #icone>
          <svg viewBox="0 0 24 24"><path d="M12 3 4 6v5c0 5 3.4 8.8 8 10 4.6-1.2 8-5 8-10V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>
        </template>

        <div class="aj-acoes">
          <button class="btn secondary radius-md medium full-width" type="button" @click="solicitarConteudoAdulto">
            {{ config.mostrarConteudoAdulto ? 'Ocultar conteúdo adulto' : 'Permitir conteúdo adulto' }}
          </button>
        </div>
      </CartaoAjuste>
      <MinhasSugestoes v-if="podeSugerir" />
    </section>

    <section v-if="ehAdmin" class="aj-grupo">
      <h2 class="aj-grupo-titulo">Administração</h2>
      <CartaoAjuste
        titulo="Painel de administração"
        descricao="Importar dublagens, completar dubladores e convites do beta."
      >
        <template #icone>
          <svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z"/></svg>
        </template>

        <div class="aj-acoes">
          <RouterLink class="btn secondary radius-md medium full-width" :to="{ name: 'admin' }">Abrir</RouterLink>
        </div>
      </CartaoAjuste>
    </section>

    <section class="aj-grupo">
      <h2 class="aj-grupo-titulo">Aplicativo</h2>
      <InstalarApp />
    </section>

    <p class="aj-rodape">
      Dados de filmes e séries: TMDB · Dublagem: <a href="https://dublagem.fandom.com" target="_blank" rel="noopener">Dublagem Wiki</a>
      (CC BY-SA, pode conter erros) · Histórico: Trakt
      <br /><RouterLink :to="{ name: 'sobre' }">Sobre o Must Watch e créditos</RouterLink>
    </p>
  </div>
</template>



<!--
  Estilos compartilhados pelos cartões de Ajustes (Conta, Trakt, Instalar...).
  Não são "scoped" para valerem dentro dos componentes filhos; o prefixo aj-
  evita conflito com o resto do app.
-->
<style scoped>
/* layout da tela; o cartão em si fica no CartaoAjuste.vue */
.aj {
  display: flex;
  flex-direction: column;
  gap: 32px;
  max-width: 640px;
  margin: 0 auto;
  padding: 4px 16px 0;
}
.aj-grupo {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.aj-grupo-titulo {
  margin: 0 4px 4px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
/* créditos no fim da tela */
.aj-rodape {
  margin: 0 0 24px;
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
