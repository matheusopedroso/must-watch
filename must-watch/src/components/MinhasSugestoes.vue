<script setup>
/*
 * Ajustes → Minhas sugestões: o que o usuário sugeriu e se foi aceito ou recusado.
 * Carrega só quando ele abre (1 consulta, até 50 sugestões).
 */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { listarMinhasSugestoesFirebase } from '@/services/firebase'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const itens = ref(null) // null = ainda não abriu
const carregando = ref(false)

const ROTULO_STATUS = { pendente: 'Em análise', aceita: 'Aceita', recusada: 'Recusada' }
const resumo = computed(() => {
  if (!itens.value) return ''
  const aceitas = itens.value.filter((s) => s.status === 'aceita').length
  return `${itens.value.length} ${itens.value.length === 1 ? 'sugestão' : 'sugestões'} · ${aceitas} ${aceitas === 1 ? 'aceita' : 'aceitas'}`
})

async function abrir() {
  if (carregando.value) return
  carregando.value = true
  try {
    itens.value = await listarMinhasSugestoesFirebase()
  } catch {
    ui.avisar('Não foi possível carregar suas sugestões')
  } finally {
    carregando.value = false
  }
}

const proposta = (s) => (s.tipo === 'estudio'
  ? `${s.dublador?.nome} → estúdio ${s.estudio}`
  : `${s.dublador?.nome}${s.estudio ? ` (${s.estudio})` : ''}`)
</script>

<template>
  <CartaoAjuste
    titulo="Minhas sugestões"
    :selo="resumo"
    descricao="Dubladores e estúdios que você sugeriu e o resultado da revisão."
  >
    <template #icone>
      <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
    </template>

    <div v-if="!itens" class="aj-acoes">
      <button class="btn secondary radius-md medium full-width" type="button" :disabled="carregando" @click="abrir">
        {{ carregando ? 'Carregando…' : 'Ver minhas sugestões' }}
      </button>
    </div>
    <p v-else-if="!itens.length" class="vazio">Você ainda não enviou sugestões. Use o microfone no elenco de um título.</p>
    <ul v-else class="lista">
      <li v-for="s in itens" :key="s.id" class="item">
        <div class="info">
          <strong>{{ s.midia?.titulo }}</strong>
          <span>{{ s.ator?.nome }}: {{ proposta(s) }}</span>
        </div>
        <span class="status" :class="s.status">{{ ROTULO_STATUS[s.status] || s.status }}</span>
      </li>
    </ul>
  </CartaoAjuste>
</template>

<style scoped>
.vazio { margin: 0; color: var(--muted); font-size: 12px; }
.lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 320px; overflow-y: auto; }
.item {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.06);
}
.info { flex: 1; min-width: 0; display: grid; gap: 1px; }
.info strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info span { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status {
  flex: 0 0 auto; padding: 3px 9px; border-radius: 999px; font-size: 10px; font-weight: 800;
  letter-spacing: 0.08em; text-transform: uppercase; border: 1px solid rgba(244, 237, 224, 0.2); color: var(--muted);
}
.status.aceita { border-color: rgba(127, 199, 184, 0.5); color: var(--teal); }
.status.recusada { border-color: rgba(217, 138, 120, 0.5); color: #d98a78; }
</style>
