<script setup>
/*
 * Admin → Divulgação → Lista de espera: quem pediu convite (components/app/FormListaEspera.vue), por ordem de
 * chegada. "Convidar" gera um código de 1 uso (30 dias) com o canal do pedido, marca o pedido
 * como convidado e deixa a mensagem pronta (copiar, ou abrir o e-mail já escrito). Mesmo
 * e-mail em mais de um pedido aparece marcado. Regras: utils/listaEspera.js. 1 consulta.
 */
import { computed, inject, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { listarPedidosConviteFirebase, marcarPedidoConviteFirebase } from '@/services/firebase/listaEspera'
import { criarConviteFirebase } from '@/services/firebase/convites'
import { useUiStore } from '@/stores/ui'
import { canalDoPedido, linkDoConvite, mailtoDoConvite, marcarRepetidos, mensagemDoConvite, rotuloDoCanal } from '@/utils/listaEspera'

const ui = useUiStore()
const pedidos = ref([])
const carregando = ref(false)
const ocupado = ref(null)
// mantém o número da aba em dia (só os que ainda esperam)
const definirPendentes = inject('definirListaPendentes', () => {})
const pendentes = computed(() => pedidos.value.filter((p) => p.status === 'pendente').length)
watch(pendentes, (n) => { if (!carregando.value) definirPendentes(n) })

async function carregar() {
  carregando.value = true
  try {
    pedidos.value = await listarPedidosConviteFirebase()
    definirPendentes(pendentes.value)
  } catch (e) {
    ui.avisar(`Não foi possível carregar a lista (${e?.message || e})`)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

const lista = computed(() => marcarRepetidos(pedidos.value))
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')
const trocar = (id, mudanca) => { pedidos.value = pedidos.value.map((p) => (p.id === id ? { ...p, ...mudanca } : p)) }

async function convidar(p) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    const convite = await criarConviteFirebase({ limite: 1, validadeDias: 30, nota: `Lista: ${p.nome} <${p.email}>`, canal: canalDoPedido(p) })
    await marcarPedidoConviteFirebase(p.id, { status: 'convidado', codigo: convite.codigo })
    trocar(p.id, { status: 'convidado', codigo: convite.codigo })
    ui.avisar(`Convite criado para ${p.nome} ✓ Agora é só mandar`)
  } catch (e) {
    ui.avisar(`Não foi possível convidar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

async function arquivar(p) {
  if (ocupado.value) return
  ocupado.value = p.id
  try {
    if (await marcarPedidoConviteFirebase(p.id, { status: 'arquivado' })) {
      pedidos.value = pedidos.value.filter((x) => x.id !== p.id)
      ui.avisar('Pedido arquivado')
    }
  } finally {
    ocupado.value = null
  }
}

const dadosDoConvite = (p) => ({ nome: p.nome, email: p.email, codigo: p.codigo, link: linkDoConvite(p.codigo) })
async function copiarMensagem(p) {
  try {
    await navigator.clipboard.writeText(mensagemDoConvite(dadosDoConvite(p)))
    ui.avisar('Mensagem copiada ✓')
  } catch {
    ui.avisar('Não foi possível copiar. Use "Abrir e-mail".')
  }
}
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Lista de espera</h2>
      <p class="texto">
        Quem pediu convite em "Entre na lista de espera", por ordem de chegada. Convidar gera um código de 1 uso, válido por
        30 dias, com o canal de onde a pessoa veio; depois é só mandar a mensagem pronta.
      </p>
      <div class="d-flex flex-wrap align-center gap-sx">
        <span class="dica">{{ carregando ? 'Carregando…' : `${pendentes} esperando` }}</span>
        <button class="btn-secundario m-l-auto" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
      </div>
    </section>

    <section class="cartao">
      <p v-if="!carregando && !lista.length" class="texto">Ninguém na lista agora.</p>
      <ul v-else class="itens d-grid gap-sx">
        <li v-for="p in lista" :key="p.id" class="item" :class="{ feito: p.status === 'convidado' }">
          <div class="info d-grid">
            <div class="d-flex flex-wrap align-center gap-sx">
              <strong>{{ p.nome }}</strong>
              <span class="selo">{{ rotuloDoCanal(canalDoPedido(p)) }}</span>
              <span v-if="p.repetido" class="selo repetido">e-mail repetido</span>
              <span v-if="p.status === 'convidado'" class="selo ok">convidado</span>
            </div>
            <span class="detalhe">
              <a :href="`mailto:${p.email}`">{{ p.email }}</a> · {{ quando(p.criadoEm) }}
              <template v-if="p.origem && p.origem !== p.canal"> · marcou “{{ rotuloDoCanal(p.canal) }}”</template>
            </span>
            <span v-if="p.codigo" class="detalhe">Código <strong class="codigo">{{ p.codigo }}</strong></span>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <template v-if="p.status === 'convidado'">
              <RouterLink class="btn-secundario" :to="{ name: 'divulgacao', query: { aba: 'cartoes', modelo: 'convite', convite: p.codigo, para: p.nome } }">Cartão</RouterLink>
              <button class="btn-secundario" type="button" @click="copiarMensagem(p)">Copiar mensagem</button>
              <a class="btn-principal" :href="mailtoDoConvite(dadosDoConvite(p))">Abrir e-mail</a>
            </template>
            <template v-else>
              <button class="btn-secundario" type="button" :disabled="ocupado === p.id" @click="arquivar(p)">Arquivar</button>
              <button class="btn-principal" type="button" :disabled="ocupado === p.id" @click="convidar(p)">Convidar</button>
            </template>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.itens { list-style: none; margin: 0; padding: 0; }
.item {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 16px;
  padding: 16px; border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.07);
}
.item.feito { border-color: rgba(var(--gold-rgb), 0.3); }
.info { min-width: 0; gap: 8px; }
.detalhe { color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
.detalhe a { color: inherit; }
.codigo { color: var(--gold); letter-spacing: 0.08em; }
.selo.repetido { border-color: rgba(217, 138, 120, 0.5); color: #d98a78; }
.selo.ok { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
.acoes-item a, .acoes-item .btn-secundario { display: inline-flex; align-items: center; text-decoration: none; }
@media (max-width: 560px) {
  .item { grid-template-columns: minmax(0, 1fr); }
  .acoes-item { justify-content: flex-end; }
}
</style>
