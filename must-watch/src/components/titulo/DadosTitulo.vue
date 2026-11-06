<script setup>
/*
 * A linha de dados do banner do título (views/DetalhesView.vue): classificação, ano, temporadas
 * ou duração, o aviso de cena pós-créditos e as notas de fora (IMDb, Rotten Tomatoes, Metacritic,
 * TMDB). Enquanto os detalhes completos não chegam, as notas são uma linha fina de esqueleto, da
 * mesma altura. As regras: utils/titulo.js (metaDoTitulo, corMetacritic) e utils/cenasCreditos.js.
 *   <DadosTitulo :midia="midia" :carregando="carregandoNotas" />
 */
import { computed } from 'vue'
import { corMetacritic, metaDoTitulo } from '@/utils/titulo'
import { rotuloCreditos } from '@/utils/cenasCreditos'
import { numero } from '@/utils/numeros'
import SeloClassificacao from '@/components/SeloClassificacao.vue'

const props = defineProps({
  midia: { type: Object, required: true },
  carregando: { type: Boolean, default: false }, // as notas ainda não chegaram
})

const meta = computed(() => metaDoTitulo(props.midia, { curto: true }))
// "tem cena pós-créditos?" (palavras-chave do TMDB)
const creditos = computed(() => rotuloCreditos(props.midia?.cenasCreditos))
</script>

<template>
  <div class="dados d-flex flex-wrap align-center">
    <div class="hero-meta">
      <SeloClassificacao v-if="midia.classificacao" :codigo="midia.classificacao.codigo" contorno />
      <span v-for="item in meta" :key="item">{{ item }}</span>
      <span v-if="creditos" class="pos-creditos d-inline-flex align-center gap-sx" :title="creditos.longo" :aria-label="creditos.longo">
        <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v10H4z" /><path d="M8 7l2-3M14 7l2-3" /><path d="M10 10.5v3l2.6-1.5z" /></svg>
        {{ creditos.curto }}
      </span>
    </div>

    <!-- notas numa linha discreta abaixo do título: ícone da fonte + número.
         Enquanto os detalhes completos não chegam, uma linha fina de esqueleto (mesma altura). -->
    <div v-if="carregando" class="notas-linha" aria-busy="true" aria-label="Carregando notas">
      <span v-for="n in 3" :key="n" class="esqueleto nota-esq"></span>
    </div>
    <div v-else-if="midia.notaImdb || midia.nota || midia.rottenTomatoes != null || midia.metacritic != null" class="notas-linha">
      <span
        v-if="midia.notaImdb"
        class="nota-item"
        :title="midia.votosImdb ? `IMDb: ${numero(midia.votosImdb)} votos` : 'IMDb'"
      >
        <svg role="img" class="logo-nota" viewBox="0 0 32 16" aria-label="IMDb"><rect width="32" height="16" rx="3" fill="#f5c518" /><text x="16" y="12" text-anchor="middle" font-size="10" font-weight="900" font-family="Arial, sans-serif" fill="#000">IMDb</text></svg>
        {{ midia.notaImdb }}
      </span>
      <span v-if="midia.rottenTomatoes != null" class="nota-item" title="Rotten Tomatoes: % de críticas positivas">
        <svg aria-hidden="true" v-if="midia.rottenTomatoes >= 60" class="logo-nota redondo" viewBox="0 0 16 16" aria-label="Rotten Tomatoes (fresco)"><circle cx="8" cy="9" r="6.5" fill="#fa320a" /><path d="M5 3.2c1.2.4 2 .2 3-.8.8 1 1.8 1.2 3 .8-.5 1-1.6 1.5-3 1.4-1.4.1-2.5-.4-3-1.4Z" fill="#00912d" /></svg>
        <svg role="img" v-else class="logo-nota redondo" viewBox="0 0 16 16" aria-label="Rotten Tomatoes (podre)"><path d="M8 2.5l1.6 3 3.3-.6-1.4 3 2.5 2.3-3.3.4L9.8 14 8 11.3 6.2 14l-.9-3.4L2 10.2l2.5-2.3-1.4-3 3.3.6Z" fill="#0ac855" /></svg>
        {{ midia.rottenTomatoes }}%
      </span>
      <span v-if="midia.metacritic != null" class="nota-item" title="Metacritic: média da crítica (0 a 100)">
        <span class="nota-meta" :class="corMetacritic(midia.metacritic)">{{ midia.metacritic }}</span>
        <span class="nota-rotulo">Metacritic</span>
      </span>
      <span v-if="midia.nota" class="nota-item" title="TMDB: média dos usuários">
        <svg role="img" class="logo-nota" viewBox="0 0 32 16" aria-label="TMDB"><rect width="32" height="16" rx="3" fill="#0d253f" /><text x="16" y="12" text-anchor="middle" font-size="9" font-weight="900" font-family="Arial, sans-serif" fill="#01b4e4">TMDB</text></svg>
        {{ Number(midia.nota).toFixed(1) }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  color: rgba(var(--cream-rgb), 0.78);
  font-size: var(--texto-min);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
/* "Pós-créditos": o mesmo formato da classificação, em dourado (é um aviso para esperar) */
.pos-creditos {
  color: var(--gold); font-weight: 800;
  border: 1px solid rgba(var(--gold-rgb), 0.45); border-radius: var(--raio-sx); padding: 4px 8px;
}
.pos-creditos svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
/* linha de notas (ícone + número, discreta) */
.notas-linha { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-height: 22px; }
/* dados e notas lado a lado, separados por um ponto */
.dados { gap: 8px 16px; }
.dados .notas-linha:not(:first-child)::before { content: '·'; color: var(--muted); }
.nota-item {
  display: inline-flex; align-items: center; gap: 8px;
  color: var(--cream); font-family: var(--ui); font-size: 0.875rem; font-weight: 800;
  animation: nota-entra 0.25s ease-out both;
}
.logo-nota { width: 30px; height: 15px; flex: 0 0 auto; }
.logo-nota.redondo { width: 16px; height: 16px; }
.nota-rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 600; }
.nota-meta {
  display: inline-grid; place-items: center; min-width: 22px; height: 18px; padding: 0 4px; border-radius: var(--raio-sx);
  color: #fff; font-size: var(--texto-min); font-weight: 800;
}
.nota-meta.boa { background: var(--metacritic-boa); }
.nota-meta.media { background: var(--metacritic-media); color: var(--sobre-destaque); }
.nota-meta.ruim { background: var(--metacritic-ruim); }
.nota-esq { display: inline-block; width: 52px; height: 16px; border-radius: var(--raio-sx); }
@keyframes nota-entra { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .nota-item { animation: none; } }
/* tablet: uma coluna, alinhada à esquerda */
@media (max-width: 760px) {
  .hero-meta { justify-content: flex-start; }
}
/*
 * celular: centralizado (o resto do topo vem do _hero-celular.scss), e as notas sempre na linha de
 * baixo. Lado a lado, o esqueleto (3 blocos) quebrava a linha e as notas de verdade (às vezes só
 * uma) cabiam na mesma: tudo embaixo subia 32px quando elas chegavam.
 */
@media (max-width: 560px) {
  .dados { flex-direction: column; align-items: center; }
  .dados .notas-linha:not(:first-child)::before { content: none; }
  .nota-item { font-size: 0.7812rem; }
  .logo-nota { width: 26px; height: 13px; }
}
</style>
