<script setup>
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import { imagem } from '@/services/tmdb/imagens'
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
      <img loading="lazy" v-if="obra.poster" class="poster" :src="imagem(obra.poster, 'm')" :alt="`Pôster de ${obra.titulo}`" />
      <div v-else class="poster sem-poster">sem pôster</div>
      <div>
        <h2 class="titulo">{{ obra.titulo }}</h2>
        <p class="descricao">{{ subtitulo }}</p>
      </div>
    </div>

    <Carregando v-if="carregando" texto="Carregando dubladores…" />
    <div v-else-if="lista.length" class="lista">
      <button
        v-for="d in lista"
        :key="d._chave || idDaPessoa(d) || d.nome"
        class="item"
        type="button"
        :disabled="!idDaPessoa(d)"
        @click="emit('abrir', d)"
      >
        <FotoPessoa :foto="fotoDe(d)" :pessoa-id="idDaPessoa(d)" :alt="d.nome" :tamanho="46" />
        <div class="info">
          <strong>{{ d.nome }}</strong>
          <span v-if="d.atores?.length" class="extra">{{ d.atores.join(' · ') }}</span>
          <span v-if="d.estudio || d.temporadas?.length" class="extra gold">{{ [rotuloTemporadas(d.temporadas), d.estudio].filter(Boolean).join(' · ') }}</span>
          <span v-if="d.observacao" class="obs">{{ d.observacao }}</span>
        </div>
        <IconeApp nome="seta-direita" v-if="idDaPessoa(d)" class="seta" />
      </button>
    </div>
    <EstadoVazio v-else compacto texto="Nenhum dublador cadastrado para este trabalho." />

    <CreditoDublagem :url="fonte?.url || ''" />
  </ModalBase>
</template>

<style scoped>
.topo { display: flex; align-items: center; gap: 16px; margin: 4px 40px 16px 0; }
.poster { width: 56px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; background: var(--ink-2); flex: 0 0 auto; }
.sem-poster { display: grid; place-items: center; color: var(--muted); font-size: 0.5rem; }
.titulo { margin: 0; font-family: var(--display); font-size: 1.5rem; line-height: 1.1; }
.descricao { margin: 4px 0 0; color: var(--muted); font-size: 0.75rem; line-height: 1.5; }
.lista { display: grid; gap: 8px; max-height: min(55vh, 520px); overflow-y: auto; overscroll-behavior: contain; }
.item { display: grid; grid-template-columns: 46px minmax(0,1fr) auto; align-items: center; gap: 16px; width: 100%; padding: 8px; border: 1px solid rgba(var(--cream-rgb), 0.08); border-radius: 12px; background: rgba(var(--cream-rgb), 0.03); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.item:hover:not(:disabled) { border-color: rgba(var(--gold-rgb),0.46); background: rgba(var(--gold-rgb),0.07); }
.item:disabled { cursor: default; }
.info { min-width: 0; display: grid; gap: 4px; }
.info strong { font-size: 0.8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.extra, .obs { color: var(--muted); font-size: 0.6875rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.extra.gold { color: var(--gold); }
.obs { font-style: italic; }
.seta { width: 16px; height: 16px; stroke: var(--muted); stroke-width: 1.8; }
.carregando, .vazio { color: var(--muted); font-size: 0.75rem; text-align: center; padding: 24px 0; }
</style>
