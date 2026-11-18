<script setup>
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import ModalBase from './ModalBase.vue'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'

const ui = useUiStore()
const conta = useContaStore()

const aberto = computed(() => ui.loginObrigatorio)
const tituloAcao = computed(() => {
  switch (ui.loginAcao?.tipo) {
    case 'lista': return 'criar ou salvar listas'
    case 'avaliar': return 'avaliar títulos'
    case 'visto': return 'marcar títulos como vistos'
    case 'seguir': return 'seguir vozes'
    case 'acompanhar': return 'acompanhar séries'
    case 'queroVer': return 'guardar o que quer ver'
    default: return 'usar esta funcionalidade'
  }
})

async function entrar() {
  const ok = await conta.entrarGoogle()
  if (!ok) return
  ui.executarAcaoAposLogin()
}

function fechar() {
  ui.fecharLoginObrigatorio()
}
// fica no App (vale para qualquer tela): trocou de página, o pedido de login era da anterior
const route = useRoute()
// sem acesso ao beta (página aberta): em vez do Google, o convite — e volta para esta página
const visitante = computed(() => Boolean(ui.loginAcao?.visitante))
const volta = computed(() => route.fullPath)
watch(() => route.path, () => { if (ui.loginObrigatorio) fechar() })
</script>

<template>
  <ModalBase
    :aberto="aberto"
    :camada="500"
    rotulo="Login necessário"
    @fechar="fechar"
  >
    <div v-if="visitante" class="login-conteudo">
      <span class="section-kicker">Beta fechado</span>
      <h2>Entre no beta para {{ tituloAcao }}</h2>
      <p>
        O Must Watch está em beta fechado. Peça um convite ou use o seu código para guardar listas,
        avaliações e tudo o que você já viu.
      </p>
      <RouterLink class="entrar d-flex align-center justify-center" :to="{ name: 'entrar', query: { lista: '1', volta } }">Pedir convite</RouterLink>
      <RouterLink class="cancelar" :to="{ name: 'entrar', query: { volta } }">Já tenho convite</RouterLink>
      <button class="cancelar" type="button" @click="fechar">Agora não</button>
    </div>
    <div v-else class="login-conteudo">
      <span class="section-kicker">Conta necessária</span>
      <h2>Entre para {{ tituloAcao }}</h2>
      <p>
        O login é importante para salvar seus dados na sua conta e manter suas listas,
        avaliações e histórico associados a você.
      </p>
      <p class="trakt">
        <strong>Dica:</strong> depois do login, recomendamos conectar o <b>Trakt</b> em Ajustes
        para manter seu histórico sincronizado entre serviços e dispositivos.
      </p>
      <button class="entrar" type="button" :disabled="conta.carregando" @click="entrar">
        {{ conta.carregando ? 'Entrando…' : 'Entrar com Google' }}
      </button>
      <button class="cancelar" type="button" @click="fechar">Agora não</button>
      <CaixaAviso v-if="conta.erro" class="m-t-default" tipo="erro">{{ conta.erro }}</CaixaAviso>
    </div>
  </ModalBase>
</template>

<style scoped>
.login-conteudo {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16px;
}
.login-conteudo h2 {
  margin: 0;
  font-family: var(--display);
  font-size: 1.5rem;
  line-height: 1.2;
}
.login-conteudo p {
  max-width: 480px;
  margin: 0;
  color: var(--muted);
  font-size: 0.875rem;
  line-height: 1.6;
}
.login-conteudo .trakt {
  padding: 16px;
  background: rgba(var(--cream-rgb), 0.04);
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  border-radius: 8px;
}
.trakt strong,
.trakt b {
  color: var(--cream);
}
.entrar {
  width: 100%;
  min-height: 48px;
  padding: 0 24px;
  border: 0;
  border-radius: 999px;
  background: var(--gold);
  color: var(--sobre-destaque);
  font-family: var(--ui);
  font-size: 0.875rem;
  font-weight: 700;
  cursor: pointer;
}
.entrar:disabled {
  opacity: 0.65;
  cursor: wait;
}
.entrar { text-decoration: none; }
.cancelar {
  text-decoration: none;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.875rem;
  cursor: pointer;
}

.msg-erro {
  color: var(--erro) !important;
}
</style>
