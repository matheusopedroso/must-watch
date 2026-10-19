<script setup>
/*
 * Admin → Auditoria → "Páginas que mudaram na wiki": as obras cuja página da Dublagem Wiki foi
 * editada depois da importação. Lê o índice da rotina de domingo (1 leitura) e a última edição de
 * cada página direto da wiki, 50 por consulta, sem o texto. "Reimportar" abre o título com o
 * Importar dublagem já na página: a prévia mostra só o que é novo ou completa o atual (nada do que
 * foi escrito à mão é apagado). Reimportada ou dispensada, a edição fica guardada no aparelho e a
 * obra só volta se a página mudar de novo. Regras: utils/paginasAlteradas.js.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import { useUiStore } from '@/stores/ui'
import { emParalelo } from '@/utils/paralelo'
import { plural } from '@/utils/midia'
import { lerVinculos } from '@/utils/vinculosWiki'
import {
  CHAVE_EDICOES_VISTAS, CHAVE_PAGINAS_ALTERADAS, alteradasPendentes, blocosDePaginas, compararEdicoes, edicaoDeRobo,
  linkDaMudanca, resultadoParaGuardar, vistosAtuais,
} from '@/utils/paginasAlteradas'

const POR_VEZ = 20

const ui = useUiStore()
const vistos = useLocalStorage(CHAVE_EDICOES_VISTAS, {})
const resultado = useLocalStorage(CHAVE_PAGINAS_ALTERADAS, null, { serializer: { read: (v) => { try { return JSON.parse(v) } catch { return null } }, write: JSON.stringify } })
const conferindo = ref(false)
const andamento = ref('')
const mostrando = ref(POR_VEZ)

const pendentes = computed(() => alteradasPendentes(resultado.value?.alteradas || [], vistos.value))

async function conferir() {
  if (conferindo.value) return
  conferindo.value = true
  andamento.value = 'Lendo o índice…'
  try {
    const { carregarVinculosWikiFirebase } = await import('@/services/firebase/indices')
    const doc = await carregarVinculosWikiFirebase()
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
    }, { aoAvancar: (feitos) => { andamento.value = `Lendo a wiki: ${Math.min(feitos * 50, total).toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} páginas…` } })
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

const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '')
const quando = computed(() => (resultado.value?.em ? new Date(resultado.value.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''))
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
      <p v-if="!pendentes.length" class="tudo-certo">Nenhuma página com mudança para conferir ✓</p>
      <template v-else>
        <p class="dica">{{ plural(pendentes.length, 'página mudou', 'páginas mudaram') }} desde a importação<template v-if="resultado.cortadas"> (e mais {{ resultado.cortadas }} que não couberam: confira de novo depois de tratar estas)</template></p>
        <ul class="lista d-grid gap-sx">
          <li v-for="v in pendentes.slice(0, mostrando)" :key="v.chave" class="item d-grid gap-sx p-default radius-default">
            <span class="d-grid">
              <strong>{{ v.pagina }}</strong>
              <small class="txt-color-muted">
                Editada em {{ data(v.edicao.em) }}<template v-if="v.edicao.usuario"> por {{ v.edicao.usuario }}</template><template v-if="edicaoDeRobo(v.edicao)"> (robô)</template>
                <template v-if="v.importadoEm"> · importada em {{ data(v.importadoEm) }}</template>
              </small>
              <small v-if="v.edicao.comentario" class="comentario txt-color-muted">“{{ v.edicao.comentario }}”</small>
            </span>
            <span class="d-flex flex-wrap gap-sx">
              <a class="btn-secundario acao" :href="linkDaMudanca(v.pagina, v.revid)" target="_blank" rel="noopener">{{ v.revid ? 'Ver a mudança' : 'Ver o histórico' }}</a>
              <RouterLink class="btn-secundario acao" :to="{ name: 'detalhes', params: { tipo: v.tipo, id: v.id }, query: { aba: 'elenco', reimportar: v.pagina } }">Reimportar</RouterLink>
              <button class="btn-secundario acao" type="button" @click="dispensar(v)">Já conferi</button>
            </span>
          </li>
        </ul>
        <button v-if="pendentes.length > mostrando" class="btn-secundario mais" type="button" @click="mostrando += POR_VEZ">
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
  </section>
</template>

<style scoped>
.lista { margin: 0; padding: 0; list-style: none; }
.item { border: 1px solid rgba(244, 237, 224, 0.07); background: rgba(244, 237, 224, 0.03); font-size: 13px; }
.comentario { font-style: italic; overflow-wrap: anywhere; }
.acao { display: inline-flex; align-items: center; text-decoration: none; }
.mais { justify-self: start; }
.tudo-certo { margin: 0; color: var(--teal); font-size: 13px; }
</style>
