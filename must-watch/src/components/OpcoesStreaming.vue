<script setup>
/*
 * As opções de "Onde assistir" com link direto (utils/opcoesStreaming.js): uma linha por streaming,
 * que abre o título no app dele. Mostra se é assinatura, canal ou aluguel/compra (com preço), o selo
 * "Dublado" (quando o áudio em português do Brasil está na lista) e "Sai em 17/01" quando a saída
 * está perto. Sem o português na lista NÃO diz "sem dublagem": a lista da API às vezes falha.
 */
import { computed } from 'vue'
import { dataCurtaDeSaida, linhasDeStreaming } from '@/utils/opcoesStreaming'

const props = defineProps({ opcoes: { type: Array, default: () => [] } })
const linhas = computed(() => linhasDeStreaming(props.opcoes))
</script>

<template>
  <ul class="opcoes d-grid gap-sx">
    <li v-for="l in linhas" :key="l.chave">
      <a
        class="opcao d-flex align-center gap-default p-sx radius-default"
        :href="l.link"
        target="_blank"
        rel="noopener"
        :aria-label="`Abrir no ${l.canal ? `${l.canal.nome} (${l.servico.nome})` : l.servico.nome}`"
      >
        <span class="marca d-flex align-center">
          <img v-if="(l.canal || l.servico).logo" :src="(l.canal || l.servico).logo" :alt="(l.canal || l.servico).nome" loading="lazy" />
          <strong v-else>{{ (l.canal || l.servico).nome }}</strong>
        </span>
        <span class="info">
          <span class="d-block">{{ l.rotulos.join(' · ') }}</span>
          <span v-if="l.saiEm" class="sai d-block">Sai em {{ dataCurtaDeSaida(l.saiEm) }}</span>
        </span>
        <span v-if="l.dublado" class="dublado radius-pilula" title="Tem áudio em português do Brasil">Dublado</span>
        <svg class="seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
      </a>
    </li>
  </ul>
</template>

<style scoped>
.opcoes { margin: 0 0 16px; padding: 0; list-style: none; }
.opcao {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream);
  text-decoration: none;
  transition: border-color 0.15s, background 0.15s;
}
.opcao:hover, .opcao:focus-visible { border-color: rgba(var(--gold-rgb), 0.5); background: rgba(var(--cream-rgb), 0.06); outline: none; }
.marca { flex: 0 0 88px; height: 24px; }
.marca img { max-width: 88px; max-height: 24px; object-fit: contain; }
.marca strong { font-size: 12px; }
.info { flex: 1 1 auto; min-width: 0; font-size: 12px; line-height: 1.4; color: var(--muted); }
.sai { color: var(--gold); font-weight: 700; }
.dublado {
  flex: 0 0 auto; padding: 2px 8px; border: 1px solid rgba(var(--teal-rgb), 0.5);
  color: var(--teal); font-size: 10.5px; font-weight: 800; letter-spacing: 0.04em;
}
.seta { flex: 0 0 16px; width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
