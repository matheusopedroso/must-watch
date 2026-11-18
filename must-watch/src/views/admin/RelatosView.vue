<script setup>
/*
 * Admin → Relatos: o que os testadores mandaram em "Reportar um problema" (ModalRelato.vue),
 * com a tela, a versão e o aparelho de cada um. Filtro por tipo; "Abrir a tela" leva à rota em
 * que a pessoa estava. Marcar como resolvido ou arquivar tira da fila. 1 consulta.
 * Triagem: J/K anda, X marca, A resolve, R arquiva; marcados vão de uma vez (useTriagem).
 */
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CabecalhoTriagem from '@/components/admin/CabecalhoTriagem.vue'
import { useTriagem } from '@/composables/useTriagem'
import { registrarAcaoAdmin } from '@/repositorios/registroAdmin'
import { listarRelatos, resolverRelato } from '@/repositorios/relatos'
import { TIPOS_RELATO } from '@/utils/relatos'
import { useUiStore } from '@/stores/ui'
import { dataHora as quando } from '@/utils/datas'

const router = useRouter()
const ui = useUiStore()
const itens = ref([])
const carregando = ref(false)
const ocupado = ref(null)
const filtro = ref('')
// mantém o número da aba em dia (lista carregada = contagem exata, sem consulta extra)
const definirPendentes = inject('definirRelatosPendentes', () => {})
watch(() => itens.value.length, (n) => { if (!carregando.value) definirPendentes(n) })

// "Caso de importação" vem da prévia da importação (utils/casoImportacao.js), não do menu de relatos
const TIPOS = [...TIPOS_RELATO, { id: 'importacao', rotulo: 'Caso de importação' }]
const ROTULO_TIPO = Object.fromEntries(TIPOS.map((t) => [t.id, t.rotulo]))
async function copiarCaso(r) {
  try {
    const { copiarTexto } = await import('@/utils/compartilharLink')
    await copiarTexto(r.caso?.wikitexto || '')
    ui.avisar('Texto da página copiado ✓')
  } catch {
    ui.avisar('Não deu para copiar')
  }
}
const visiveis = computed(() => (filtro.value ? itens.value.filter((r) => r.tipo === filtro.value) : itens.value))
const totalDe = (tipo) => itens.value.filter((r) => r.tipo === tipo).length

