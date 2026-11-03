<script setup>
/*
 * Os grupos de amigos do Bolão do Oscar (views/BolaoView.vue): criar (um nome) ou entrar (o código de
 * 6 letras, ou o link ?grupo=), chamar os amigos e sair. Até a cerimônia, cada grupo mostra quem
 * está nele; depois, o placar do grupo com os palpites de cada um (components/bolao/PlacarBolao.vue).
 * Quem grava é functions/bolao.js (bolaoGrupo); aqui só os formulários.
 */
import { ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import PlacarBolao from './PlacarBolao.vue'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { linkDoGrupo, lerCodigoGrupo, MAX_GRUPOS } from '@/utils/bolao'
import { origemPublica } from '@/utils/dominio'
import { plural } from '@/utils/numeros'

const props = defineProps({
  ano: { type: Number, required: true },
  grupos: { type: Array, default: () => [] },
  fechado: { type: Boolean, default: false },
  eu: { type: String, default: '' },
  categorias: { type: Array, default: () => [] },
  ocupado: { type: Boolean, default: false },
})
const emit = defineEmits(['criar', 'entrar', 'sair'])

const nome = ref('')
const codigo = ref('')
const codigoValido = () => Boolean(lerCodigoGrupo(codigo.value))

function criar() {
  if (nome.value.trim().length < 2) return
  emit('criar', nome.value)
  nome.value = ''
}
function entrar() {
  if (!codigoValido()) return
  emit('entrar', lerCodigoGrupo(codigo.value))
  codigo.value = ''
}

const compartilhar = useCompartilhar()
const chamar = (g) => compartilhar({
  titulo: `Bolão do Oscar ${props.ano}: ${g.nome}`,
  texto: `Entra no meu grupo "${g.nome}" do Bolão do Oscar no Must Watch (código ${g.codigo}):`,
  url: linkDoGrupo(origemPublica(), props.ano, g.codigo),
})
const membros = (g) => (g.membrosIds || []).map((uid) => ({ uid, ...(g.membros?.[uid] || {}) }))
</script>

<template>
  <div class="grupos-bolao d-grid gap-default">
    <div v-if="grupos.length < MAX_GRUPOS" class="formularios d-grid gap-sx">
      <form class="d-flex gap-sx" @submit.prevent="criar">
        <input v-model="nome" class="campo" type="text" maxlength="40" placeholder="Nome do grupo (ex.: Família)" aria-label="Nome do grupo novo" />
        <button class="btn primary radius-md medium" type="submit" :disabled="ocupado || nome.trim().length < 2">Criar</button>
      </form>
      <form class="d-flex gap-sx" @submit.prevent="entrar">
        <input v-model="codigo" class="campo codigo" type="text" maxlength="8" placeholder="Código de um grupo" aria-label="Código do grupo" autocapitalize="characters" />
        <button class="btn contorno medium" type="submit" :disabled="ocupado || !codigoValido()">Entrar</button>
      </form>
    </div>

    <p v-if="!grupos.length" class="vazio m-0 txt-color-muted">
      Crie um grupo e mande o link para os amigos: cada grupo tem o próprio placar, e depois da cerimônia dá para ver o palpite de todo mundo.
    </p>

    <article v-for="g in grupos" :key="g.codigo" class="grupo d-grid gap-default p-default radius-default">
      <header class="d-flex flex-wrap align-center gap-sx">
        <h3 class="m-0">{{ g.nome }}</h3>
        <span class="codigo-grupo radius-pilula">{{ g.codigo }}</span>
        <span class="txt-color-muted">{{ plural((g.membrosIds || []).length, 'pessoa', 'pessoas') }}</span>
        <span class="d-flex gap-sx m-l-auto">
          <button class="btn contorno smaller d-flex align-center gap-sx" type="button" @click="chamar(g)"><IconeApp nome="compartilhar" />Chamar amigos</button>
          <button class="link" type="button" :disabled="ocupado" @click="emit('sair', g.codigo)">sair</button>
        </span>
      </header>
      <PlacarBolao v-if="fechado && g.placar?.length" :linhas="g.placar" :eu="eu" :categorias="categorias" />
      <ul v-else class="membros d-flex flex-wrap gap-sx lista-limpa m-0">
        <li v-for="m in membros(g)" :key="m.uid" class="membro d-flex align-center gap-sx radius-pilula">
          <img v-if="m.foto" class="foto radius-full" :src="m.foto" alt="" referrerpolicy="no-referrer" loading="lazy" />
          <span>{{ m.nome || 'Alguém' }}</span>
        </li>
      </ul>
      <p v-if="!fechado" class="m-0 txt-color-muted dica-grupo">Os palpites de cada um aparecem aqui quando a cerimônia começar.</p>
    </article>
  </div>
</template>

<style scoped>
.formularios form .campo { flex: 1 1 auto; min-width: 0; padding-block: 8px; }
.campo.codigo:not(:placeholder-shown) { text-transform: uppercase; letter-spacing: 0.12em; }
.grupo { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); }
.grupo h3 { font-family: var(--display); font-size: 18px; }
.codigo-grupo { padding: 4px 8px; border: 1px solid rgba(var(--gold-rgb), 0.45); color: var(--gold); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; }
.grupo header > .txt-color-muted, .vazio, .dica-grupo { font-size: 13px; }
.membro { padding: 4px 16px 4px 4px; border: 1px solid rgba(var(--cream-rgb), 0.1); font-size: 13px; }
.membro .foto { width: 24px; height: 24px; object-fit: cover; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: var(--texto-min); text-decoration: underline; cursor: pointer; }
.btn.smaller svg { width: 14px; height: 14px; }
</style>
