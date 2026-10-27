<script setup>
/*
 * Página do título → aba Novidades: o que aconteceu ou vai acontecer com a obra (trailers novos,
 * temporadas, próximo episódio, estreia nos cinemas e no digital, a dublagem que chegou ao app).
 * A lista vem pronta de utils/novidadesTitulo.js (montada com o que a página já carregou).
 * Cada item leva para onde faz sentido: o vídeo abre no player, a temporada e o episódio abrem a
 * página deles, a dublagem vai para a aba Elenco.
 */
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  midia: { type: Object, required: true },
  novidades: { type: Array, default: () => [] },
})
const emit = defineEmits(['ver-elenco'])
const ui = useUiStore()

const ICONE = { video: 'assistir', temporada: 'tela', episodio: 'tela', fim: 'visto', cinema: 'estrela', digital: 'tela', dublagem: 'microfone' }
const destino = (n) => {
  if (n.tipo === 'temporada') return { name: 'temporada', params: { serieId: props.midia.id, temporada: n.temporada } }
  if (n.tipo === 'episodio') return { name: 'episodio', params: { serieId: props.midia.id, temporada: n.temporada, episodio: n.episodio } }
  return null
}
function abrir(n) {
  if (n.video) ui.abrirTrailer({ chave: n.video.chave, nome: n.video.nome, rotulo: n.video.rotulo }, props.midia.titulo)
  else if (n.tipo === 'dublagem') emit('ver-elenco')
}
const temAcao = (n) => Boolean(n.video) || n.tipo === 'dublagem'
const futura = (n) => n.dias > 0
</script>

<template>
  <section class="painel novidades d-grid gap-sx" aria-label="Novidades do título">
    <template v-for="n in novidades" :key="n.id">
      <component
        :is="destino(n) ? RouterLink : temAcao(n) ? 'button' : 'div'"
        class="novidade d-flex align-center gap-default p-default radius-default"
        :class="{ clicavel: destino(n) || temAcao(n), futura: futura(n) }"
        v-bind="destino(n) ? { to: destino(n) } : temAcao(n) ? { type: 'button' } : {}"
        @click="!destino(n) && abrir(n)"
      >
        <span class="icone d-grid radius-sx" aria-hidden="true"><IconeApp :nome="ICONE[n.tipo] || 'estrela'" /></span>
        <span class="textos d-grid">
          <strong class="titulo">{{ n.titulo }}</strong>
          <span v-if="n.detalhe" class="detalhe txt-color-muted">{{ n.detalhe }}</span>
        </span>
        <span class="quando" :class="{ 'txt-color-golden': futura(n), 'txt-color-muted': !futura(n) }">{{ n.quando }}</span>
      </component>
    </template>
    <p class="nota txt-color-muted">Trailers, datas e temporadas vêm do TMDB; a dublagem, da ficha do app.</p>
  </section>
</template>

<style scoped>
.novidade {
  width: 100%;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  font: inherit;
  text-align: left;
  text-decoration: none;
}
.novidade.clicavel { cursor: pointer; transition: border-color 0.2s, background 0.2s; }
.novidade.clicavel:hover { border-color: rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.06); }
/* o que ainda vai acontecer ganha a borda dourada */
.novidade.futura { border-color: rgba(var(--gold-rgb), 0.3); }
.icone { flex: 0 0 40px; place-items: center; width: 40px; height: 40px; background: rgba(var(--gold-rgb), 0.1); color: var(--gold); }
.icone svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.textos { flex: 1; min-width: 0; }
.titulo { font-family: var(--ui); font-size: 14px; line-height: 1.3; }
.detalhe { font-size: 12px; line-height: 1.5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quando { flex: 0 0 auto; font-family: var(--ui); font-size: 12px; font-weight: 700; }
.nota { margin: 8px 0 0; font-size: 11px; }
</style>
