<script setup>
/*
 * Passa dublagens do estúdio da página para outro estúdio, em lote.
 * Uso típico: estúdio duplicado ("Dublavideo" x "Dublavídeo") ou nome errado da importação.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { imagem } from '@/services/tmdb'
import { limparNomeEstudio, slugEstudio } from '@/services/firebase'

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

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  destino.value = ''
  marcadas.value = new Set(props.obras.map((o) => o.chave))
  desativarOrigem.value = true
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
  })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Transferir dublagens" @fechar="emit('fechar')">
    <h2 class="titulo">Transferir dublagens</h2>
    <p class="descricao">
      Os dubladores marcados como <b>{{ origem?.nome }}</b> nos títulos selecionados passam para o estúdio escolhido.
    </p>

    <label class="rotulo">Estúdio de destino</label>
    <SeletorEstudio v-model="destino" />
    <p v-if="mesmoEstudio" class="erro">Escolha um estúdio diferente deste.</p>

    <div class="previa-topo">
      <span>{{ marcadas.size }} de {{ obras.length }} títulos</span>
      <div class="atalhos">
        <button type="button" @click="marcar(true)">Todos</button>
        <button type="button" @click="marcar(false)">Nenhum</button>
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

    <label v-if="todas" class="opcao">
      <input v-model="desativarOrigem" type="checkbox" />
      <span>Desativar <b>{{ origem?.nome }}</b> depois (some do seletor; pode ser reativado)</span>
    </label>

    <div class="acoes">
      <button class="btn gray small" type="button" :disabled="salvando" @click="emit('fechar')">Cancelar</button>
      <button class="btn primary small" type="button" :disabled="!podeConfirmar" @click="confirmar">
        {{ salvando ? 'Transferindo…' : `Transferir ${marcadas.size} ${marcadas.size === 1 ? 'título' : 'títulos'}` }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 24px; line-height: 1.1; text-align: center; }
.descricao { margin: 0 0 18px; color: var(--muted); font-size: 12px; text-align: center; line-height: 1.5; }
.descricao b { color: var(--cream); }
.rotulo { display: block; margin-bottom: 6px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.erro { font-size: 12px; color: #d98a78; margin: 8px 4px 0; }
.previa-topo { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 16px 2px 8px; color: var(--muted); font-size: 12px; }
.atalhos { display: flex; gap: 6px; }
.atalhos button {
  padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14); background: none;
  color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; cursor: pointer;
}
.atalhos button:hover { color: var(--gold); border-color: rgba(232, 184, 75, 0.5); }
.previa { display: grid; gap: 6px; max-height: min(40vh, 400px); overflow-y: auto; overscroll-behavior: contain; }
.previa-item {
  display: grid; grid-template-columns: auto 34px minmax(0, 1fr); align-items: center; gap: 10px;
  padding: 8px 10px; border-radius: 12px; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.previa-item.marcada { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.06); }
.previa-item input, .opcao input { accent-color: var(--gold); width: 16px; height: 16px; flex: 0 0 auto; }
.previa-item img, .sem-poster { width: 34px; aspect-ratio: 2 / 3; border-radius: 6px; object-fit: cover; background: var(--ink-2); }
.previa-info { min-width: 0; display: grid; gap: 1px; }
.previa-info strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.previa-info span { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opcao { display: flex; align-items: center; gap: 8px; margin-top: 14px; color: var(--muted); font-size: 12px; cursor: pointer; }
.opcao b { color: var(--cream); }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
</style>
