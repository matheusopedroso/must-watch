<script setup>
/*
 * Divulgação → Contatos → "Hoje": o que fazer agora — quem pede follow-up, quem respondeu e ainda
 * não tem convite, e os próximos da fila "Começar por aqui" (os com página ligada primeiro). Tocar
 * num nome abre o gerador de mensagem dele (o modelo da etapa já vem marcado). Regras:
 * agendaDoDia em utils/contatosDivulgacao.js; sem leitura nenhuma (usa a lista já carregada).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed } from 'vue'
import { agendaDoDia, diasDesde } from '@/utils/contatosDivulgacao'

const props = defineProps({
  contatos: { type: Array, required: true },
})
const emit = defineEmits(['escrever'])

const agenda = computed(() => agendaDoDia(props.contatos))
const GRUPOS = [
  { id: 'followup', titulo: 'Mandar o follow-up', detalhe: (c) => `sem resposta há ${diasDesde(c.contatoEm)} dias` },
  { id: 'convite', titulo: 'Mandar o convite', detalhe: () => 'respondeu' },
  { id: 'comecar', titulo: 'Abordar', detalhe: (c) => (c.pessoaId ? 'página ligada' : 'sem página ligada') },
]
const grupos = computed(() => GRUPOS.map((g) => ({ ...g, itens: agenda.value[g.id] })).filter((g) => g.itens.length))
</script>

<template>
  <section class="cartao hoje">
    <div class="d-flex flex-wrap align-center gap-sx m-b-default">
      <h2 class="m-0">Hoje</h2>
      <span v-if="agenda.total" class="selo">{{ agenda.total }} {{ agenda.total === 1 ? 'coisa' : 'coisas' }} para fazer</span>
    </div>
    <EstadoVazio v-if="!agenda.total" compacto><template #texto>Nada pendente: ninguém esperando follow-up nem convite, e a fila "Começar por aqui" já foi abordada.</template></EstadoVazio>
    <div v-else class="grupos d-grid gap-default">
      <div v-for="g in grupos" :key="g.id" class="d-grid gap-sx">
        <span class="rotulo">{{ g.titulo }} ({{ g.itens.length }})</span>
        <div class="d-flex flex-wrap gap-sx">
          <button v-for="c in g.itens" :key="c.id" class="pessoa d-grid" type="button" :title="`Escrever para ${c.nome}`" @click="emit('escrever', c)">
            <strong>{{ c.nome }}</strong>
            <small>{{ g.detalhe(c) }}</small>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hoje h2 { margin: 0; }
.grupos { grid-template-columns: minmax(0, 1fr); }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.pessoa {
  gap: 4px; padding: 8px 16px; border-radius: var(--raio); border: 1px solid rgba(var(--cream-rgb), 0.12); background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream); font: inherit; text-align: left; cursor: pointer;
}
.pessoa:hover, .pessoa:focus-visible { border-color: var(--gold); outline: none; }
.pessoa strong { font-size: 0.8125rem; }
.pessoa small { color: var(--muted); font-size: var(--texto-min); }
</style>
