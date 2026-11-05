<script setup>
/*
 * "Terminou de ver?" na Início: o que a pessoa abriu no Stremio ou no Nuvio pelo addon do Must
 * Watch (functions/addon.js anota em configuracoes/addon → comecados). "Terminei" marca como visto
 * (o filme, ou o episódio); "Não" só tira a pergunta. A regra fica em utils/comecadosFora.js.
 *
 * Custo: 1 leitura por sessão, e só para quem tem o recurso (plano pago). Respostas e vencidos
 * saem numa gravação.
 */
import { ref, watch } from 'vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import { usePlano } from '@/composables/usePlano'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { apagarComecados, lerAddon } from '@/repositorios/addon'
import { imagem } from '@/services/tmdb/imagens'
import { comecadoJaVisto, detalheDoComecado, midiaDoComecado, nomeDoApp, separarComecados } from '@/utils/comecadosFora'
import { tempoRelativo } from '@/utils/midia'

/* a leitura vale pela sessão: voltar para a Início não lê de novo */
let comecados = null

const plano = usePlano()
const conta = useContaStore()
const historico = useHistoricoStore()
const ui = useUiStore()
const itens = ref([])

function atualizar() {
  const { perguntar, descartar } = separarComecados(comecados || {}, { jaVisto: (item) => comecadoJaVisto(item, historico) })
  itens.value = perguntar
  if (descartar.length) {
    descartar.forEach((chave) => delete comecados[chave])
    apagarComecados(descartar).catch(() => {})
  }
}

watch(() => conta.pareceGoogle && plano.pode('conectarApps'), async (pode) => {
  if (!pode) return
  if (!comecados) {
    try { comecados = (await lerAddon()).comecados } catch { comecados = {} }
  }
  atualizar()
}, { immediate: true })

function responder(item, terminou) {
  if (terminou) {
    const midia = midiaDoComecado(item)
    if (item.tipo === 'serie') historico.marcarEpisodio(midia.chave, Number(item.temporada), Number(item.episodio), midia)
    else historico.marcar(midia, 'hoje')
    ui.avisar('Marcado como visto ✓')
  }
  delete comecados[item.chave]
  apagarComecados([item.chave]).catch(() => {})
  atualizar()
}
</script>

<template>
  <section v-if="itens.length" class="terminou-fora" aria-labelledby="terminou-fora-titulo">
    <CabecalhoSecao id="terminou-fora" titulo="Terminou de ver?" icone="✓" :setas="false" />
    <div class="d-grid gap-sx">
      <article v-for="item in itens" :key="item.chave" class="terminou-item d-flex align-center flex-wrap gap-default p-sx radius-default">
        <img v-if="item.poster" class="terminou-poster radius-sx" :src="imagem(item.poster, 'p')" :alt="`Pôster de ${item.titulo}`" width="40" height="60" loading="lazy" />
        <div class="terminou-textos">
          <strong class="d-block">{{ item.titulo }}</strong>
          <span class="terminou-detalhe txt-color-muted">
            {{ detalheDoComecado(item) }} · aberto no {{ nomeDoApp(item.app) }} {{ tempoRelativo(item.quando) }}
          </span>
        </div>
        <div class="terminou-acoes d-flex align-center gap-sx">
          <button class="btn-principal pequeno" type="button" @click="responder(item, true)">Terminei</button>
          <button class="btn-secundario pequeno" type="button" @click="responder(item, false)">Ainda não</button>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.terminou-fora { margin-bottom: 32px; }
.terminou-item {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
}
.terminou-poster { flex: 0 0 40px; width: 40px; height: 60px; object-fit: cover; background: var(--ink-2); }
.terminou-textos { flex: 1 1 160px; min-width: 0; }
.terminou-textos strong { overflow: hidden; color: var(--cream); font-size: 0.875rem; text-overflow: ellipsis; white-space: nowrap; }
.terminou-detalhe { font-size: 0.75rem; }
/* celular: os botões descem e dividem a largura */
@media (max-width: 560px) {
  .terminou-acoes { flex: 1 1 100%; }
  .terminou-acoes :is(.btn-principal, .btn-secundario) { flex: 1 1 0; justify-content: center; }
}
</style>
