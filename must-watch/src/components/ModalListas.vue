<script setup>
/*
  "Salvar em lista" (URL ?salvar=filme:123) ou "Nova lista" (URL ?salvar=nova).
  Abre por cima do modal de detalhes, se ele estiver aberto.
*/
import { ref, computed, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import ModalBase from './ModalBase.vue'
import { imagem } from '@/services/tmdb'
import { plural } from '@/utils/midia'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'

const route = useRoute()
const ui = useUiStore()
const listas = useListasStore()

const valor = computed(() => (typeof route.query.salvar === 'string' ? route.query.salvar : null))
const midia = ref(null)
const nomeNova = ref('')
const erro = ref('')
const campo = ref(null)

watch(
  valor,
  async (v) => {
    if (!v) return
    nomeNova.value = ''
    erro.value = ''
    if (v === 'nova') {
      midia.value = null
      await nextTick()
      setTimeout(() => campo.value?.focus(), 300) // espera a animação de abrir
      return
    }
    midia.value = ui.obter(v)
    if (!midia.value) ui.fechar('salvar') // link direto sem a mídia carregada: não há o que salvar
  },
  { immediate: true },
)

const primeiraCapa = (itens) => itens.find((i) => i.poster)?.poster ?? null

const opcoes = computed(() => {
  if (!midia.value) return []
  const chave = midia.value.chave
  return [
    {
      id: 'quero-ver',
      nome: 'Quero ver',
      total: listas.queroVer.length,
      dentro: listas.estaEmQueroVer(chave),
      fixa: true,
    },
    ...listas.listas.map((l) => ({
      id: l.id,
      nome: l.nome,
      total: l.itens.length,
      dentro: listas.estaNaLista(l.id, chave),
      capa: primeiraCapa(l.itens),
    })),
  ]
})

function alternar(opcao) {
  const ficou =
    opcao.id === 'quero-ver'
      ? listas.alternarQueroVer(midia.value)
      : listas.alternarNaLista(opcao.id, midia.value)
  ui.avisar(ficou ? `Salvo em “${opcao.nome}” ✓` : `Removido de “${opcao.nome}”`)
}

function criar() {
  const { lista, erro: problema } = listas.criarLista(nomeNova.value)
  if (problema) {
    erro.value = problema
    campo.value?.focus()
    return
  }
  if (midia.value) {
    listas.alternarNaLista(lista.id, midia.value)
    ui.avisar(`Lista “${lista.nome}” criada com o título ✓`)
  } else {
    ui.avisar(`Lista “${lista.nome}” criada ✓`)
  }
  campo.value?.blur()
  ui.fechar('salvar')
}
</script>

<template>
  <ModalBase
    :aberto="Boolean(valor)"
    :camada="250"
    rotulo="Salvar em lista"
    @fechar="ui.fechar('salvar')"
  >
    <h2 class="titulo-modal">{{ midia ? 'Salvar em lista' : 'Nova lista' }}</h2>

    <template v-if="midia">
      <div class="midia">
        <img v-if="midia.poster" :src="imagem(midia.poster, 'p')" alt="" />
        <span>{{ midia.titulo }}</span>
      </div>
      <div class="opcoes">
        <button
          v-for="o in opcoes"
          :key="o.id"
          class="opcao"
          :class="{ on: o.dentro }"
          @click="alternar(o)"
        >
          <span class="icone" :class="{ fixa: o.fixa }">
            <template v-if="o.fixa">❤</template>
            <img v-else-if="o.capa" :src="imagem(o.capa, 'p')" alt="" />
            <svg v-else viewBox="0 0 24 24">
              <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
            </svg>
          </span>
          <span class="nome">
            {{ o.nome }}
            <small>{{ plural(o.total, 'título', 'títulos') }}</small>
          </span>
          <span class="check"></span>
        </button>
      </div>
    </template>
    <p v-else class="descricao">
      Dê um nome para organizar seus filmes e séries do jeito que quiser.
    </p>

    <div class="criar" :class="{ solo: !midia }">
      <p v-if="midia" class="criar-titulo">Ou crie uma nova lista</p>
      <form class="criar-linha" @submit.prevent="criar">
        <input
          ref="campo"
          v-model="nomeNova"
          class="campo"
          type="text"
          maxlength="40"
          placeholder="Ex: Maratona de terror"
          autocomplete="off"
          enterkeyhint="done"
          @input="erro = ''"
        />
        <button class="criar-btn" type="submit">
          {{ midia ? 'Criar e salvar' : 'Criar lista' }}
        </button>
      </form>
      <p v-if="erro" class="erro">{{ erro }}</p>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo-modal {
  font-family: var(--display);
  font-weight: 700;
  font-size: 1.5rem;
  margin: 6px 0 8px;
  text-align: center;
}
.descricao {
  font-size: 13px;
  color: var(--muted);
  text-align: center;
  line-height: 1.6;
  margin: 0;
}
.midia {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 4px 0 20px;
}
.midia img {
  width: 28px;
  height: 42px;
  border-radius: 4px;
  object-fit: cover;
}
.midia span {
  font-family: var(--display);
  font-weight: 700;
  color: var(--muted);
}
.opcoes {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 22px;
}
.opcao {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 8px 14px 8px 8px;
  background: rgba(244, 237, 224, 0.03);
  border: 1px solid rgba(244, 237, 224, 0.08);
  border-radius: 12px;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
}
.opcao.on {
  border-color: var(--gold);
  background: rgba(232, 184, 75, 0.08);
}
.icone {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  background: var(--ink-3);
  overflow: hidden;
  color: var(--muted);
}
.icone.fixa {
  color: var(--gold);
  background: rgba(232, 184, 75, 0.12);
}
.icone img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.icone svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.nome {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nome small {
  font-size: 11px;
  font-weight: 400;
  color: var(--muted);
}
.check {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid rgba(244, 237, 224, 0.25);
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 900;
  color: #231803;
}
.opcao.on .check {
  background: var(--gold);
  border-color: var(--gold);
}
.opcao.on .check::after {
  content: '✓';
}
.criar {
  border-top: 1px solid rgba(244, 237, 224, 0.08);
  padding-top: 18px;
}
.criar.solo {
  border: 0;
  padding-top: 14px;
}
.criar-titulo {
  font-size: 10.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
  margin: 0 0 10px;
}
.criar-linha {
  display: flex;
  gap: 8px;
}
.campo {
  flex: 1;
  min-width: 0;
  background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: 999px;
  padding: 12px 16px;
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
}
.campo:focus {
  border-color: var(--gold);
}
.criar-btn {
  flex: 0 0 auto;
  background: linear-gradient(180deg, var(--gold), #d9a63a);
  border: 0;
  color: #231803;
  font-family: var(--ui);
  font-weight: 700;
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 0 18px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
}
.erro {
  font-size: 12px;
  color: #d98a78;
  margin: 8px 6px 0;
}
</style>
