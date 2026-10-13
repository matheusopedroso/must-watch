<script setup>
/*
 * Pedidos de remoção/correção enviados na página das pessoas.
 * A remoção em si é feita à mão (editar foto/dados na página); aqui só se acompanha
 * e marca o pedido como resolvido ou arquivado. 1 consulta da fila.
 */
import { inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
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

async function resolver(p, status) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    if (await resolverPedidoRemocaoFirebase(p.id, status)) {
      itens.value = itens.value.filter((i) => i.id !== p.id)
      ui.avisar(status === 'resolvido' ? 'Pedido marcado como resolvido' : 'Pedido arquivado')
    } else ui.avisar('Não foi possível atualizar agora')
  } finally {
    ocupado.value = null
  }
}

const abrirPessoa = (p) => router.push({ name: 'ator', params: { id: p.pessoa.id } })
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Pedidos de remoção</h2>
      <p class="texto">
        Enviados em "Solicitar remoção ou correção" na página das pessoas. Faça a mudança na página
        (foto, dados ou dublagens) e marque como resolvido; pedidos sem fundamento podem ser arquivados.
      </p>
      <button class="btn-secundario" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
    </section>

    <section class="cartao">
      <p v-if="carregando && !itens.length" class="texto">Carregando…</p>
      <p v-else-if="!itens.length" class="texto">Nenhum pedido pendente.</p>
      <ul v-else class="itens">
        <li v-for="p in itens" :key="p.id" class="item">
          <div class="info">
            <div class="topo">
              <span class="selo">{{ ROTULO_TIPO[p.tipo] || p.tipo }}</span>
              <span class="data">{{ quando(p.criadoEm) }}</span>
            </div>
            <button class="pessoa" type="button" @click="abrirPessoa(p)">{{ p.pessoa.nome || p.pessoa.id }}</button>
            <p class="motivo">{{ p.motivo }}</p>
            <p v-if="p.contato" class="contato">Contato: {{ p.contato }}</p>
          </div>
          <div class="acoes">
            <button class="btn-secundario" type="button" :disabled="ocupado === p.id" @click="resolver(p, 'arquivado')">Arquivar</button>
            <button class="btn-principal" type="button" :disabled="ocupado === p.id" @click="resolver(p, 'resolvido')">Resolvido</button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.itens { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.item {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 16px;
  padding: 16px; border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.07);
}
.info { min-width: 0; display: grid; gap: 4px; }
.topo { display: flex; align-items: center; gap: 8px; }
.data { color: var(--muted); font-size: 11px; }
.pessoa {
  justify-self: start; padding: 0; border: none; background: none; cursor: pointer;
  color: var(--cream); font: inherit; font-weight: 700; font-size: 14px; text-align: left;
}
.pessoa:hover { color: var(--gold); }
.motivo { margin: 0; font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; }
.contato { margin: 0; color: var(--muted); font-size: 12px; }
.acoes { display: flex; flex-direction: column; gap: 8px; }
@media (max-width: 560px) {
  .item { grid-template-columns: minmax(0, 1fr); }
  .acoes { flex-direction: row; justify-content: flex-end; }
}
</style>
