<script setup>
/*
 * Admin → Relatos: o que os testadores mandaram em "Reportar um problema" (ModalRelato.vue),
 * com a tela, a versão e o aparelho de cada um. Filtro por tipo; "Abrir a tela" leva à rota em
 * que a pessoa estava. Marcar como resolvido ou arquivar tira da fila. 1 consulta.
 */
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listarRelatosFirebase, resolverRelatoFirebase } from '@/services/firebase/relatos'
import { TIPOS_RELATO } from '@/utils/relatos'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const ui = useUiStore()
const itens = ref([])
const carregando = ref(false)
const ocupado = ref(null)
const filtro = ref('')
// mantém o número da aba em dia (lista carregada = contagem exata, sem consulta extra)
const definirPendentes = inject('definirRelatosPendentes', () => {})
watch(() => itens.value.length, (n) => { if (!carregando.value) definirPendentes(n) })

const ROTULO_TIPO = Object.fromEntries(TIPOS_RELATO.map((t) => [t.id, t.rotulo]))
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')
const visiveis = computed(() => (filtro.value ? itens.value.filter((r) => r.tipo === filtro.value) : itens.value))
const totalDe = (tipo) => itens.value.filter((r) => r.tipo === tipo).length

async function carregar() {
  carregando.value = true
  try {
    itens.value = await listarRelatosFirebase()
    definirPendentes(itens.value.length)
  } catch (e) {
    console.warn('[Must Watch] Não foi possível carregar os relatos:', e)
    ui.avisar('Não foi possível carregar os relatos')
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

async function resolver(r, status) {
  if (ocupado.value) return
  ocupado.value = r.id
  try {
    if (await resolverRelatoFirebase(r.id, status)) {
      itens.value = itens.value.filter((i) => i.id !== r.id)
      ui.avisar(status === 'resolvido' ? 'Relato marcado como resolvido' : 'Relato arquivado')
    } else ui.avisar('Não foi possível atualizar agora')
  } finally {
    ocupado.value = null
  }
}

const abrirTela = (r) => { if (r.contexto?.rota) router.push(r.contexto.rota) }
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Relatos dos testadores</h2>
      <p class="texto">
        Enviados em "Reportar um problema" (menu do perfil, tela do Perfil e rodapé). Cada um traz a tela em que
        a pessoa estava, a versão do app e o aparelho. Resolva e marque; o que não for para agora, arquive.
      </p>
      <div class="d-flex flex-wrap align-center gap-sx">
        <button class="chip" :class="{ ativo: !filtro }" type="button" @click="filtro = ''">Todos · {{ itens.length }}</button>
        <button
          v-for="t in TIPOS_RELATO"
          :key="t.id"
          class="chip"
          :class="{ ativo: filtro === t.id }"
          type="button"
          @click="filtro = t.id"
        >{{ t.rotulo }} · {{ totalDe(t.id) }}</button>
        <button class="btn-secundario m-l-auto" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
      </div>
    </section>

    <section class="cartao">
      <p v-if="carregando && !itens.length" class="texto">Carregando…</p>
      <p v-else-if="!visiveis.length" class="texto">Nenhum relato aberto{{ filtro ? ' deste tipo' : '' }}.</p>
      <ul v-else class="itens d-grid gap-sx">
        <li v-for="r in visiveis" :key="r.id" class="item">
          <div class="info d-grid">
            <div class="d-flex flex-wrap align-center gap-sx">
              <span class="selo">{{ ROTULO_TIPO[r.tipo] || r.tipo }}</span>
              <span class="detalhe">{{ quando(r.criadoEm) }}</span>
              <span class="detalhe">{{ r.autor?.nome || r.autor?.email || r.autor?.uid }}</span>
            </div>
            <p class="relato">{{ r.texto }}</p>
            <p class="detalhe">
              <button v-if="r.contexto?.rota" class="tela" type="button" :title="r.contexto.rota" @click="abrirTela(r)">
                {{ r.contexto.tela || r.contexto.rota }}
              </button>
              <template v-if="r.contexto?.versao"> · versão {{ r.contexto.versao }}</template>
              <template v-if="r.contexto?.aparelho"> · {{ r.contexto.aparelho }}</template>
              <template v-if="r.autor?.email"> · <a :href="`mailto:${r.autor.email}`">{{ r.autor.email }}</a></template>
            </p>
          </div>
          <div class="acoes-item d-flex gap-sx">
            <button class="btn-secundario" type="button" :disabled="ocupado === r.id" @click="resolver(r, 'arquivado')">Arquivar</button>
            <button class="btn-principal" type="button" :disabled="ocupado === r.id" @click="resolver(r, 'resolvido')">Resolvido</button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.itens { list-style: none; margin: 0; padding: 0; }
.item {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 16px;
  padding: 16px; border-radius: 14px; background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.07);
}
.info { min-width: 0; gap: 8px; }
.detalhe { margin: 0; color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
.detalhe a { color: inherit; }
.relato { margin: 0; font-size: 13px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.tela {
  padding: 0; border: none; background: none; cursor: pointer;
  color: var(--cream); font: inherit; font-weight: 700; text-align: left; text-decoration: underline;
}
.tela:hover { color: var(--gold); }
.acoes-item { flex-direction: column; }
@media (max-width: 560px) {
  .item { grid-template-columns: minmax(0, 1fr); }
  .acoes-item { flex-direction: row; justify-content: flex-end; }
}
</style>
