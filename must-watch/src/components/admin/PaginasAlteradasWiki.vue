<script setup>
/*
 * Admin → Auditoria → "Páginas que mudaram na wiki": as obras cuja página da Dublagem Wiki foi
 * editada depois da importação. Lê o índice da rotina de domingo (1 leitura) e a última edição de
 * cada página direto da wiki, 50 por consulta, sem o texto. "Reimportar" abre o Importar dublagem
 * AQUI, já na página (27/12/2026: antes ia para o título e a lista se perdia): a prévia mostra só o
 * que é novo ou completa o atual (nada do que foi escrito à mão é apagado). Importada, a linha fica
 * "Importada ✓" com "Abrir título" (conferir) e "Já conferi". Dispensada, a edição fica guardada no
 * aparelho e a obra só volta se a página mudar de novo. Regras: utils/paginasAlteradas.js.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, defineAsyncComponent, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import { useUiStore } from '@/stores/ui'
import { useDublagensStore } from '@/stores/dublagens'
import { emParalelo } from '@/utils/paralelo'
import { plural } from '@/utils/midia'
import { lerVinculos } from '@/utils/vinculosWiki'
import {
  CHAVE_EDICOES_VISTAS, CHAVE_PAGINAS_ALTERADAS, alteradasPendentes, blocosDePaginas, compararEdicoes, edicaoDeRobo,
  linkDaMudanca, resultadoParaGuardar, vistosAtuais,
} from '@/utils/paginasAlteradas'
import { diaMesHora, formatarData } from '@/utils/datas'
import { numero } from '@/utils/numeros'

const POR_VEZ = 20
// o modal é pesado: só baixa no primeiro "Reimportar"
const ModalImportarDublagem = defineAsyncComponent(() => import('@/components/ModalImportarDublagem.vue'))

const ui = useUiStore()
const vistos = useLocalStorage(CHAVE_EDICOES_VISTAS, {})
const resultado = useLocalStorage(CHAVE_PAGINAS_ALTERADAS, null, { serializer: { read: (v) => { try { return JSON.parse(v) } catch { return null } }, write: JSON.stringify } })
const conferindo = ref(false)
const andamento = ref('')
const mostrando = ref(POR_VEZ)
const dublagens = useDublagensStore()
const abrindo = ref('') // a chave da obra que está carregando para o modal
const importacao = ref(null) // { item, midia } com o modal aberto
const importadas = ref(new Set()) // reimportadas nesta visita: mostram "Abrir título" e "Já conferi"

const pendentes = computed(() => alteradasPendentes(resultado.value?.alteradas || [], vistos.value))

async function conferir() {
  if (conferindo.value) return
  conferindo.value = true
  andamento.value = 'Lendo o índice…'
  try {
    const { carregarVinculosWiki } = await import('@/repositorios/indices')
    const doc = await carregarVinculosWiki()
    if (!doc) { ui.avisar('O índice ainda não existe: ele sai na rotina de domingo (ou forçando o agendamento no Cloud Scheduler).', { icone: 'aviso' }); return }
    const vinculos = lerVinculos(doc)
    const { ultimasEdicoes } = await import('@/services/dublagemWiki/api')
    const blocos = blocosDePaginas(vinculos)
    const total = blocos.reduce((n, b) => n + b.length, 0)
    const edicoes = new Map()
    const consultadas = new Set()
    // 3 consultas ao mesmo tempo: rápido sem pesar na wiki
    await emParalelo(blocos, 3, async (bloco) => {
      const mapa = await ultimasEdicoes(bloco)
      for (const [titulo, info] of mapa) edicoes.set(titulo, info)
      for (const titulo of bloco) consultadas.add(titulo)
    }, { aoAvancar: (feitos) => { andamento.value = `Lendo a wiki: ${numero(Math.min(feitos * 50, total))} de ${numero(total)} páginas…` } })
    const r = compararEdicoes(vinculos, edicoes, consultadas)
    resultado.value = resultadoParaGuardar(r, Date.now())
    vistos.value = vistosAtuais(vistos.value, vinculos)
    mostrando.value = POR_VEZ
    if (r.naoLidas) ui.avisar(`A wiki não respondeu para ${plural(r.naoLidas, 'obra', 'obras')}: confira de novo mais tarde.`, { icone: 'aviso' })
  } catch (e) {
    ui.avisar(`Não deu para conferir agora (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    conferindo.value = false
    andamento.value = ''
  }
}

function dispensar(v) {
  vistos.value = { ...vistos.value, [v.chave]: v.edicao.revid }
}

/* o Importar dublagem aqui mesmo: o título completo (com o elenco) e a dublagem atual da obra, depois o modal na página */
async function reimportar(v) {
  if (abrindo.value) return
  abrindo.value = v.chave
  try {
    const { detalhes } = await import('@/services/tmdb/detalhes')
    const midia = await detalhes(v.tipo, v.id, { comNotas: false })
    midia.completo = true
    await dublagens.carregar(midia.chave, true) // a versão do banco: a prévia compara com o que já está cadastrado
    importacao.value = { item: v, midia }
  } catch (e) {
    ui.avisar(`Não deu para abrir a importação (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    abrindo.value = ''
  }
}

function aoImportar({ importados, total, aviso, desfazer = null } = {}) {
  const v = importacao.value?.item
  importacao.value = null
  if (v) importadas.value = new Set([...importadas.value, v.chave])
  if (aviso) { ui.avisar(aviso, { desfazer }); return }
  ui.avisar(importados === total
    ? `${importados} ${importados === 1 ? 'dublagem importada' : 'dublagens importadas'} ✓`
    : `${importados} de ${total} importadas — algumas falharam`, { desfazer })
}

const data = (ms) => formatarData(ms, 'dataCurta')
const quando = computed(() => diaMesHora(resultado.value?.em))
const resumo = computed(() => {
  const r = resultado.value
  if (!r) return ''
  return [
    `Conferido em ${quando.value}`,
    plural(r.iguais, 'página sem mudança', 'páginas sem mudança'),
    r.semReferencia ? `${r.semReferencia} sem a edição gravada (importadas antes)` : '',
    r.semPagina ? `${plural(r.semPagina, 'página não existe', 'páginas não existem')} mais` : '',
  ].filter(Boolean).join(' · ')
})
</script>

<template>
  <section class="cartao">
    <h2>Páginas que mudaram na wiki</h2>
    <p class="texto">
      Obras cuja página da Dublagem Wiki foi editada depois da importação. Veja a mudança e, se for na dublagem, reimporte:
      a prévia mostra só o que é novo ou completa o que já está cadastrado (o que foi escrito à mão não é apagado).
    </p>

    <div v-if="resultado" class="d-grid gap-default">
      <p class="dica">{{ resumo }}</p>
      <EstadoVazio v-if="!pendentes.length" compacto texto="Nenhuma página com mudança para conferir ✓" />
      <template v-else>
        <p class="dica">{{ plural(pendentes.length, 'página mudou', 'páginas mudaram') }} desde a importação<template v-if="resultado.cortadas"> (e mais {{ resultado.cortadas }} que não couberam: confira de novo depois de tratar estas)</template></p>
        <ul class="lista d-grid gap-sx lista-limpa">
          <li v-for="v in pendentes.slice(0, mostrando)" :key="v.chave" class="item d-grid gap-sx p-default radius-default">
            <span class="d-grid">
              <strong>{{ v.pagina }}</strong>
              <small class="txt-color-muted">
                Editada em {{ data(v.edicao.em) }}<template v-if="v.edicao.usuario"> por {{ v.edicao.usuario }}</template><template v-if="edicaoDeRobo(v.edicao)"> (robô)</template>
                <template v-if="v.importadoEm"> · importada em {{ data(v.importadoEm) }}</template>
              </small>
              <small v-if="v.edicao.comentario" class="comentario txt-color-muted">“{{ v.edicao.comentario }}”</small>
            </span>
            <span v-if="importadas.has(v.chave)" class="flex-center-y flex-wrap gap-sx">
              <span class="selo-importada txt-size-sx radius-pilula">Importada ✓</span>
              <RouterLink class="btn-secundario" :to="{ name: 'detalhes', params: { tipo: v.tipo, id: v.id } }" target="_blank">Abrir título</RouterLink>
              <button class="btn-secundario" type="button" @click="dispensar(v)">Já conferi</button>
            </span>
            <span v-else class="d-flex flex-wrap gap-sx">
              <a class="btn-secundario" :href="linkDaMudanca(v.pagina, v.revid)" target="_blank" rel="noopener">{{ v.revid ? 'Ver a mudança' : 'Ver o histórico' }}</a>
              <button class="btn-secundario" type="button" :disabled="Boolean(abrindo)" :aria-busy="abrindo === v.chave" @click="reimportar(v)">{{ abrindo === v.chave ? 'Abrindo…' : 'Reimportar' }}</button>
              <button class="btn-secundario" type="button" @click="dispensar(v)">Já conferi</button>
            </span>
          </li>
        </ul>
        <button v-if="pendentes.length > mostrando" class="btn-secundario justify-self-start" type="button" @click="mostrando += POR_VEZ">
          Mostrar mais {{ Math.min(POR_VEZ, pendentes.length - mostrando) }}
        </button>
      </template>
    </div>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="conferindo" @click="conferir">
        {{ conferindo ? 'Conferindo…' : resultado ? 'Conferir de novo' : 'Conferir páginas' }}
      </button>
    </div>
    <p v-if="andamento" class="atual"><span class="giro" aria-hidden="true" />{{ andamento }}</p>

    <ModalImportarDublagem
      v-if="importacao"
      :aberto="true"
      :midia="importacao.midia"
      :pagina="importacao.item.pagina"
      @fechar="importacao = null"
      @concluido="aoImportar"
    />
  </section>
</template>

<style scoped>
.item { border: 1px solid rgba(var(--cream-rgb), 0.07); background: rgba(var(--cream-rgb), 0.03); font-size: 0.875rem; }
.comentario { font-style: italic; overflow-wrap: anywhere; }
.selo-importada { padding: 4px 8px; background: rgba(var(--alerta-sucesso-rgb), 0.16); color: rgb(var(--alerta-sucesso-rgb)); font-weight: 700; }
</style>
