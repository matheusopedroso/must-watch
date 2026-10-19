<script setup>
/*
 * Admin → Auditoria → "Conferir vínculos com a wiki": as obras cuja dublagem veio de uma página da
 * wiki com o ano diferente do da obra — provavelmente o remake ou a versão antiga de mesmo nome.
 * Lê o índice da rotina de domingo (1 leitura) e, das páginas sem ano no nome, o wikitexto direto
 * da wiki, 50 por consulta (só as que ainda não foram conferidas neste aparelho).
 * Regras: utils/vinculosWiki.js. Corrigir: abrir o título (aba Elenco), apagar a dublagem e
 * importar de novo (a importação já escolhe pela regra nova, com o ano).
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import { useUiStore } from '@/stores/ui'
import { CHAVE_ANOS_PAGINAS, comAnos, lerVinculos, paginasSemAno, resumoDosVinculos } from '@/utils/vinculosWiki'
import { plural } from '@/utils/midia'

const ui = useUiStore()
const anosGuardados = useLocalStorage(CHAVE_ANOS_PAGINAS, {})
const vinculos = ref(null)
const conferindo = ref(false)
const andamento = ref('')
let atualizadoEm = 0

const resumo = computed(() => (vinculos.value ? resumoDosVinculos(comAnos(vinculos.value, anosGuardados.value)) : null))
const urlDaPaginaWiki = (titulo) => `https://dublagem.fandom.com/wiki/${encodeURIComponent(String(titulo).replace(/ /g, '_'))}`

async function conferir() {
  if (conferindo.value) return
  conferindo.value = true
  andamento.value = 'Lendo o índice…'
  try {
    const { carregarVinculosWikiFirebase } = await import('@/services/firebase/indices')
    const doc = await carregarVinculosWikiFirebase()
    if (!doc) { ui.avisar('O índice ainda não existe: ele sai na rotina de domingo (ou forçando o agendamento no Cloud Scheduler).', { icone: 'aviso' }); return }
    atualizadoEm = doc.atualizadoEm || 0
    vinculos.value = lerVinculos(doc)
    // as páginas sem ano no nome: o ano do infobox, 50 por consulta
    const faltam = paginasSemAno(vinculos.value, anosGuardados.value)
    if (faltam.length) {
      const { anoDaPaginaWiki, wikitextosEmLote } = await import('@/services/dublagemWiki/api')
      for (let i = 0; i < faltam.length; i += 50) {
        andamento.value = `Lendo as páginas da wiki: ${Math.min(i + 50, faltam.length)} de ${faltam.length}…`
        const bloco = faltam.slice(i, i + 50)
        const textos = await wikitextosEmLote(bloco)
        const novos = { ...anosGuardados.value }
        for (const titulo of bloco) novos[titulo] = textos.has(titulo) ? anoDaPaginaWiki({ titulo, wikitexto: textos.get(titulo).wikitexto }) : null
        anosGuardados.value = novos
      }
    }
  } catch (e) {
    ui.avisar(`Não deu para conferir agora (${e?.message || e}). O que já foi lido fica guardado.`, { icone: 'aviso' })
  } finally {
    conferindo.value = false
    andamento.value = ''
  }
}
const quando = computed(() => (atualizadoEm ? new Date(atualizadoEm).toLocaleDateString('pt-BR') : ''))
</script>

<template>
  <section class="cartao">
    <h2>Vínculos com a wiki</h2>
    <p class="texto">
      Obras cuja dublagem veio de uma página da Dublagem Wiki com o ano diferente do da obra: provavelmente o remake ou a
      versão antiga de mesmo nome. Para corrigir, abra o título, apague a dublagem na aba Elenco e importe de novo.
    </p>

    <div v-if="resumo" class="d-grid gap-default">
      <p class="dica">
        {{ plural(resumo.conferidos, 'vínculo conferido', 'vínculos conferidos') }}<template v-if="quando"> (índice de {{ quando }})</template>
        <template v-if="resumo.semAnoObra"> · {{ resumo.semAnoObra }} sem o ano da obra</template>
        <template v-if="resumo.semAnoPagina"> · {{ resumo.semAnoPagina }} páginas sem ano</template>
      </p>
      <p v-if="!resumo.suspeitos.length" class="tudo-certo">Nenhum vínculo com o ano errado ✓</p>
      <ul v-else class="suspeitos d-grid gap-sx">
        <li v-for="v in resumo.suspeitos" :key="v.chave" class="suspeito d-flex flex-wrap align-center justify-between gap-sx p-default radius-default">
          <span class="d-grid">
            <a class="pagina" :href="urlDaPaginaWiki(v.pagina)" target="_blank" rel="noopener">{{ v.pagina }}</a>
            <small class="txt-color-muted">página de {{ v.anoPagina }} · obra de {{ v.anoObra }}</small>
          </span>
          <RouterLink class="btn-secundario abrir" :to="{ name: 'detalhes', params: { tipo: v.tipo, id: v.id }, query: { aba: 'elenco' } }">Abrir título</RouterLink>
        </li>
      </ul>
    </div>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="conferindo" @click="conferir">
        {{ conferindo ? 'Conferindo…' : resumo ? 'Conferir de novo' : 'Conferir vínculos' }}
      </button>
    </div>
    <p v-if="andamento" class="atual"><span class="giro" aria-hidden="true" />{{ andamento }}</p>
  </section>
</template>

<style scoped>
.suspeitos { margin: 0; padding: 0; list-style: none; }
.suspeito { background: rgba(217, 138, 120, 0.08); border: 1px solid rgba(217, 138, 120, 0.3); }
.pagina { color: var(--cream); font-weight: 700; font-size: 13px; }
.abrir { display: inline-flex; align-items: center; text-decoration: none; }
.tudo-certo { margin: 0; color: var(--teal); font-size: 13px; }
</style>
