<script setup>
/*
 * Admin → Divulgação → Canais: de onde vem quem entra. Por canal (instagram, grupo, amigos…): quantos
 * pediram na lista de espera, quantos foram convidados, os códigos e os resgates — e, a pedido,
 * quem continua usando (função resumoDosConvites, que lê o Auth). Contas: utils/listaEspera.js.
 * Leituras: os pedidos e os convites (as duas coleções são pequenas), uma vez ao abrir.
 */
import { computed, onMounted, ref } from 'vue'
import { listarPedidosConviteFirebase } from '@/services/firebase/listaEspera'
import { listarConvitesFirebase, resumoDosConvitesFirebase } from '@/services/firebase/convites'
import { useUiStore } from '@/stores/ui'
import { resumoPorCanal } from '@/utils/listaEspera'

const ui = useUiStore()
const pedidos = ref([])
const convites = ref([])
const atividade = ref(null)
const buscando = ref(false)

onMounted(async () => {
  const [p, c] = await Promise.all([
    listarPedidosConviteFirebase({ todos: true }).catch(() => []),
    listarConvitesFirebase().catch(() => []),
  ])
  pedidos.value = p
  convites.value = c
})

async function verAtividade() {
  buscando.value = true
  try {
    atividade.value = (await resumoDosConvitesFirebase())?.porCanal || {}
  } catch (e) {
    ui.avisar(`Não foi possível ver a atividade (${e?.message || e})`)
  } finally {
    buscando.value = false
  }
}

const linhas = computed(() => resumoPorCanal({ pedidos: pedidos.value, convites: convites.value, atividade: atividade.value }))
const comAtividade = computed(() => Boolean(atividade.value))
</script>

<template>
  <section class="cartao">
    <h2>Por canal</h2>
    <p class="texto">
      De onde vem quem entra: o canal do convite (ou do pedido na lista de espera, que vem do <code>?ref=</code> do link do
      post). Para medir um post, use o link com o canal no fim, como <code>mustwatch.com.br/?ref=instagram</code>.
    </p>
    <p v-if="!linhas.length" class="texto">Ainda sem pedidos nem convites com canal.</p>
    <div v-else class="rolagem">
      <table class="tabela w-full">
        <thead>
          <tr>
            <th scope="col">Canal</th>
            <th scope="col" class="txt-align-right">Pediram</th>
            <th scope="col" class="txt-align-right">Convidados</th>
            <th scope="col" class="txt-align-right">Códigos</th>
            <th scope="col" class="txt-align-right">Entraram</th>
            <th v-if="comAtividade" scope="col" class="txt-align-right" title="Usaram o app nos últimos 7 dias">Ativos 7d</th>
            <th v-if="comAtividade" scope="col" class="txt-align-right" title="Voltaram 7 dias ou mais depois de entrar">Voltaram</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in linhas" :key="l.canal">
            <th scope="row">{{ l.rotulo }}</th>
            <td class="txt-align-right">{{ l.pedidos }}</td>
            <td class="txt-align-right">{{ l.convidados }}</td>
            <td class="txt-align-right">{{ l.codigos }}</td>
            <td class="txt-align-right destaque">{{ l.resgates }}</td>
            <td v-if="comAtividade" class="txt-align-right">{{ l.ativos7 ?? 0 }}</td>
            <td v-if="comAtividade" class="txt-align-right">{{ l.voltaram ?? 0 }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="buscando" @click="verAtividade">
        {{ buscando ? 'Conferindo…' : comAtividade ? 'Atualizar atividade' : 'Ver quem continua usando' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.rolagem { overflow-x: auto; }
.tabela { border-collapse: collapse; font-size: 12.5px; }
.tabela th, .tabela td { padding: 8px; border-bottom: 1px solid rgba(244, 237, 224, 0.07); white-space: nowrap; }
.tabela thead th { color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-align: left; }
.tabela thead th.txt-align-right { text-align: right; }
.tabela tbody th { font-weight: 600; text-align: left; }
.destaque { color: var(--gold); font-weight: 700; }
code { color: var(--cream); font-size: 12px; }
</style>
