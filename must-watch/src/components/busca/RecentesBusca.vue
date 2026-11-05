<script setup>
/*
 * Os recentes da Busca: a lista que abre abaixo do campo (com foco e campo vazio). Buscas
 * recentes (tocar refaz a busca; × tira da lista) e os últimos títulos abertos.
 * Fica dentro do <form> do campo: o mousedown.prevent não tira o foco do campo ao tocar.
 */
import { imagem } from '@/services/tmdb/imagens'
import { useRecentesStore } from '@/stores/recentes'
import { useUiStore } from '@/stores/ui'

defineEmits(['refazer'])

const recentes = useRecentesStore()
const ui = useUiStore()
</script>

<template>
  <div class="recentes" role="listbox" aria-label="Recentes" @mousedown.prevent>
    <div class="recentes-topo">
      <span>Recentes</span>
      <button type="button" class="recentes-limpar" @click="recentes.limpar()">Limpar</button>
    </div>
    <div v-for="b in recentes.buscas" :key="`b-${b}`" class="recente">
      <button type="button" class="recente-acao" @click="$emit('refazer', b)">
        <svg class="recente-icone traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2" /><circle cx="12" cy="12" r="8" /></svg>
        <span class="recente-texto">{{ b }}</span>
      </button>
      <button type="button" class="recente-tirar" :aria-label="`Tirar “${b}” dos recentes`" @click="recentes.esquecerBusca(b)">×</button>
    </div>
    <button v-for="t in recentes.titulos.slice(0, 5)" :key="`t-${t.chave}`" v-pre-carregar="t" type="button" class="recente recente-acao" @click="ui.abrirDetalhes(t)">
      <img v-if="t.poster" class="recente-poster" :src="imagem(t.poster, 'p')" alt="" loading="lazy" />
      <span v-else class="recente-poster" aria-hidden="true"></span>
      <span class="recente-texto">{{ t.titulo }}<small v-if="t.ano"> · {{ t.ano }}</small></span>
    </button>
  </div>
</template>

<style scoped>
.recentes {
  position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 30; padding: 8px;
  border-radius: var(--raio); border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: rgba(var(--vidro-rgb), 0.97); backdrop-filter: blur(14px); box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5);
}
.recentes-topo { display: flex; justify-content: space-between; align-items: center; padding: 8px 8px 4px; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.recentes-limpar { border: 0; background: none; color: var(--muted); cursor: pointer; font: inherit; letter-spacing: 0.06em; }
.recentes-limpar:hover { color: var(--gold); }
.recente { display: flex; align-items: center; border-radius: var(--raio-sx); }
.recente:hover, .recente:focus-within { background: rgba(var(--cream-rgb), 0.06); }
.recente-acao {
  flex: 1; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px 8px; border: 0; border-radius: var(--raio-sx);
  background: none; color: var(--cream); cursor: pointer; font-family: var(--ui); font-size: 0.875rem; text-align: left;
}
/* títulos recentes são o próprio botão (não ficam dentro de .recente): largura inteira */
.recentes > .recente-acao { width: 100%; }
.recente-icone { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--muted); }
.recente-poster { width: 24px; height: 36px; flex: 0 0 auto; border-radius: var(--raio-sx); object-fit: cover; background: var(--ink-2); }
.recente-texto { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.recente-texto small { color: var(--muted); }
.recente-tirar { width: 36px; height: 36px; border: 0; background: none; color: var(--muted); cursor: pointer; font-size: 1.125rem; }
.recente-tirar:hover { color: var(--cream); }
</style>
