<script setup>
/*
 * "Baixar meus dados" (Configurações → Conta): um ZIP com o histórico, os episódios, as avaliações,
 * as listas e o que você acompanha em CSV, mais o letterboxd.csv (utils/exportarDados.js).
 * Montado no aparelho com o que já está nele: nenhuma leitura no banco, nada no servidor.
 * No iPhone o arquivo vai pela folha de compartilhar (o "baixar" de um app instalado não salva).
 */
import { computed, ref } from 'vue'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'

const ui = useUiStore()
const historico = useHistoricoStore()
const avaliacoes = useAvaliacoesStore()
const listas = useListasStore()
const acompanhamento = useAcompanhamentoStore()
const ocupado = ref(false)

const resumo = computed(() => [
  plural(historico.itens.length, 'título visto', 'títulos vistos'),
  plural(Object.keys(historico.episodiosVistos || {}).length, 'episódio', 'episódios'),
  plural(listas.listas.length + 1, 'lista', 'listas'),
].join(' · '))

const doIphone = () => /iP(hone|ad|od)/.test(navigator.userAgent)

async function baixar() {
  ocupado.value = true
  try {
    const [{ arquivosDosDados, nomeDoZip }, { criarZip }] = await Promise.all([import('@/utils/exportarDados'), import('@/utils/zip')])
    const agora = Date.now()
    const zip = criarZip(arquivosDosDados({
      historico: historico.itens,
      episodios: historico.episodiosVistos,
      reacoes: historico.reacoes,
      avaliacoes: avaliacoes.dados,
      queroVer: listas.queroVer,
      listas: listas.listas,
      acompanhamento: acompanhamento.estado,
    }, agora))
    const nome = nomeDoZip(agora)
    const arquivo = new File([zip], nome, { type: 'application/zip' })
    if (doIphone() && navigator.canShare?.({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: 'Meus dados do Must Watch' }).catch((e) => { if (e?.name !== 'AbortError') throw e })
      return
    }
    const url = URL.createObjectURL(arquivo)
    const a = document.createElement('a')
    a.href = url
    a.download = nome
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    ui.avisar(`${nome} baixado ✓`)
  } catch (e) {
    console.warn('[Must Watch] Não deu para montar o arquivo dos dados:', e)
    ui.avisar('Não deu para montar o arquivo agora. Tente de novo.', { icone: 'aviso' })
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <CartaoAjuste titulo="Baixar meus dados" :descricao="`Seu histórico, episódios, avaliações e listas em planilhas (CSV): ${resumo}.`">
    <template #icone><IconeApp nome="importar" /></template>
    <template #acao>
      <button class="btn-secundario pequeno" type="button" :aria-busy="ocupado" :disabled="ocupado" @click="baixar">Baixar</button>
    </template>
    <p class="aj-nota">
      Um arquivo .zip que abre no Excel e no Google Planilhas. Vai junto um <b>letterboxd.csv</b>, para
      levar os seus filmes para o Letterboxd (Settings → Import &amp; Export). O arquivo é montado
      aqui no aparelho: nada passa pelo servidor.
    </p>
  </CartaoAjuste>
</template>
