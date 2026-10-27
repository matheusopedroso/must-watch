<script setup>
/* Perfil → Conteúdo → "Agenda da semana": o resumo dos sete dias e o botão que abre o editor. */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import ModalAgenda from '@/components/ajustes/ModalAgenda.vue'
import { useConfigStore } from '@/stores/config'
import { agendaAplicada, ehPadrao, nomeDoDia, quantosTrocados } from '@/utils/agenda'
import { usePlano } from '@/composables/usePlano'
import SeloPlano from '@/components/SeloPlano.vue'

const config = useConfigStore()
const aberto = ref(false)
const plano = usePlano()
const liberado = computed(() => plano.pode('agenda'))
const hoje = new Date().getDay()

// a tira mostra a agenda que VALE (sem plano, a padrão); o editor mexe na guardada
const agenda = computed(() => agendaAplicada(config.agenda, plano.plano.value))
const padrao = computed(() => ehPadrao(agenda.value))
const trocados = computed(() => quantosTrocados(agenda.value))
const generoDeHoje = computed(() => agenda.value[hoje]?.nome || '')
</script>

<template>
  <CartaoAjuste
    titulo="Agenda da semana"
    :selo="padrao ? 'Padrão' : `${trocados} ${trocados === 1 ? 'dia trocado' : 'dias trocados'}`"
    :ligado="!padrao"
    :descricao="generoDeHoje ? `O gênero de cada dia na Sessão do dia. Hoje é dia de ${generoDeHoje}.` : 'O gênero de cada dia na Sessão do dia.'"
  >
    <template #icone>
      <svg class="traco" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
    </template>
    <template #acao>
      <button
        v-if="liberado"
        type="button"
        class="btn contorno smaller"
        @click="aberto = true"
      >Organizar</button>
      <SeloPlano v-else recurso="agenda" />
    </template>

    <ul class="semana d-flex flex-wrap gap-sx">
      <li
        v-for="(d, i) in agenda"
        :key="d.dia"
        class="dia radius-sx p-sx"
        :class="{ hoje: i === hoje }"
        :title="`${nomeDoDia(d.dia)}: ${d.nome}`"
      >
        <small>{{ d.dia }}</small>
        <strong>{{ d.nome }}</strong>
      </li>
    </ul>
  </CartaoAjuste>

  <ModalAgenda v-if="liberado" :aberto="aberto" @fechar="aberto = false" />
</template>

<style scoped>
.semana { list-style: none; margin: 0; padding: 0; }
.dia {
  flex: 1 1 110px;
  display: grid;
  gap: 4px;
  min-width: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.025);
}
.dia.hoje { border-color: rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.07); }
.dia small {
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.dia.hoje small { color: var(--gold); }
.dia strong {
  font-size: 12px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
