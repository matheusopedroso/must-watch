<script setup>
/*
 * 1ª etapa do "Importar dublagem": uma aba por fonte (wiki, DubLanet, AniList, colar), cada uma só com o que
 * ela achou. Só mostra e avisa: quem busca, lê e monta a prévia é o ModalImportarDublagem.
 */
import Abas from '@/components/Abas.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import IconeApp from '@/components/IconeApp.vue'
import { WIKI_NOME } from '@/utils/fontes'
import { soLinkDublanet } from '@/utils/fichaDublanet'
import { detalheDoCandidato, soLinkAnime } from '@/utils/fichaAnilist'
import { computed } from 'vue'

const props = defineProps({
  aba: { type: String, required: true },
  abas: { type: Array, required: true },
  paginas: { type: Array, default: () => [] },
  topicos: { type: Array, default: () => [] },
  candidatos: { type: Array, default: () => [] },
  buscando: { type: Boolean, default: false },
  processando: { type: Boolean, default: false },
})
const emit = defineEmits(['update:aba', 'buscar', 'pagina', 'topico', 'anime', 'colar'])
const termo = defineModel('termo', { type: String, default: '' })
const textoColado = defineModel('texto', { type: String, default: '' })

// o botão diz o que vai acontecer com o que foi colado
const textoDoBotao = computed(() => {
  const t = textoColado.value.trim()
  if (soLinkDublanet(t)) return 'Buscar no DubLanet'
  if (soLinkAnime(t)) return 'Buscar no AniList'
  return 'Ler texto'
})
</script>

<template>
  <Abas :model-value="props.aba" :abas="abas" esquerda rotulo="Fonte da dublagem" class="m-b-default" @update:model-value="emit('update:aba', $event)" />

  <div v-if="aba === 'wiki'" class="d-grid gap-default">
    <div class="d-flex gap-sx">
      <input v-model="termo" class="campo campo-busca" type="search" placeholder="Nome da página na wiki" @keydown.enter.prevent="emit('buscar')" />
      <button class="btn-principal" type="button" :disabled="buscando" @click="emit('buscar')">{{ buscando ? 'Buscando…' : 'Buscar' }}</button>
    </div>
    <div v-if="paginas.length" class="achados">
      <button v-for="p in paginas" :key="p.titulo" class="achado" type="button" :disabled="processando" @click="emit('pagina', p)">
        <span class="d-grid"><span>{{ p.titulo }}</span><small class="txt-color-muted">Página da {{ WIKI_NOME }}</small></span>
        <IconeApp nome="seta-direita" />
      </button>
    </div>
    <EstadoVazio v-else-if="!buscando" compacto texto="Nenhuma página encontrada. Tente outro nome, ou as outras fontes." />
  </div>

  <div v-else-if="aba === 'dublanet'">
    <!-- os tópicos do DubLanet deste título (o índice do GitHub Actions) -->
    <div v-if="topicos.length" class="achados">
      <button v-for="t in topicos" :key="t.tid" class="achado" type="button" :disabled="processando" @click="emit('topico', t.tid)">
        <span class="d-grid"><span>{{ t.titulo }}</span><small class="txt-color-muted">Tópico do DubLanet</small></span>
        <IconeApp nome="seta-direita" />
      </button>
    </div>
    <EstadoVazio v-else compacto texto="Nenhum tópico no índice do DubLanet. Achou no fórum? Cole o link na aba Colar." />
  </div>

  <div v-else-if="aba === 'anilist'">
    <!-- anime: os animes achados no AniList (o mais provável primeiro) -->
    <div v-if="candidatos.length" class="achados">
      <button v-for="c in candidatos" :key="c.id" class="achado" type="button" :disabled="processando" @click="emit('anime', { anilist: c.id })">
        <span class="d-grid">
          <span>{{ c.titulo }}<b v-if="c.provavel" class="provavel"> · mais provável</b></span>
          <small class="txt-color-muted">{{ detalheDoCandidato(c) || 'AniList' }}</small>
        </span>
        <IconeApp nome="seta-direita" />
      </button>
    </div>
    <EstadoVazio v-else compacto texto="Nenhum anime achado no AniList. Cole o link do AniList ou do MyAnimeList na aba Colar." />
  </div>

  <div v-else class="d-grid gap-sx">
    <textarea
      v-model="textoColado"
      class="campo area"
      rows="8"
      placeholder="Cole a ficha de dublagem, o código da página da wiki ou um link:&#10;&#10;https://www.dublanet.com.br/comunidade/showthread.php?tid=43616&#10;https://anilist.co/anime/20&#10;&#10;ESTÚDIO: UniDub&#10;Ator (Personagem): Dublador"
    ></textarea>
    <button class="btn-principal w-full" type="button" :aria-busy="processando" :disabled="processando || !textoColado.trim()" @click="emit('colar')">
      {{ textoDoBotao }}
    </button>
  </div>
</template>

<style scoped>
.campo-busca { flex: 1; min-width: 0; }
.campo-busca + .btn-principal { flex: 0 0 auto; }
.area { border-radius: 16px; resize: vertical; font-family: ui-monospace, monospace; font-size: 0.7188rem; }
.provavel { color: var(--gold); font-weight: 600; }
.achados { display: grid; gap: 8px; max-height: 320px; overflow-y: auto; }
.achado {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%;
  padding: 8px 16px; border-radius: 12px; font: inherit; font-size: 0.8125rem; color: var(--cream); text-align: left; cursor: pointer;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.achado:hover:not(:disabled) { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); }
.achado:disabled { opacity: 0.55; cursor: default; }
.achado :deep(svg) { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--muted); stroke-width: 1.8; }
</style>
