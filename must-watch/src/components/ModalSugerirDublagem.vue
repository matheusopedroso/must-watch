<script setup>
/*
 * Sugestão de dublagem (usuários com acesso): o dublador de um ator nesta obra,
 * ou o estúdio de um dublador já cadastrado. Vai para a fila do admin (Painel → Sugestões).
 */
import { computed, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { buscarAtores, imagem } from '@/services/tmdb'
import { buscarPessoasLocaisFirebase, criarSugestaoFirebase } from '@/services/firebase'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { usePessoasStore } from '@/stores/pessoas'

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
const resultados = ref([])
const buscando = ref(false)
const enviando = ref(false)
const erro = ref('')

const fotoDe = (p) => pessoas.fotoFinal(idDaPessoa(p), p?.foto)

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  tipo.value = 'dublador'
  escolhido.value = null
  atualEscolhido.value = props.atuais.length === 1 ? 0 : null
  estudio.value = ''
  observacao.value = ''
  texto.value = ''
  resultados.value = []
  erro.value = ''
  pessoas.carregarDesativadas()
  const ids = props.atuais.map(idDaPessoa).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
})

watchDebounced(texto, async (valor) => {
  const busca = valor.trim()
  if (busca.length < 3) { resultados.value = []; return }
  buscando.value = true
  try {
    const [tmdb, locais] = await Promise.all([buscarAtores(busca), buscarPessoasLocaisFirebase(busca, 8)])
    if (texto.value.trim() !== busca) return
    resultados.value = [...tmdb, ...locais].filter((p) => !pessoas.estaDesativada(idDaPessoa(p))).slice(0, 12)
  } finally {
    buscando.value = false
  }
}, { debounce: 350 })

const jaCadastrado = (p) => props.atuais.some((d) => idDaPessoa(d) && idDaPessoa(d) === idDaPessoa(p))
function escolher(p) {
  escolhido.value = { id: p.id || null, local: p.local || null, nome: p.nome, foto: p.foto || null }
  texto.value = ''
  resultados.value = []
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
    const ok = await criarSugestaoFirebase({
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
    <p class="descricao">
      <b>{{ ator?.nome }}</b><template v-if="ator?.personagem"> como {{ ator.personagem }}</template>
      em <i>{{ midia?.titulo }}</i>. A sugestão é revisada antes de aparecer.
    </p>

    <div class="tipos" role="tablist" aria-label="O que sugerir">
      <button class="chip" :class="{ ativo: tipo === 'dublador' }" type="button" role="tab" @click="tipo = 'dublador'">Dublador</button>
      <button v-if="atuais.length" class="chip" :class="{ ativo: tipo === 'estudio' }" type="button" role="tab" @click="tipo = 'estudio'">Estúdio</button>
    </div>

    <!-- Dublador: busca uma pessoa (TMDB ou cadastro local) ou usa o nome digitado -->
    <template v-if="tipo === 'dublador'">
      <div v-if="escolhido" class="escolhido">
        <img v-if="fotoDe(escolhido)" :src="imagem(fotoDe(escolhido), 'm')" alt="" />
        <div v-else class="sem-foto" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></div>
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
            <img v-if="fotoDe(p)" :src="imagem(fotoDe(p), 'm')" alt="" loading="lazy" />
            <div v-else class="sem-foto" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></div>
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
          <img v-if="fotoDe(d)" :src="imagem(fotoDe(d), 'm')" alt="" />
          <div v-else class="sem-foto" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></div>
          <span>{{ d.nome }}<small> · {{ d.estudio || 'sem estúdio' }}</small></span>
        </button>
      </div>
    </template>

    <label class="rotulo">Estúdio <small v-if="tipo === 'dublador'">(opcional)</small></label>
    <SeletorEstudio v-model="estudio" sem-gravar />

    <label class="rotulo" for="obs-sugestao">Observação <small>(opcional: fonte, temporada…)</small></label>
    <textarea id="obs-sugestao" v-model="observacao" class="campo area" rows="2" maxlength="500"></textarea>

    <p v-if="erro" class="erro">{{ erro }}</p>

    <div class="acoes">
      <button class="btn gray small" type="button" :disabled="enviando" @click="emit('fechar')">Cancelar</button>
      <button class="btn primary small" type="button" :disabled="!podeEnviar" @click="enviar">
        {{ enviando ? 'Enviando…' : 'Enviar sugestão' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 24px; line-height: 1.1; text-align: center; }
.descricao { margin: 0 0 16px; color: var(--muted); font-size: 12px; text-align: center; line-height: 1.5; }
.descricao b { color: var(--cream); }
.tipos { display: flex; justify-content: center; gap: 8px; margin-bottom: 14px; }
.chip {
  padding: 7px 16px; border-radius: 999px; cursor: pointer; border: 1px solid rgba(244, 237, 224, 0.14);
  background: none; color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700;
}
.chip.ativo { border-color: var(--gold); background: var(--gold); color: #231803; }
.rotulo { display: block; margin: 14px 0 6px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.rotulo small { text-transform: none; letter-spacing: 0; }
.campo {
  width: 100%; box-sizing: border-box; min-height: 42px; padding: 11px 14px; border: 1px solid rgba(244, 237, 224, 0.14);
  border-radius: 12px; background: rgba(244, 237, 224, 0.05); color: var(--cream); font: inherit; outline: none;
}
.campo:focus { border-color: var(--gold); }
.campo.area { resize: vertical; min-height: 64px; }
.resultados { display: grid; gap: 4px; margin-top: 6px; max-height: 240px; overflow-y: auto; overscroll-behavior: contain; }
.resultado, .escolhido {
  display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px 8px; border-radius: 12px;
  border: 1px solid transparent; background: rgba(244, 237, 224, 0.03); color: var(--cream);
  font: inherit; font-size: 13px; text-align: left; cursor: pointer;
}
.resultado:hover:not(:disabled), .resultado.marcado { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.06); }
.resultado:disabled { opacity: 0.5; cursor: default; }
.resultado small { color: var(--muted); }
.resultado.manual { justify-content: center; color: var(--gold); font-weight: 700; }
.escolhido { cursor: default; border-color: rgba(232, 184, 75, 0.46); }
.escolhido strong { flex: 1; }
.trocar { border: none; background: none; color: var(--gold); font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
img, .sem-foto { width: 34px; height: 34px; flex: 0 0 auto; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; }
.sem-foto svg { width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.dica { margin: 4px; color: var(--muted); font-size: 12px; }
.erro { font-size: 12px; color: #d98a78; margin: 12px 4px 0; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
</style>
