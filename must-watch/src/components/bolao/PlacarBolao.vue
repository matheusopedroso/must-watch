<script setup>
/*
 * Um placar do Bolão do Oscar: o geral (bolao/{ano}.ranking) ou o de um grupo (bolaoGrupos/{codigo}
 * .placar). Posição, foto, nome, acertos e pontos; a sua linha em destaque. Com `palpites` (o placar
 * do grupo, depois da cerimônia), tocar numa pessoa mostra os palpites dela.
 */
import { ref } from 'vue'
import { plural } from '@/utils/numeros'

defineProps({
  linhas: { type: Array, default: () => [] }, // [{ uid, nome, foto, pontos, acertos, posicao, palpites? }]
  eu: { type: String, default: '' },
  categorias: { type: Array, default: () => [] }, // para o nome do indicado nos palpites abertos
})
const aberto = ref('')
const nomeDoIndicado = (categorias, chave, id) => {
  const i = categorias.find((c) => c.chave === chave)?.indicados.find((x) => x.id === id)
  return i ? [i.pessoa, i.obra?.titulo].filter(Boolean).join(' · ') : '—'
}
</script>

<template>
  <ol class="placar d-grid gap-sx lista-limpa m-0">
    <li v-for="l in linhas" :key="l.uid" class="linha radius-default" :class="{ minha: l.uid === eu }">
      <component
        :is="l.palpites ? 'button' : 'div'"
        class="cabeca d-flex align-center gap-default p-sx w-full"
        :type="l.palpites ? 'button' : undefined"
        :aria-expanded="l.palpites ? aberto === l.uid : undefined"
        @click="l.palpites && (aberto = aberto === l.uid ? '' : l.uid)"
      >
        <span class="posicao">{{ l.posicao }}º</span>
        <img v-if="l.foto" class="foto radius-full" :src="l.foto" alt="" referrerpolicy="no-referrer" loading="lazy" />
        <span v-else class="foto radius-full flex-center" aria-hidden="true">{{ (l.nome || '?').slice(0, 1) }}</span>
        <span class="nome">{{ l.nome }}<template v-if="l.uid === eu"> (você)</template></span>
        <span class="acertos txt-color-muted">{{ plural(l.acertos, 'acerto', 'acertos') }}</span>
        <strong class="pontos">{{ plural(l.pontos, 'pt', 'pts') }}</strong>
      </component>
      <ul v-if="l.palpites && aberto === l.uid" class="palpites d-grid gap-sx lista-limpa m-0 p-sx">
        <li v-for="c in categorias.filter((x) => l.palpites[x.chave])" :key="c.chave" class="d-flex gap-sx">
          <span class="txt-color-muted">{{ c.nome }}:</span> {{ nomeDoIndicado(categorias, c.chave, l.palpites[c.chave]) }}
        </li>
        <li v-if="!Object.keys(l.palpites).length" class="txt-color-muted">Sem palpites.</li>
      </ul>
    </li>
  </ol>
</template>

<style scoped>
.linha { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); }
.linha.minha { border-color: rgba(var(--gold-rgb), 0.55); background: rgba(var(--gold-rgb), 0.08); }
.cabeca { border: 0; background: none; color: inherit; font: inherit; text-align: left; }
button.cabeca { cursor: pointer; }
.posicao { flex: 0 0 32px; color: var(--gold); font-family: var(--display); font-size: 1rem; text-align: center; }
.foto { flex: 0 0 32px; width: 32px; height: 32px; object-fit: cover; background: var(--ink-2); font-size: 0.875rem; font-weight: 800; }
.nome { flex: 1 1 auto; min-width: 0; overflow: hidden; font-size: 0.875rem; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.acertos { font-size: var(--texto-min); white-space: nowrap; }
.pontos { flex: 0 0 auto; min-width: 56px; font-size: 0.875rem; text-align: right; }
.palpites { font-size: 0.8125rem; border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
@media (max-width: 560px) {
  .acertos { display: none; }
}
</style>
