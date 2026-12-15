<script setup>
/*
 * Admin → Auditoria → "Para conferir": as dublagens que entraram sozinhas (importação automática
 * ou em lote) e ainda não foram conferidas (dublagens/{obra}.revisao.status == 'automatica').
 * Abrir leva à aba Elenco: confira as vozes e toque em "marcar como conferida" (ou corrija antes).
 * Lê só ao tocar em "Ver": 1 contagem + até 50 documentos, as mais recentes primeiro; o filtro de fonte separa
 * o lote do DubLanet das que vieram da wiki (trocar a fonte depois de ver lê de novo).
 * A fonte fica na URL (?fonte=dublanet): o aviso do lote no celular e o card do painel abrem aqui já listando.
 */
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { WIKI_NOME } from '@/utils/fontes'
import { DUBLANET_NOME } from '@/utils/fichaDublanet'
import { ANILIST_NOME } from '@/utils/fichaAnilist'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { plural } from '@/utils/midia'
import { dataHora } from '@/utils/datas'

const ui = useUiStore()
const resultado = ref(null)
const carregando = ref(false)
const FONTES = [
  { valor: 'todas', rotulo: 'Todas as fontes', nome: '' },
  { valor: 'dublanet', rotulo: 'DubLanet', nome: DUBLANET_NOME },
  { valor: 'wiki', rotulo: WIKI_NOME, nome: WIKI_NOME },
  { valor: 'anilist', rotulo: ANILIST_NOME, nome: ANILIST_NOME },
]
const fonteNaUrl = useAbaNaUrl({ validas: FONTES.map((f) => f.valor), padrao: 'todas', parametro: 'fonte' })
const fonte = computed({ get: () => fonteNaUrl.value, set: (v) => { fonteNaUrl.value = v } })
const nomeDaFonte = computed(() => FONTES.find((f) => f.valor === fonte.value)?.nome || '')
// trocar a fonte com a lista aberta: lê de novo (antes de "Ver", só guarda a escolha)
watch(fonte, () => { if (resultado.value) ver() })
// o selo de cada item: de onde veio
const rotuloDaFonte = (nome) => FONTES.find((f) => f.nome && f.nome === nome)?.rotulo || nome || 'Importação automática'
// chegou com a fonte no link (o aviso do lote, o card do painel): já lista
onMounted(() => { if (fonte.value !== 'todas') ver() })

async function ver() {
  if (carregando.value) return
  carregando.value = true
  try {
    const { listarParaConferir } = await import('@/repositorios/dublagens/obra')
    resultado.value = await listarParaConferir(50, { fonte: nomeDaFonte.value })
  } catch (e) {
    ui.avisar(`Não deu para listar agora (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    carregando.value = false
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Para conferir</h2>
    <p class="texto">
      Dublagens que entraram sozinhas (importação automática ou em lote) e ainda não foram conferidas. Abra, olhe as vozes
      na aba Elenco e marque como conferida — a página passa a mostrar o selo "Conferida".
    </p>

    <CampoSelect v-model="fonte" class="m-t-default" compacto rotulo="Fonte" :opcoes="FONTES" />

    <template v-if="resultado">
      <p class="dica">{{ resultado.total ? `${plural(resultado.total, 'dublagem para conferir', 'dublagens para conferir')}${resultado.total > resultado.itens.length ? ` (aqui as ${resultado.itens.length} mais recentes)` : ''}` : 'Nada para conferir ✓' }}</p>
      <ul v-if="resultado.itens.length" class="lista d-grid gap-sx">
        <li v-for="item in resultado.itens" :key="item.chave">
          <RouterLink class="item d-flex align-center justify-between gap-sx p-default radius-default" :to="{ name: 'detalhes', params: { tipo: item.tipo, id: item.id }, query: { aba: 'elenco' } }">
            <span class="d-grid gap-sx">
              <strong><NomeDaObra :chave="item.chave" :titulo="item.titulo || item.pagina" /></strong>
              <span class="d-flex flex-wrap align-center gap-sx">
                <span class="selo">{{ rotuloDaFonte(item.fonte) }}</span>
                <span class="importada">{{ item.em ? `Importada em ${dataHora(item.em)}` : 'Importada (sem data)' }}</span>
              </span>
              <small class="txt-color-muted">{{ item.tipo === 'serie' ? 'Série' : 'Filme' }} · {{ plural(item.vozes, 'personagem com voz', 'personagens com voz') }}</small>
            </span>
            <span class="abrir">Abrir →</span>
          </RouterLink>
        </li>
      </ul>
    </template>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="carregando" @click="ver">
        {{ carregando ? 'Carregando…' : resultado ? 'Atualizar' : 'Ver' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.lista { margin: 16px 0 0; padding: 0; list-style: none; }
.item { border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); color: var(--cream); text-decoration: none; font-size: 0.8125rem; }
.item:hover { border-color: rgba(var(--gold-rgb), 0.45); }
.importada { font-size: 0.75rem; font-weight: 700; color: var(--cream); }
.selo { font-size: 0.6875rem; padding: 0 8px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold); }
.abrir { color: var(--gold); font-size: 0.75rem; font-weight: 700; white-space: nowrap; }
</style>
