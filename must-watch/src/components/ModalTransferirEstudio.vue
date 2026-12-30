<script setup>
/*
 * Passa dublagens do estúdio da página para outro estúdio, em lote.
 * Uso típico: estúdio duplicado ("Dublavideo" x "Dublavídeo") ou nome errado da importação.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { imagem } from '@/services/tmdb/imagens'
import { limparNomeEstudio, slugEstudio } from '@/utils/nomeEstudio'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  origem: { type: Object, default: null }, // { id, nome }
  obras: { type: Array, default: () => [] }, // títulos do estúdio
  salvando: { type: Boolean, default: false },
})
const emit = defineEmits(['confirmar', 'fechar'])

const destino = ref('')
const marcadas = ref(new Set())
const desativarOrigem = ref(true)
// o que aconteceu com o nome (30/12/2026): 'errado' (duplicado, grafia) some de vez; 'mudou' (o mesmo estúdio com o
// nome antigo) fica em cada título como "Tecnisom (hoje Delart)" e em "Nomes anteriores"
const motivo = ref('errado')

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  destino.value = ''
  marcadas.value = new Set(props.obras.map((o) => o.chave))
  desativarOrigem.value = true
  motivo.value = 'errado'
})

const todas = computed(() => props.obras.length > 0 && marcadas.value.size === props.obras.length)
const mesmoEstudio = computed(() => Boolean(destino.value) && slugEstudio(destino.value) === props.origem?.id)
const podeConfirmar = computed(() => Boolean(limparNomeEstudio(destino.value)) && !mesmoEstudio.value && marcadas.value.size > 0 && !props.salvando)

function alternar(chave) {
  const novo = new Set(marcadas.value)
  if (novo.has(chave)) novo.delete(chave)
  else novo.add(chave)
  marcadas.value = novo
}
const marcar = (todasAsObras) => { marcadas.value = new Set(todasAsObras ? props.obras.map((o) => o.chave) : []) }

function confirmar() {
  if (!podeConfirmar.value) return
  emit('confirmar', {
    destino: limparNomeEstudio(destino.value),
    chaves: todas.value ? null : [...marcadas.value], // null = tudo (inclui registros antigos sem título)
    desativarOrigem: todas.value && desativarOrigem.value,
    mudouDeNome: motivo.value === 'mudou',
  })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Transferir dublagens" @fechar="emit('fechar')">
    <h2 class="titulo">Transferir dublagens</h2>
    <p class="descricao-modal">
      Os dubladores marcados como <b>{{ origem?.nome }}</b> nos títulos selecionados passam para o estúdio escolhido.
    </p>

    <label class="rotulo">Estúdio de destino</label>
    <SeletorEstudio v-model="destino" />
    <CaixaAviso v-if="mesmoEstudio" class="m-t-default" tipo="erro">Escolha um estúdio diferente deste.</CaixaAviso>

    <div class="previa-topo">
      <span>{{ marcadas.size }} de {{ obras.length }} títulos</span>
      <div class="atalhos">
        <button class="pilula" type="button" @click="marcar(true)">Todos</button>
        <button class="pilula" type="button" @click="marcar(false)">Nenhum</button>
      </div>
    </div>

    <div class="previa">
      <label v-for="o in obras" :key="o.chave" class="previa-item" :class="{ marcada: marcadas.has(o.chave) }">
        <input type="checkbox" :checked="marcadas.has(o.chave)" @change="alternar(o.chave)" />
        <img v-if="o.poster" :src="imagem(o.poster, 'm')" alt="" loading="lazy" />
        <div v-else class="sem-poster" aria-hidden="true"></div>
        <div class="previa-info">
          <strong>{{ o.titulo }}</strong>
          <span>
            {{ [o.ano, o.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}
            · {{ o.totalDubladores }} {{ o.totalDubladores === 1 ? 'dublador' : 'dubladores' }}
          </span>
        </div>
      </label>
    </div>

    <fieldset class="motivo">
      <legend class="rotulo">O que aconteceu com <b>{{ origem?.nome }}</b>?</legend>
      <label class="opcao">
        <input v-model="motivo" type="radio" value="errado" />
        <span><b>Nome errado ou duplicado</b> — o nome some de vez</span>
      </label>
      <label class="opcao">
        <input v-model="motivo" type="radio" value="mudou" />
        <span><b>O estúdio mudou de nome</b> — cada título mostra “{{ origem?.nome }} (hoje {{ destino || '…' }})” e o nome fica em “Nomes anteriores”</span>
      </label>
    </fieldset>

    <label v-if="todas" class="opcao">
      <input v-model="desativarOrigem" type="checkbox" />
      <span>Desativar <b>{{ origem?.nome }}</b> depois (some do seletor; pode ser reativado)</span>
    </label>

    <div class="acoes">
      <button class="btn-secundario medio" type="button" :disabled="salvando" @click="emit('fechar')">Cancelar</button>
      <button class="btn-principal medio" type="button" :disabled="!podeConfirmar" @click="confirmar">
        {{ salvando ? 'Transferindo…' : `Transferir ${marcadas.size} ${marcadas.size === 1 ? 'título' : 'títulos'}` }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.5rem; line-height: 1.1; text-align: center; }
.rotulo { display: block; margin-bottom: 8px; color: var(--muted); font-size: 0.75rem; letter-spacing: 0.1em; text-transform: uppercase; }
.atalhos { display: flex; gap: 8px; }
.sem-poster { width: 34px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; background: var(--ink-2); }
.opcao { display: flex; align-items: center; gap: 8px; margin-top: 16px; color: var(--muted); font-size: 0.75rem; cursor: pointer; }
.opcao b { color: var(--cream); }
.motivo { margin: 16px 0 0; padding: 0; border: 0; }
.motivo .opcao { margin-top: 8px; }
.motivo legend b { color: var(--cream); text-transform: none; letter-spacing: 0; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

/* aqui a prévia mostra pôsteres, não fotos */
.previa { max-height: min(40vh, 400px); }
.previa-item { grid-template-columns: auto 34px minmax(0, 1fr); }
.previa-item img { width: 34px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; background: var(--ink-2); }
</style>
