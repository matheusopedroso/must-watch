<script setup>
/*
 * Sugestão de dublagem (usuários com acesso): o dublador de um ator nesta obra,
 * ou o estúdio de um dublador já cadastrado. Vai para a fila do admin (Painel → Sugestões).
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { useBuscaDePessoa } from '@/composables/useBuscaDePessoa'
import { criarSugestao } from '@/repositorios/sugestoes'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { usePessoasStore } from '@/stores/pessoas'
import { nomeParaExibir } from '@/services/nomesLatinos'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  ator: { type: Object, default: null },      // { id, nome, personagem, foto }
  midia: { type: Object, default: null },
  atuais: { type: Array, default: () => [] }, // dubladores já cadastrados para o ator
})
const emit = defineEmits(['enviada', 'fechar'])

const pessoas = usePessoasStore()
const tipo = ref('dublador')
const escolhido = ref(null)       // pessoa sugerida (tipo dublador)
const atualEscolhido = ref(null)  // índice em `atuais` (tipo estúdio)
const estudio = ref('')
const observacao = ref('')
const texto = ref('')
// dubladores do app (com tolerância a erro), pessoas sem TMDB e TMDB: composables/useBuscaDePessoa.js
const { resultados, buscando, limpar: limparBusca } = useBuscaDePessoa(texto)
const enviando = ref(false)
const erro = ref('')

const fotoDe = (p) => pessoas.fotoFinal(idDaPessoa(p), p?.foto)

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem preparar)
watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  tipo.value = 'dublador'
  escolhido.value = null
  atualEscolhido.value = props.atuais.length === 1 ? 0 : null
  estudio.value = ''
  observacao.value = ''
  texto.value = ''
  limparBusca()
  erro.value = ''
  pessoas.carregarDesativadas()
  const ids = props.atuais.map(idDaPessoa).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })


const jaCadastrado = (p) => props.atuais.some((d) => idDaPessoa(d) && idDaPessoa(d) === idDaPessoa(p))
function escolher(p) {
  escolhido.value = { id: p.id || null, local: p.local || null, nome: p.nome, foto: p.foto || null }
  texto.value = ''
  limparBusca()
}
function usarNomeDigitado() {
  const nome = texto.value.trim()
  if (nome.length < 3) return
  escolher({ nome })
}

const dubladorDaSugestao = computed(() => (tipo.value === 'dublador' ? escolhido.value : props.atuais[atualEscolhido.value] || null))
const podeEnviar = computed(() => !enviando.value && dubladorDaSugestao.value
  && (tipo.value === 'dublador' || estudio.value.trim()))

async function enviar() {
  if (!podeEnviar.value) return
  enviando.value = true
  erro.value = ''
  try {
    const d = dubladorDaSugestao.value
    const ok = await criarSugestao({
      tipo: tipo.value,
      midia: props.midia,
      ator: props.ator,
      dublador: { id: d.id, local: d.local, nome: d.nome, foto: d.foto },
      estudio: estudio.value,
      observacao: observacao.value,
    })
    if (!ok) throw new Error('sem conexão')
    emit('enviada')
  } catch (e) {
    erro.value = `Não foi possível enviar agora (${e?.message || e}).`
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Sugerir dublagem" @fechar="emit('fechar')">
    <h2 class="titulo">Sugerir dublagem</h2>
    <p class="descricao-modal">
      <b>{{ nomeParaExibir(ator) }}</b><template v-if="ator?.personagem"> como {{ ator.personagem }}</template>
      em <i>{{ midia?.titulo }}</i>. A sugestão é revisada antes de aparecer.
    </p>

    <div class="tipos" role="tablist" aria-label="O que sugerir">
      <button class="chip" :class="{ ativo: tipo === 'dublador' }" type="button" role="tab" @click="tipo = 'dublador'">Dublador</button>
      <button v-if="atuais.length" class="chip" :class="{ ativo: tipo === 'estudio' }" type="button" role="tab" @click="tipo = 'estudio'">Estúdio</button>
    </div>

    <!-- Dublador: busca uma pessoa (TMDB ou cadastro local) ou usa o nome digitado -->
    <template v-if="tipo === 'dublador'">
      <div v-if="escolhido" class="escolhido">
        <FotoPessoa :foto="fotoDe(escolhido)" :pessoa-id="idDaPessoa(escolhido)" :alt="escolhido.nome" :tamanho="34" />
        <strong>{{ escolhido.nome }}</strong>
        <button class="trocar" type="button" @click="escolhido = null">Trocar</button>
      </div>
      <template v-else>
        <label class="rotulo" for="busca-sugestao">Dublador</label>
        <input
          id="busca-sugestao"
          v-model="texto"
          class="campo"
          type="search"
          maxlength="120"
          placeholder="Buscar pelo nome (mín. 3 letras)"
          autocomplete="off"
          @keydown.enter.prevent="usarNomeDigitado"
        />
        <div v-if="resultados.length || texto.trim().length >= 3" class="resultados">
          <button v-for="p in resultados" :key="idDaPessoa(p) || p.nome" class="resultado" type="button" :disabled="jaCadastrado(p)" @click="escolher(p)">
            <FotoPessoa :foto="fotoDe(p)" :pessoa-id="idDaPessoa(p)" :alt="p.nome" :tamanho="34" />
            <span>{{ p.nome }}<small v-if="jaCadastrado(p)"> · já cadastrado</small></span>
          </button>
          <p v-if="buscando" class="dica">Buscando…</p>
          <button v-else-if="texto.trim().length >= 3" class="resultado manual" type="button" @click="usarNomeDigitado">
            Usar “{{ texto.trim() }}”
          </button>
        </div>
      </template>
    </template>

    <!-- Estúdio: de um dublador já cadastrado -->
    <template v-else>
      <label class="rotulo">Dublador</label>
      <div class="resultados fixos">
        <button
          v-for="(d, i) in atuais"
          :key="idDaPessoa(d) || d.nome"
          class="resultado"
          :class="{ marcado: atualEscolhido === i }"
          type="button"
          @click="atualEscolhido = i"
        >
          <FotoPessoa :foto="fotoDe(d)" :pessoa-id="idDaPessoa(d)" :alt="d.nome" :tamanho="34" />
          <span>{{ d.nome }}<small> · {{ d.estudio || 'sem estúdio' }}</small></span>
        </button>
      </div>
    </template>

    <label class="rotulo">Estúdio <small v-if="tipo === 'dublador'">(opcional)</small></label>
    <SeletorEstudio v-model="estudio" sem-gravar />

    <label class="rotulo" for="obs-sugestao">Observação <small>(opcional: fonte, temporada…)</small></label>
    <textarea id="obs-sugestao" v-model="observacao" class="campo area" rows="2" maxlength="500"></textarea>

    <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>

    <div class="acoes">
      <button class="btn-secundario medio" type="button" :disabled="enviando" @click="emit('fechar')">Cancelar</button>
      <button class="btn-principal medio" type="button" :disabled="!podeEnviar" @click="enviar">
        {{ enviando ? 'Enviando…' : 'Enviar sugestão' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.5rem; line-height: 1.1; text-align: center; }
.tipos { display: flex; justify-content: center; gap: 8px; margin-bottom: 16px; }
.rotulo { display: block; margin: 16px 0 8px; color: var(--muted); font-size: 0.6875rem; letter-spacing: 0.1em; text-transform: uppercase; }
.rotulo small { text-transform: none; letter-spacing: 0; }
.resultados { display: grid; gap: 4px; margin-top: 8px; max-height: 240px; overflow-y: auto; overscroll-behavior: contain; }
.resultado, .escolhido {
  display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 8px; border-radius: 12px;
  border: 1px solid transparent; background: rgba(var(--cream-rgb), 0.03); color: var(--cream);
  font: inherit; font-size: 0.8125rem; text-align: left; cursor: pointer;
}
.resultado:hover:not(:disabled), .resultado.marcado { border-color: rgba(var(--selecao-rgb), 0.46); background: rgba(var(--selecao-rgb), 0.06); }
.resultado:disabled { opacity: 0.5; cursor: default; }
.resultado small { color: var(--muted); }
.resultado.manual { justify-content: center; color: var(--gold); font-weight: 700; }
.escolhido { cursor: default; border-color: rgba(var(--selecao-rgb), 0.46); }
.escolhido strong { flex: 1; }
.trocar { border: none; background: none; color: var(--gold); font: inherit; font-size: 0.75rem; font-weight: 700; cursor: pointer; }
.dica { margin: 4px; color: var(--muted); font-size: 0.75rem; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
