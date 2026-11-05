<script setup>
/*
 * Divulgação → Contatos: uma lista de dubladores do app que ainda não são contato, com o botão de
 * adicionar (já com a página ligada). Quem usa:
 *   SugestoesContatos.vue   os com mais títulos ("Adicionar", e "dispensar")
 *   ContatosDivulgacao.vue  os que batem com a busca ("Adicionar e escrever": abre a mensagem)
 * Emite adicionar(dublador) e dispensar(dublador).
 */
defineProps({
  vozes: { type: Array, required: true }, // [{ id, nome, obras, titulos? }] (indices/dubladoresBusca)
  ocupado: { type: [String, null], default: null },
  acao: { type: String, default: 'Adicionar' },
  dispensavel: { type: Boolean, default: false },
})
const emit = defineEmits(['adicionar', 'dispensar'])
</script>

<template>
  <ul class="vozes-app d-grid gap-sx lista-limpa">
    <li v-for="d in vozes" :key="d.id" class="voz-app d-flex flex-wrap align-center gap-sx p-default">
      <div class="info d-grid">
        <strong>{{ d.nome }}</strong>
        <small>{{ d.obras || 0 }} títulos<template v-if="d.titulos?.length"> · {{ d.titulos.slice(0, 3).join(', ') }}</template></small>
      </div>
      <div class="d-flex align-center gap-sx m-l-auto">
        <button v-if="dispensavel" class="link" type="button" @click="emit('dispensar', d)">dispensar</button>
        <button class="btn-secundario" type="button" :disabled="ocupado === `sugestao-${d.id}`" @click="emit('adicionar', d)">
          {{ ocupado === `sugestao-${d.id}` ? 'Adicionando…' : acao }}
        </button>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.voz-app { border-radius: var(--raio); border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); }
.info { min-width: 0; flex: 1 1 240px; gap: 4px; }
.info strong { font-size: 0.875rem; }
.info small { color: var(--muted); font-size: var(--texto-min); overflow-wrap: anywhere; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: var(--texto-min); text-decoration: underline; cursor: pointer; }
</style>