async function carregar() {
  carregando.value = true
  try {
    itens.value = await listarRelatos()
    definirPendentes(itens.value.length)
  } catch (e) {
    console.warn('[Must Watch] Não foi possível carregar os relatos:', e)
    ui.avisar('Não foi possível carregar os relatos')
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

async function resolver(r, status, { emLote = false } = {}) {
  if (ocupado.value) return false
  ocupado.value = r.id
  try {
    if (await resolverRelato(r.id, status)) {
      itens.value = itens.value.filter((i) => i.id !== r.id)
      void registrarAcaoAdmin({ acao: `relato-${status}`, alvoId: r.id, rotulo: r.autor?.nome || r.autor?.email || 'Relato', detalhe: r.texto })
      if (!emLote) ui.avisar(status === 'resolvido' ? 'Relato marcado como resolvido' : 'Relato arquivado')
      return true
    }
    ui.avisar('Não foi possível atualizar agora')
    return false
  } finally {
    ocupado.value = null
  }
}

const triagem = useTriagem(visiveis, {
  a: (r, opcoes) => resolver(r, 'resolvido', opcoes),
  r: (r, opcoes) => resolver(r, 'arquivado', opcoes),
})
const ACOES_LOTE = [{ id: 'r', rotulo: 'Arquivar' }, { id: 'a', rotulo: 'Resolvido', principal: true }]
async function lote(qual) {
  const n = await triagem.emLote(qual)
  if (n > 1) ui.avisar(`${n} relatos ${qual === 'a' ? 'resolvidos' : 'arquivados'} ✓`)
}

const abrirTela = (r) => { if (r.contexto?.rota) router.push(r.contexto.rota) }
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Enviados em "Reportar um problema" (menu do perfil, tela do Perfil e rodapé). Cada um traz a tela em que
        a pessoa estava, a versão do app e o aparelho. Resolva e marque; o que não for para agora, arquive.
      </p>
    </details>

    <div class="barra-filtros" role="group" aria-label="Filtrar por tipo">
      <button class="chip" :class="{ ativo: !filtro }" :aria-pressed="!filtro" type="button" @click="filtro = ''">Todos · {{ itens.length }}</button>
      <button
        v-for="t in TIPOS.filter((x) => x.id !== 'importacao' || totalDe('importacao'))"
        :key="t.id"
        class="chip"
        :class="{ ativo: filtro === t.id }"
        :aria-pressed="filtro === t.id"
        type="button"
        @click="filtro = t.id"
      >{{ t.rotulo }} · {{ totalDe(t.id) }}</button>
      <button class="btn-secundario pequeno m-l-auto" type="button" :disabled="carregando" @click="carregar">{{ carregando ? 'Carregando…' : 'Atualizar' }}</button>
    </div>

    <Carregando v-if="carregando && !itens.length" texto="Carregando…" />
    <EstadoVazio v-else-if="!visiveis.length" compacto><template #texto>Nenhum relato aberto{{ filtro ? ' deste tipo' : '' }} ✓</template></EstadoVazio>
    <template v-else>
    <CabecalhoTriagem :triagem="triagem" :total="visiveis.length" :acoes="ACOES_LOTE" @acao="lote" />
    <ul class="lista-densa">
      <li
        v-for="(r, i) in visiveis"
        :key="r.id"
        class="item-fila"
        :class="{ marcado: triagem.marcados.value.has(r.id) }"
        :data-triagem-foco="triagem.foco.value === i"
        @click="triagem.foco.value = i"
      >
        <input class="marcar" type="checkbox" :checked="triagem.marcados.value.has(r.id)" aria-label="Marcar este relato" @change="triagem.marcar(r.id)" />
        <div class="info d-grid gap-sx">
          <div class="d-flex flex-wrap align-center gap-sx">
            <span class="selo">{{ ROTULO_TIPO[r.tipo] || r.tipo }}</span>
            <strong class="autor">{{ r.autor?.nome || r.autor?.email || r.autor?.uid }}</strong>
            <span class="detalhe">{{ quando(r.criadoEm) }}</span>
          </div>
          <p class="relato">{{ r.texto }}</p>
          <template v-if="r.caso">
            <ul v-if="r.caso.semAtor?.length" class="linhas-caso">
              <li v-for="(l, j) in r.caso.semAtor" :key="j">{{ l }}</li>
            </ul>
            <div class="d-flex flex-wrap gap-default">
              <button v-if="r.caso.wikitexto" class="tela" type="button" @click.stop="copiarCaso(r)">Copiar o texto da página</button>
              <a v-if="r.caso.url" class="tela" :href="r.caso.url" target="_blank" rel="noopener" @click.stop>Abrir na wiki</a>
            </div>
          </template>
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
          <button class="btn-secundario pequeno" type="button" :disabled="ocupado === r.id" @click="resolver(r, 'arquivado')">Arquivar</button>
          <button class="btn-principal pequeno" type="button" :disabled="ocupado === r.id" @click="resolver(r, 'resolvido')">Resolvido</button>
        </div>
      </li>
    </ul>
    </template>
  </div>
</template>

<style scoped>
.info { min-width: 0; }
.autor { font-size: 0.8125rem; }
.detalhe { margin: 0; color: var(--muted); font-size: var(--texto-min); overflow-wrap: anywhere; }
.detalhe a { color: inherit; }
.relato { margin: 0; max-width: 80ch; font-size: 0.8125rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.tela {
  padding: 0; border: none; background: none; cursor: pointer;
  color: var(--cream); font: inherit; font-weight: 700; text-align: left; text-decoration: underline;
}
.tela:hover { color: var(--gold); }
.linhas-caso { margin: 0; padding-left: 16px; color: rgba(var(--cream-rgb), 0.86); font-family: ui-monospace, monospace; font-size: 0.75rem; line-height: 1.6; overflow-wrap: anywhere; }
</style>
