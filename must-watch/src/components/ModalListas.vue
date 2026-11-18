<script setup>
/*
  "Salvar em lista" (URL ?salvar=filme:123) ou "Nova lista" (URL ?salvar=nova).
  Abre por cima do modal de detalhes, se ele estiver aberto.
*/
import CaixaAviso from '@/components/CaixaAviso.vue'
import IconeApp from '@/components/IconeApp.vue'
import { ref, computed, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import ModalBase from './ModalBase.vue'
import { imagem } from '@/services/tmdb/imagens'
import { plural } from '@/utils/midia'
import { useUiStore } from '@/stores/ui'
import { useListasStore } from '@/stores/listas'
import { MAX_NOME_LISTA } from '@/utils/listas'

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
        <img loading="lazy" v-if="midia.poster" :src="imagem(midia.poster, 'p')" alt="" />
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
            <img loading="lazy" v-else-if="o.capa" :src="imagem(o.capa, 'p')" alt="" />
            <IconeApp nome="lista" v-else />
          </span>
          <span class="nome">
            {{ o.nome }}
            <small>{{ plural(o.total, 'título', 'títulos') }}</small>
          </span>
          <span class="check"></span>
        </button>
      </div>
    </template>
    <p v-else class="descricao-modal">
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
          :maxlength="MAX_NOME_LISTA"
          placeholder="Ex: Maratona de terror"
          autocomplete="off"
          enterkeyhint="done"
          @input="erro = ''"
        />
        <!-- no computador, só o + redondo ao lado do campo; no celular, o botão com o texto embaixo dele -->
        <button class="btn-principal criar-btn" type="submit" :title="midia ? 'Criar e salvar' : 'Criar lista'">
          <IconeApp nome="mais" class="criar-icone" />
          <span class="criar-texto">{{ midia ? 'Criar e salvar' : 'Criar lista' }}</span>
        </button>
      </form>
      <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>
    </div>
  </ModalBase>
</template>

<style scoped>
.midia {
  display: flex;
  align-items: center;
  justify-content: center;
gap: 8px;
margin: 4px 0 16px;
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
margin-bottom: 24px;
}
.opcao {
  display: flex;
  align-items: center;
gap: 16px;
  width: 100%;
padding: 8px 16px 8px 8px;
  background: rgba(var(--cream-rgb), 0.03);
  border: 1px solid rgba(var(--cream-rgb), 0.08);
border-radius: 8px;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s,
    background 0.15s;
}
.opcao.on {
  border-color: var(--selecao);
  background: rgba(var(--selecao-rgb), 0.08);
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
  background: rgba(var(--gold-rgb), 0.12);
}
.icone img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.icone svg {
  width: 18px;
  height: 18px;
}
.nome {
  flex: 1;
  min-width: 0;
font-size: 0.75rem;
  font-weight: 600;
  display: flex;
  flex-direction: column;
gap: 4px;
}
.nome small {
font-size: 0.75rem;
  font-weight: 400;
  color: var(--muted);
}
.check {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid rgba(var(--cream-rgb), 0.25);
  flex: 0 0 auto;
  display: grid;
  place-items: center;
font-size: 0.75rem;
  font-weight: 900;
  color: var(--sobre-destaque);
}
.opcao.on .check {
  background: var(--selecao);
  border-color: var(--selecao);
}
.opcao.on .check::after {
  content: '✓';
}
.criar {
  border-top: 1px solid rgba(var(--cream-rgb), 0.08);
padding-top: 16px;
}
.criar.solo {
  border: 0;
padding-top: 16px;
}
.criar-titulo {
font-size: 0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
margin: 0 0 8px;
}
.criar-linha {
  display: flex;
  gap: 8px;
}
/* no computador, o + redondo divide a linha com o campo (o texto fica para o leitor de tela e a dica) */
.criar-btn { flex: 0 0 auto; width: 48px; padding: 0; white-space: nowrap; }
.criar-btn .criar-icone { width: 20px; height: 20px; }
.criar-texto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.descricao-modal { margin: 0; }
/* o campo divide a linha com o botão de criar */
.campo { flex: 1; min-width: 0; }
/* no celular, um embaixo do outro: o campo com a largura toda (lado a lado ele ficava espremido) */
@media (max-width: 560px) {
  .criar-linha { flex-direction: column; }
  .criar-btn { width: auto; padding: 0 24px; }
  .criar-btn .criar-icone { display: none; }
  .criar-texto { position: static; width: auto; height: auto; overflow: visible; clip-path: none; }
}
</style>
