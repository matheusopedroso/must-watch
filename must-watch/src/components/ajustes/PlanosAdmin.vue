<script setup>
/*
 * Perfil → Administração → "Planos": define o plano de uma conta pelo e-mail.
 *
 * O plano é uma custom claim, escrita só pelo Admin SDK (functions/index.js → definirPlano).
 * Enquanto não houver cobrança, é daqui que sai Pro e Cinéfilo — para testar e para os
 * primeiros assinantes na mão. Quando entrar pagamento, o webhook chama a mesma function e
 * esta tela continua servindo para corrigir casos na unha.
 *
 * A claim entra no token da pessoa na próxima renovação (até uma hora) ou quando o app pedir
 * o token com força — por isso o aviso no fim.
 */
import { ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { PLANOS, nomeDoPlano } from '@/utils/planos'
import { useUiStore } from '@/stores/ui'
import CampoSelect from '@/components/campos/CampoSelect.vue'

const ui = useUiStore()
const email = ref('')
const plano = ref('pro')
const enviando = ref(false)
const erro = ref('')
const feito = ref('')

async function aplicar() {
  erro.value = ''
  feito.value = ''
  const alvo = email.value.trim()
  if (!alvo) { erro.value = 'Informe o e-mail da conta.'; return }

  enviando.value = true
  try {
    await chamarFuncaoFirebase('definirPlano', { email: alvo, plano: plano.value })
    feito.value = `${alvo} agora é ${nomeDoPlano(plano.value)}.`
    ui.avisar('Plano definido ✓')
    email.value = ''
  } catch (e) {
    erro.value = e?.message || 'Não deu para definir o plano.'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <CartaoAjuste
    titulo="Planos"
    selo="Admin"
    descricao="Define o plano de uma conta pelo e-mail. O plano é uma claim do Firebase Auth — não um campo que a pessoa possa escrever."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
    </template>

    <form class="formulario d-grid gap-sx" @submit.prevent="aplicar">
      <input
        v-model="email"
        type="email"
        class="campo p-sx radius-sx"
        placeholder="email@da.conta"
        aria-label="E-mail da conta"
        autocomplete="off"
        :disabled="enviando"
      />
      <div class="linha d-flex align-center gap-sx flex-wrap">
        <CampoSelect v-model="plano" class="escolha" classe-campo="p-sx radius-sx" rotulo="Plano" :opcoes="PLANOS" chave-valor="id" chave-rotulo="nome" :desativado="enviando" />
        <button type="submit" class="btn-secundario pequeno" :disabled="enviando">
          {{ enviando ? 'Definindo…' : 'Definir' }}
        </button>
      </div>
      <p v-if="erro" class="aj-erro" role="alert">{{ erro }}</p>
      <p v-else-if="feito" class="aj-nota">{{ feito }} A mudança entra no aparelho dela na próxima renovação do token (até uma hora) ou quando ela abrir Configurações → Conta e atualizar.</p>
      <p v-else class="aj-nota">Grátis tira a claim, em vez de gravar "gratis" — quem cancela não fica com lixo no token.</p>
    </form>
  </CartaoAjuste>
</template>

<style scoped>
.campo {
  width: 100%;
  min-height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 0.875rem;
}
.campo:focus-visible { outline: 2px solid var(--gold); outline-offset: 1px; }
.escolha { width: auto; min-width: 140px; background: var(--ink-2); cursor: pointer; }
.campo:disabled { opacity: 0.6; }
</style>
