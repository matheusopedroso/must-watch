<script setup>
/*
 * Pedidos de remoção/correção enviados na página das pessoas.
 * A remoção em si é feita à mão (editar foto/dados na página); aqui só se acompanha
 * e marca o pedido como resolvido ou arquivado. 1 consulta da fila.
 * Triagem: J/K anda, X marca, A resolve, R arquiva; marcados vão de uma vez (useTriagem).
 */
import { inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CabecalhoTriagem from '@/components/admin/CabecalhoTriagem.vue'
import { useTriagem } from '@/composables/useTriagem'
import { registrarAcaoAdminFirebase } from '@/services/firebase/registroAdmin'
import { listarPedidosRemocaoFirebase, resolverPedidoRemocaoFirebase } from '@/services/firebase/remocoes'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const ui = useUiStore()
const itens = ref([])
const carregando = ref(false)
const ocupado = ref(null)
// mantém o número da aba em dia (lista carregada = contagem exata, sem consulta extra)
const definirPendentes = inject('definirRemocoesPendentes', () => {})
watch(() => itens.value.length, (n) => { if (!carregando.value) definirPendentes(n) })

const ROTULO_TIPO = { foto: 'Foto', dados: 'Dados', outro: 'Outro' }
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

async function carregar() {
  carregando.value = true
  try {
    itens.value = await listarPedidosRemocaoFirebase()
    definirPendentes(itens.value.length)
  } catch (e) {
    console.warn('[Must Watch] Não foi possível carregar os pedidos:', e)
    ui.avisar('Não foi possível carregar os pedidos')
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

async function resolver(p, status, { emLote = false } = {}) {
  if (ocupado.value) return false
  ocupado.value = p.id
  try {
    if (await resolverPedidoRemocaoFirebase(p.id, status)) {
      itens.value = itens.value.filter((i) => i.id !== p.id)
      void registrarAcaoAdminFirebase({ acao: `remocao-${status}`, alvoId: p.id, rotulo: p.pessoa?.nome || p.pessoa?.id || 'Pedido', detalhe: p.motivo })
      if (!emLote) ui.avisar(status === 'resolvido' ? 'Pedido marcado como resolvido' : 'Pedido arquivado')
      return true
    }
    ui.avisar('Não foi possível atualizar agora')
    return false
  } finally {
    ocupado.value = null
  }
}

const triagem = useTriagem(itens, {
  a: (p, opcoes) => resolver(p, 'resolvido', opcoes),
  r: (p, opcoes) => resolver(p, 'arquivado', opcoes),
})
const ACOES_LOTE = [{ id: 'r', rotulo: 'Arquivar' }, { id: 'a', rotulo: 'Resolvido', principal: true }]
async function lote(qual) {
  const n = await triagem.emLote(qual)
  if (n > 1) ui.avisar(`${n} pedidos ${qual === 'a' ? 'resolvidos' : 'arquivados'} ✓`)
}

const abrirPessoa = (p) => router.push({ name: 'ator', params: { id: p.pessoa.id } })
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Enviados em "Solicitar remoção ou correção" na página das pessoas. Faça a mudança na página
        (foto, dados ou dublagens) e marque como resolvido; pedidos sem fundamento podem ser arquivados.
      </p>
    </details>

    <div class="barra-filtros">
      <button class="btn-secundario pequeno m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
    </div>

    <p v-if="carregando && !itens.length" class="vazio-lista">Carregando…</p>
    <p v-else-if="!itens.length" class="vazio-lista">Nenhum pedido pendente ✓</p>
    <template v-else>
      <CabecalhoTriagem :triagem="triagem" :total="itens.length" :acoes="ACOES_LOTE" @acao="lote" />
      <ul class="lista-densa">
        <li
          v-for="(p, i) in itens"
          :key="p.id"
          class="item-fila"
          :class="{ marcado: triagem.marcados.value.has(p.id) }"
          :data-triagem-foco="triagem.foco.value === i"
          @click="triagem.foco.value = i"
        >
          <input class="marcar" type="checkbox" :checked="triagem.marcados.value.has(p.id)" aria-label="Marcar este pedido" @change="triagem.marcar(p.id)" />
          <div class="info d-grid gap-sx">
            <div class="d-flex flex-wrap align-center gap-sx">
              <span class="selo">{{ ROTULO_TIPO[p.tipo] || p.tipo }}</span>
              <button class="pessoa" type="button" @click="abrirPessoa(p)">{{ p.pessoa.nome || p.pessoa.id }}</button>
              <span class="data">{{ quando(p.criadoEm) }}</span>
            </div>
            <p class="motivo">{{ p.motivo }}</p>
            <p v-if="p.contato" class="contato">Contato: {{ p.contato }}</p>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <button class="btn-secundario pequeno" type="button" :disabled="ocupado === p.id" @click="resolver(p, 'arquivado')">Arquivar</button>
            <button class="btn-principal pequeno" type="button" :disabled="ocupado === p.id" @click="resolver(p, 'resolvido')">Resolvido</button>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.info { min-width: 0; }
.data { color: var(--muted); font-size: 11.5px; }
.pessoa {
  padding: 0; border: none; background: none; cursor: pointer;
  color: var(--cream); font: inherit; font-weight: 700; font-size: 14px; text-align: left;
}
.pessoa:hover { color: var(--gold); }
.motivo { margin: 0; max-width: 80ch; font-size: 13px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.contato { margin: 0; color: var(--muted); font-size: 12px; }
</style>
