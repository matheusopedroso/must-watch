<script setup>
/*
 * Admin → Sistema → Registro de ações: o que foi resolvido, arquivado, aprovado ou recusado nas
 * filas, por quem e quando (as próprias telas gravam: services/firebase/registroAdmin.js).
 * "Desfazer" devolve o item à fila, para corrigir um engano; aprovar e aceitar mudam a dublagem
 * e não voltam por aqui. Lê os 100 mais recentes ao abrir. Regras: utils/registroAdmin.js.
 */
import { computed, onMounted, ref } from 'vue'
import { desfazerAcaoAdminFirebase, listarRegistroAdminFirebase } from '@/services/firebase/registroAdmin'
import { useUiStore } from '@/stores/ui'
import { podeDesfazer, textoDaAcao } from '@/utils/registroAdmin'

const ui = useUiStore()
const registros = ref([])
const carregando = ref(false)
const ocupado = ref(null)
const filtro = ref('')

const FILTROS = [
  { id: '', rotulo: 'Tudo' },
  { id: 'relatos', rotulo: 'Relatos' },
  { id: 'sugestoes', rotulo: 'Sugestões' },
  { id: 'remocoes', rotulo: 'Remoções' },
  { id: 'editores', rotulo: 'Editores' },
  { id: 'pessoas', rotulo: 'Falecimentos' },
]
const daColecao = { relatos: 'relatos', sugestoes: 'sugestoes', remocoes: 'remocoes', pedidosExclusao: 'editores', edicoes: 'editores', pessoas: 'pessoas' }
const visiveis = computed(() => registros.value.filter((r) => !filtro.value || daColecao[r.colecao] === filtro.value))
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

async function carregar() {
  carregando.value = true
  try {
    registros.value = await listarRegistroAdminFirebase()
  } catch (e) {
    ui.avisar(`Não foi possível carregar o registro (${e?.message || e})`)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

async function desfazer(r) {
  if (ocupado.value) return
  ocupado.value = r.id
  try {
    const desfeitoEm = await desfazerAcaoAdminFirebase(r)
    if (!desfeitoEm) { ui.avisar('Não foi possível desfazer agora'); return }
    registros.value = registros.value.map((x) => (x.id === r.id ? { ...x, desfeitoEm } : x))
    ui.avisar('Voltou para a fila ✓')
  } catch (e) {
    ui.avisar(`Não foi possível desfazer (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Cada vez que um relato, sugestão, remoção ou pedido de editor é resolvido, ele fica anotado aqui. "Desfazer" devolve o
        item à fila dele. Aprovar e aceitar já mudaram a dublagem, então não voltam por aqui: use o Desfazer das edições em Editores.
      </p>
    </details>

    <div class="barra-filtros" role="group" aria-label="Filtrar por fila">
      <button
        v-for="f in FILTROS"
        :key="f.id"
        class="chip"
        :class="{ ativo: filtro === f.id }"
        :aria-pressed="filtro === f.id"
        type="button"
        @click="filtro = f.id"
      >{{ f.rotulo }}</button>
      <button class="btn-secundario pequeno m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
    </div>

    <p v-if="carregando && !registros.length" class="vazio-lista">Carregando…</p>
    <p v-else-if="!visiveis.length" class="vazio-lista">Nenhuma ação registrada{{ filtro ? ' nesta fila' : '' }} ainda.</p>
    <ul v-else class="lista-densa">
      <li v-for="r in visiveis" :key="r.id" class="item d-flex align-center gap-default" :class="{ desfeito: r.desfeitoEm }">
        <div class="info d-grid">
          <span><strong>{{ textoDaAcao(r) }}</strong> · {{ r.rotulo }}</span>
          <small class="detalhe">{{ quando(r.em) }}<template v-if="r.detalhe"> · {{ r.detalhe }}</template><template v-if="r.desfeitoEm"> · desfeito {{ quando(r.desfeitoEm) }}</template></small>
        </div>
        <button v-if="podeDesfazer(r)" class="btn-secundario pequeno m-l-auto" type="button" :disabled="ocupado === r.id" @click="desfazer(r)">Desfazer</button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.info { min-width: 0; gap: 2px; font-size: 13px; }
.detalhe { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item.desfeito { opacity: 0.6; }
</style>
