<script setup>
/*
 * "Plano pago — em breve": abre quando alguém toca num recurso que o plano dela não libera
 * (ui.pedirPlano('<recurso>'), com o id de utils/planos.js). Diz o que o recurso faz, qual plano
 * libera e que os planos ainda estão chegando. Montado no App.vue no primeiro uso.
 *
 * Quando a assinatura existir, é aqui que entra o botão de assinar: as telas que chamam
 * ui.pedirPlano não precisam mudar.
 * "Ver os planos" leva a /planos já apontando o recurso (?recurso=, que a página destaca). A página
 * ainda é só do admin (router: meta.admin): quando abrir ao público, é só tirar o `ehAdmin` daqui.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { usePlano } from '@/composables/usePlano'
import { RECURSOS, nomeDoPlano } from '@/utils/planos'

const ui = useUiStore()
const conta = useContaStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const { exige } = usePlano()

const recurso = computed(() => RECURSOS[ui.planoPedido] || null)
/* null = desligado em todos os planos: fala só "Pro", que é o nome que a pessoa vai ver primeiro */
const plano = computed(() => nomeDoPlano(exige(ui.planoPedido) || 'pro'))
</script>

<template>
  <ModalBase :aberto="Boolean(ui.planoPedido)" :camada="320" :rotulo="`Must Watch ${plano}`" largura="400px" @fechar="ui.fecharPlano()">
    <div class="d-flex d-flex-col align-center gap-default txt-align-center p-t-default">
      <span class="cadeado flex-center radius-full" aria-hidden="true">
        <IconeApp nome="cadeado" />
      </span>

      <h2 class="titulo m-0">Must Watch {{ plano }}</h2>

      <p class="m-0 txt-color-muted">
        <template v-if="recurso">{{ recurso.chamada }} Libere <strong>{{ recurso.nome.toLowerCase() }}</strong> com o plano {{ plano }}.</template>
        <template v-else>Este recurso faz parte do plano {{ plano }}.</template>
      </p>

      <span class="em-breve radius-pilula p-bl-sx p-i-default">Em breve</span>
      <p class="m-0 nota txt-color-muted">Os planos ainda estão sendo preparados. Por enquanto, o app segue todo liberado no resto.</p>

      <div class="acoes d-grid gap-sx w-full m-t-sx">
        <RouterLink
          v-if="ehAdmin"
          class="btn contorno radius-md medium w-full"
          :to="{ name: 'planos', query: ui.planoPedido ? { recurso: ui.planoPedido } : {} }"
          @click="ui.fecharPlano()"
        >Ver os planos</RouterLink>
        <button class="btn primary radius-md medium w-full" type="button" @click="ui.fecharPlano()">Entendi</button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.cadeado {
  width: 72px;
  height: 72px;
  background: rgba(var(--gold-rgb), 0.16);
  color: var(--gold);
  box-shadow: 0 0 0 8px rgba(var(--gold-rgb), 0.06);
}
.cadeado :deep(svg) { width: 32px; height: 32px; }
.titulo { font-family: var(--display); font-size: 24px; line-height: 1.15; }
p { font-size: 14px; line-height: 1.55; }
.nota { font-size: 12px; }
.em-breve {
  border: 1px solid rgba(var(--gold-rgb), 0.5);
  background: rgba(var(--gold-rgb), 0.12);
  color: var(--gold);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
</style>
