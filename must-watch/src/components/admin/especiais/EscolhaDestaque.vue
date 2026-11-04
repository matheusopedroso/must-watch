<script setup>
/*
 * Admin → Especiais → o título em destaque da página (DestaqueEspecial.vue): os pôsteres dos
 * títulos da página (os escolhidos à mão e os das partes automáticas, pelo mesmo discover das
 * seções, em cache) para tocar e escolher, ou qualquer outro pela busca. Escolhido, o "por que
 * ver" (opcional; sem ele, vale a sinopse).
 *   <EscolhaDestaque v-model:em-destaque="especial.emDestaque" :especial="especial" />
 */
import { computed } from 'vue'
import CampoBusca from './CampoBusca.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useAutomaticosDoEspecial } from '@/composables/useAutomaticosDoEspecial'
import { MAX_TEXTO_DESTAQUE, itemManual } from '@/utils/especiais'

const props = defineProps({
  especial: { type: Object, required: true },
})
const emDestaque = defineModel('emDestaque', { type: Object, default: null })

const { automaticos } = useAutomaticosDoEspecial(() => props.especial.secoes, { espera: 800 })
const candidatos = computed(() => {
  const todos = [...(props.especial.secoes || []).flatMap((s) => s.titulos || []), ...automaticos.value]
  return todos.filter((t, i) => t?.chave && t.poster && todos.findIndex((x) => x.chave === t.chave) === i).slice(0, 30)
})

function escolher(m) {
  const item = itemManual(m)
  if (item) emDestaque.value = item
}
async function buscarTitulos(texto) {
  const { buscar } = await import('@/services/tmdb/busca')
  return (await buscar(texto)).midias.map((m) => ({
    id: m.chave, nome: m.titulo, sub: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '), imagem: m.poster, valor: m,
  }))
}
</script>

<template>
  <div class="d-grid gap-sx">
    <span class="d-grid">
      <strong>Título em destaque <small class="aviso">(opcional)</small></strong>
      <small class="aviso">Um bloco grande antes das seções: a cena, o "por que ver", onde assistir e o Quero ver.</small>
    </span>

    <template v-if="emDestaque">
      <div class="escolhido d-flex align-center gap-sx p-sx radius-sx">
        <img v-if="emDestaque.poster" class="poster radius-sx" :src="imagem(emDestaque.poster, 'c')" alt="" />
        <span class="d-grid m-r-auto">
          <strong>{{ emDestaque.titulo }}</strong>
          <small class="aviso">{{ [emDestaque.tipo === 'serie' ? 'Série' : 'Filme', emDestaque.ano].filter(Boolean).join(' · ') }}</small>
        </span>
        <button class="btn-secundario pequeno" type="button" @click="emDestaque = null">Trocar</button>
      </div>
      <label class="d-grid gap-sx">
        <span class="rotulo">Por que ver ({{ (emDestaque.texto || '').length }}/{{ MAX_TEXTO_DESTAQUE }}; sem ele, vale a sinopse)</span>
        <textarea
          class="campo"
          rows="2"
          :maxlength="MAX_TEXTO_DESTAQUE"
          :value="emDestaque.texto || ''"
          placeholder="O slasher que criou as regras do gênero — e a trilha que ninguém esquece."
          @input="emDestaque = { ...emDestaque, texto: $event.target.value }"
        />
      </label>
    </template>

    <template v-else>
      <div v-if="candidatos.length" class="trilho d-flex gap-sx" role="list" aria-label="Títulos da página">
        <button v-for="t in candidatos" :key="t.chave" type="button" class="candidato p-0 radius-sx" role="listitem" :title="`${t.titulo}${t.ano ? ` (${t.ano})` : ''}`" @click="escolher(t)">
          <img :src="imagem(t.poster, 'c')" :alt="t.titulo" loading="lazy" />
        </button>
      </div>
      <small v-else class="aviso">Os títulos das seções aparecem aqui para escolher.</small>
      <CampoBusca :buscar="buscarTitulos" rotulo="Buscar o título em destaque" :placeholder="candidatos.length ? 'Ou busque outro título…' : 'Busque o título em destaque…'" imagens="poster" fechar-ao-escolher @escolher="escolher" />
    </template>
  </div>
</template>

<style scoped>
.aviso { color: var(--muted); font-size: 12px; font-weight: 400; }
.rotulo { color: var(--muted); font-size: 12px; font-weight: 700; }
.escolhido { border: 1px solid rgba(var(--gold-rgb), 0.4); background: rgba(var(--gold-rgb), 0.06); }
.poster { width: 40px; aspect-ratio: 2 / 3; object-fit: cover; }
textarea.campo { resize: vertical; font: inherit; }
.trilho { overflow-x: auto; padding-bottom: 8px; }
.candidato { flex: 0 0 auto; width: 72px; aspect-ratio: 2 / 3; overflow: hidden; border: 2px solid transparent; background: rgba(var(--cream-rgb), 0.06); cursor: pointer; }
.candidato img { width: 100%; height: 100%; object-fit: cover; }
.candidato:hover, .candidato:focus-visible { border-color: var(--gold); outline: none; }
</style>
