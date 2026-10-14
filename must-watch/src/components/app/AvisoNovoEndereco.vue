<script setup>
/*
 * Só no endereço antigo (mustwatch-app.web.app): o app mudou para mustwatch.com.br.
 * Cada endereço guarda as próprias coisas no navegador (a sessão, o acesso de quem entrou só
 * com o código, o app instalado, os avisos no celular). Por isso, sem empurrar ninguém:
 *   - com Google: é só abrir o novo e entrar com a mesma conta (tudo está na conta);
 *   - visitante (só o código): primeiro entrar com o Google AQUI, para o acesso ir junto.
 * "Agora não" esconde até a próxima vez que o app abrir. O endereço: utils/dominio.js.
 */
import { computed, ref } from 'vue'
import AvisoFlutuante from './AvisoFlutuante.vue'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { DOMINIO, noEnderecoOficial } from '@/utils/dominio'

const CHAVE = 'mustwatch:aviso-endereco-dispensado'
const conta = useContaStore()
const ui = useUiStore()

const dispensado = ref((() => { try { return Boolean(sessionStorage.getItem(CHAVE)) } catch { return false } })())
function dispensar() {
  dispensado.value = true
  try { sessionStorage.setItem(CHAVE, '1') } catch { /* sem armazenamento: some só agora */ }
}

// visitante com acesso: o acesso dele mora neste endereço; precisa do Google antes de ir
const precisaDoGoogle = computed(() => conta.verificada && conta.acesso && !conta.conectadoGoogle)
const instalado = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

const texto = computed(() => (precisaDoGoogle.value
  ? 'Antes de ir, entre com o Google aqui: o seu acesso ao beta está guardado só neste endereço e, com o Google, ele vai junto.'
  : `Abra lá e entre com a mesma conta Google: histórico, listas e vozes seguidas vão junto.${instalado ? ' Depois, instale de novo por lá e apague este ícone.' : ''}`))

const destino = computed(() => noEnderecoOficial(window.location))

async function entrar() {
  const ok = await conta.entrarGoogle()
  if (ok && conta.conectadoGoogle) ui.avisar('Conta Google conectada ✓ Agora é só abrir o novo endereço')
}
</script>

<template>
  <AvisoFlutuante :aberto="!dispensado" :titulo="`O Must Watch agora é ${DOMINIO}`" :texto="texto">
    <template #acoes>
      <button class="agora-nao" type="button" @click="dispensar">Agora não</button>
      <button v-if="precisaDoGoogle" class="btn primary radius-md smaller" type="button" :disabled="conta.carregando" @click="entrar">
        {{ conta.carregando ? 'Abrindo Google…' : 'Entrar com Google' }}
      </button>
      <a v-else class="btn primary radius-md smaller" :href="destino">Ir para o novo endereço</a>
    </template>
  </AvisoFlutuante>
</template>
