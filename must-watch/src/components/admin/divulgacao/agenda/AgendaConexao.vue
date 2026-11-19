<script setup>
/*
 * Agenda → Conexão: a chave da API do Zernio (zernio.com → Settings → API Keys), a conta do TikTok
 * ligada lá e quem vê os posts (a privacidade: o TikTok exige que o admin escolha, sem padrão).
 * A chave vai para o servidor (admin/zernio, que só ele lê) e nunca volta para a tela.
 * Servidor: functions/agendaTikTok.js → zernioConfigurar.
 */
import { onMounted, ref } from 'vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import { configurarZernio } from '@/repositorios/agendaPosts'

const emit = defineEmits(['pronto'])
const estado = ref(null) // { conectado, contas, contaId, privacidades, privacidade, criador }
const chave = ref('')
const carregando = ref(true)
const salvando = ref(false)
const erro = ref('')
const aberta = ref(false)

async function chamar(dados = {}) {
  salvando.value = true
  erro.value = ''
  try {
    estado.value = await configurarZernio(dados)
    chave.value = ''
    emit('pronto', Boolean(estado.value?.conectado && estado.value.contaId && estado.value.privacidade), estado.value)
  } catch (e) {
    erro.value = e?.message || String(e)
  } finally {
    salvando.value = false
    carregando.value = false
  }
}
onMounted(() => chamar())

const pronto = () => estado.value?.conectado && estado.value.contaId && estado.value.privacidade
</script>

<template>
  <section class="cartao d-grid gap-default">
    <div class="d-flex flex-wrap align-center justify-between gap-sx">
      <h2 class="m-0">Conexão com o TikTok</h2>
      <button v-if="pronto() && !aberta" class="btn-link" type="button" @click="aberta = true">Mudar</button>
    </div>
    <Carregando v-if="carregando" texto="Conferindo a conexão com o Zernio…" />
    <template v-else>
      <p v-if="pronto() && !aberta" class="texto m-0">
        Publicando em <b>{{ estado.criador?.nome || estado.contas.find((c) => c.id === estado.contaId)?.nome }}</b>
        · {{ estado.privacidades.find((p) => p.valor === estado.privacidade)?.rotulo || estado.privacidade }}
      </p>
      <template v-else>
        <p class="texto m-0">
          O Zernio é o agendador aprovado pelo TikTok que publica no horário. Crie a conta em
          <a href="https://zernio.com" target="_blank" rel="noopener">zernio.com</a>, ligue o seu TikTok lá e cole a chave da API
          (Settings → API Keys). A chave fica no servidor; ela não volta para esta tela.
        </p>
        <form class="d-flex flex-wrap gap-sx" @submit.prevent="chamar({ chave })">
          <input v-model="chave" class="campo chave" type="password" autocomplete="off" :placeholder="estado?.conectado ? 'Chave guardada · cole outra para trocar' : 'Chave da API do Zernio'" />
          <button class="btn-principal" type="submit" :disabled="salvando || !chave.trim()" :aria-busy="salvando">{{ estado?.conectado ? 'Trocar a chave' : 'Conectar' }}</button>
        </form>
        <template v-if="estado?.conectado">
          <CaixaAviso v-if="!estado.contas.length" tipo="atencao" titulo="Nenhuma conta do TikTok no Zernio">
            Ligue o seu TikTok no painel do Zernio e toque em "Conferir de novo".
          </CaixaAviso>
          <div v-else class="d-grid gap-default campos">
            <label class="d-grid gap-sx">
              <span class="legenda txt-color-muted rotulo-caps">Conta do TikTok</span>
              <CampoSelect :model-value="estado.contaId" rotulo="Conta do TikTok" :opcoes="estado.contas.map((c) => ({ valor: c.id, rotulo: c.nome, complemento: c.usuario ? `@${c.usuario}` : '' }))" :desativado="salvando" @update:model-value="chamar({ contaId: $event })" />
            </label>
            <label v-if="estado.privacidades.length" class="d-grid gap-sx">
              <span class="legenda txt-color-muted rotulo-caps">Quem vê os posts</span>
              <CampoSelect :model-value="estado.privacidade" rotulo="Quem vê os posts" placeholder="Escolha (o TikTok pede)" :opcoes="estado.privacidades.map((p) => ({ valor: p.valor, rotulo: p.rotulo }))" :desativado="salvando" @update:model-value="chamar({ contaId: estado.contaId, privacidade: $event })" />
            </label>
          </div>
          <CaixaAviso v-if="estado.criador && !estado.criador.podePostar" tipo="atencao">O TikTok diz que esta conta não pode postar mais agora; tente mais tarde.</CaixaAviso>
          <div class="d-flex flex-wrap gap-sx">
            <button class="btn-secundario" type="button" :disabled="salvando" @click="chamar({ contaId: estado.contaId })">Conferir de novo</button>
            <button v-if="pronto()" class="btn-secundario" type="button" @click="aberta = false">Pronto</button>
          </div>
        </template>
      </template>
      <CaixaAviso v-if="erro" tipo="erro">{{ erro }}</CaixaAviso>
    </template>
  </section>
</template>

<style scoped>
.campos { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.chave { flex: 1 1 240px; min-width: 0; }
.texto a { color: var(--gold); text-decoration: underline; text-underline-offset: 3px; }
</style>
