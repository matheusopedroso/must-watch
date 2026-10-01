<script setup>
import ModalBase from '@/components/ModalBase.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import { imagem } from '@/services/tmdb'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { rotuloTemporadas } from '@/utils/temporadas'
import { usePessoasStore } from '@/stores/pessoas'
import { computed, watch } from 'vue'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  obra: { type: Object, default: null },
  lista: { type: Array, default: () => [] },
  fonte: { type: Object, default: null },
  carregando: { type: Boolean, default: false },
})
const emit = defineEmits(['abrir', 'fechar'])
const pessoas = usePessoasStore()
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
const subtitulo = computed(() => {
  const tipo = props.obra?.tipo === 'serie' ? 'Série' : 'Filme'
  return [props.obra?.ano, tipo, `${props.lista.length} ${props.lista.length === 1 ? 'dublador' : 'dubladores'}`].filter(Boolean).join(' · ')
})
watch(() => [props.aberto, props.lista], ([aberto, lista]) => {
  if (!aberto) return
  const ids = lista.map(idDaPessoa).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })
</script>

<template>
  <ModalBase :aberto="aberto" :camada="255" rotulo="Dubladores" @fechar="emit('fechar')">
    <div v-if="obra" class="topo">
      <img v-if="obra.poster" class="poster" :src="imagem(obra.poster, 'm')" :alt="`Pôster de ${obra.titulo}`" />
      <div v-else class="poster sem-poster">sem pôster</div>
      <div>
        <h2 class="titulo">{{ obra.titulo }}</h2>
        <p class="descricao">{{ subtitulo }}</p>
      </div>
    </div>

    <div v-if="carregando" class="carregando">Carregando dubladores…</div>
    <div v-else-if="lista.length" class="lista">
      <button
        v-for="d in lista"
        :key="d._chave || idDaPessoa(d) || d.nome"
        class="item"
        type="button"
        :disabled="!idDaPessoa(d)"
        @click="emit('abrir', d)"
      >
        <img v-if="fotoDe(d)" :src="imagem(fotoDe(d), 'm')" :alt="d.nome" />
        <div v-else class="sem-foto" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></div>
        <div class="info">
          <strong>{{ d.nome }}</strong>
          <span v-if="d.atores?.length" class="extra">{{ d.atores.join(' · ') }}</span>
          <span v-if="d.estudio || d.temporadas?.length" class="extra gold">{{ [rotuloTemporadas(d.temporadas), d.estudio].filter(Boolean).join(' · ') }}</span>
          <span v-if="d.observacao" class="obs">{{ d.observacao }}</span>
        </div>
        <svg v-if="idDaPessoa(d)" class="seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </button>
    </div>
    <p v-else class="vazio">Nenhum dublador cadastrado para este trabalho.</p>

    <CreditoDublagem :url="fonte?.url || ''" />
  </ModalBase>
</template>

<style scoped>
.topo { display: flex; align-items: center; gap: 14px; margin: 4px 36px 18px 0; }
.poster { width: 56px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; background: var(--ink-2); flex: 0 0 auto; }
.sem-poster { display: grid; place-items: center; color: var(--muted); font-size: 8px; }
.titulo { margin: 0; font-family: var(--display); font-size: 24px; line-height: 1.1; }
.descricao { margin: 4px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
.lista { display: grid; gap: 8px; max-height: min(55vh, 520px); overflow-y: auto; overscroll-behavior: contain; }
.item { display: grid; grid-template-columns: 46px minmax(0,1fr) auto; align-items: center; gap: 12px; width: 100%; padding: 8px; border: 1px solid rgba(244,237,224,0.08); border-radius: 12px; background: rgba(244,237,224,0.03); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.item:hover:not(:disabled) { border-color: rgba(232,184,75,0.46); background: rgba(232,184,75,0.07); }
.item:disabled { cursor: default; }
.item img, .sem-foto { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; }
.sem-foto svg { width: 20px; height: 20px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.info { min-width: 0; display: grid; gap: 2px; }
.info strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.extra, .obs { color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.extra.gold { color: var(--gold); }
.obs { font-style: italic; }
.seta { width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.carregando, .vazio { color: var(--muted); font-size: 12px; text-align: center; padding: 20px 0; }
</style>
