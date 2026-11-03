<script setup>
/*
 * Listas → "Importar lista": cola uma lista (uma linha por título, como "100. Cães de Aluguel (1992)
 * — Quentin Tarantino") ou envia um CSV (o export de lista do IMDb, o do Letterboxd ou qualquer um com
 * uma coluna de título). Mostra quantos títulos reconheceu, escolhe para onde vão (lista nova, uma
 * lista sua ou o Quero ver) e importa: busca no TMDB e grava de uma vez
 * (composables/useImportarLista.js). No fim, o resumo e os não achados, para conferir.
 * Regras de leitura: utils/importarLista.js.
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import { useImportarLista } from '@/composables/useImportarLista'
import { useListasStore } from '@/stores/listas'
import { MAX_NOME_LISTA } from '@/utils/listas'
import { MAX_ITENS_IMPORTAR, nomeSugerido, pedidosDaImportacao } from '@/utils/importarLista'
import { plural } from '@/utils/midia'

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])
const listas = useListasStore()
const router = useRouter()
const { etapa, progresso, resultado, erro, ocupado, importar, cancelar, recomecar } = useImportarLista()

const fonte = ref('texto') // texto | arquivo
const texto = ref('')
const arquivo = ref(null) // { nome, conteudo }
const seletor = ref(null)

const leitura = computed(() => (fonte.value === 'arquivo'
  ? pedidosDaImportacao({ csv: arquivo.value?.conteudo || '' })
  : pedidosDaImportacao({ texto: texto.value })))
const pedidos = computed(() => leitura.value.pedidos)
const comCodigo = computed(() => pedidos.value.filter((p) => p.imdb).length)

/* destino: lista nova (padrão), uma lista sua ou o Quero ver */
const destino = ref('nova')
const nomeNova = ref('Lista importada')
const nomeEditado = ref(false)
watch(arquivo, (a) => { if (a && !nomeEditado.value) nomeNova.value = nomeSugerido(a.nome) })

async function escolherArquivo(evento) {
  const f = evento.target.files?.[0]
  evento.target.value = ''
  if (!f) return
  arquivo.value = { nome: f.name, conteudo: await f.text() }
}

const podeImportar = computed(() => pedidos.value.length && !ocupado.value && (destino.value !== 'nova' || nomeNova.value.trim()))
function comecar() {
  if (!podeImportar.value) return
  const alvo = destino.value === 'nova' ? { tipo: 'nova', nome: nomeNova.value }
    : destino.value === 'quero-ver' ? { tipo: 'quero-ver' }
      : { tipo: 'lista', id: destino.value }
  importar(pedidos.value, alvo)
}

const pct = computed(() => (progresso.value.total ? Math.round((progresso.value.feitos / progresso.value.total) * 100) : 0))
const verNaoAchados = ref(false)
function abrirLista() {
  const id = resultado.value?.listaId
  fechar()
  if (id) router.push(`/listas/${id}`)
}

function fechar() {
  if (ocupado.value) cancelar()
  emit('fechar')
}
// reabrir começa do zero (o que foi colado continua, se a pessoa quiser importar de novo)
watch(() => props.aberto, (a) => { if (a && etapa.value !== 'parado' && !ocupado.value) { recomecar(); verNaoAchados.value = false } })
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Importar lista" @fechar="fechar">
    <h2 class="titulo">Importar lista</h2>

    <template v-if="etapa === 'pronto' && resultado">
      <p class="descricao">
        <b>{{ plural(resultado.entraram, 'título entrou', 'títulos entraram') }}</b>
        <template v-if="resultado.jaEstavam"> · {{ plural(resultado.jaEstavam, 'já estava', 'já estavam') }}</template>
        <template v-if="resultado.naoAchados.length"> · {{ plural(resultado.naoAchados.length, 'não achado', 'não achados') }}</template>
      </p>
      <button v-if="resultado.naoAchados.length" class="btn-link" type="button" :aria-expanded="verNaoAchados" @click="verNaoAchados = !verNaoAchados">
        {{ verNaoAchados ? 'Esconder os não achados' : 'Ver os não achados' }}
      </button>
      <ul v-if="verNaoAchados" class="nao-achados m-t-sx">
        <li v-for="(n, i) in resultado.naoAchados" :key="i">{{ n.nome }}<template v-if="n.ano"> ({{ n.ano }})</template></li>
      </ul>
      <p v-if="resultado.naoAchados.length" class="dica">Os não achados dá para buscar e adicionar à mão.</p>
      <div class="acoes">
        <button class="btn muted radius-md medium" type="button" @click="recomecar">Importar outra</button>
        <button class="btn primary radius-md medium" type="button" @click="abrirLista">Abrir a lista</button>
      </div>
    </template>

    <template v-else>
      <p class="descricao">
        Cole uma lista (um título por linha) ou envie um CSV — do IMDb, do Letterboxd ou de uma planilha com a coluna de título.
      </p>

      <div class="tipos" role="radiogroup" aria-label="De onde vem a lista">
        <button class="chip" :class="{ ativo: fonte === 'texto' }" type="button" role="radio" :aria-checked="fonte === 'texto'" :disabled="ocupado" @click="fonte = 'texto'">Colar a lista</button>
        <button class="chip" :class="{ ativo: fonte === 'arquivo' }" type="button" role="radio" :aria-checked="fonte === 'arquivo'" :disabled="ocupado" @click="fonte = 'arquivo'">Arquivo CSV</button>
      </div>

      <template v-if="fonte === 'texto'">
        <label class="rotulo" for="importar-texto">Um título por linha <small>(número, ano e diretor são opcionais)</small></label>
        <textarea
          id="importar-texto" v-model="texto" class="campo area" rows="7" :disabled="ocupado"
          placeholder="100. Cães de Aluguel (1992) — Quentin Tarantino&#10;99. Feitiço do Tempo (1993) — Harold Ramis"
        ></textarea>
      </template>
      <template v-else>
        <input ref="seletor" class="d-none" type="file" accept=".csv,text/csv" @change="escolherArquivo" />
        <button class="arquivo d-flex align-center gap-default p-default radius-default w-full" type="button" :disabled="ocupado" @click="seletor?.click()">
          <span class="d-grid">
            <strong>{{ arquivo ? arquivo.nome : 'Escolher arquivo .csv' }}</strong>
            <small>No IMDb: abra a lista → ⋯ → Exportar. No Letterboxd: a lista → Export list.</small>
          </span>
        </button>
      </template>

      <p class="lidos" aria-live="polite">
        <template v-if="pedidos.length">
          <b>{{ plural(pedidos.length, 'título reconhecido', 'títulos reconhecidos') }}</b>
          <template v-if="comCodigo"> · {{ comCodigo === pedidos.length ? 'todos' : comCodigo }} com código do IMDb</template>
          <template v-if="leitura.repetidos"> · {{ plural(leitura.repetidos, 'repetido', 'repetidos') }} fora</template>
          <template v-if="leitura.numerada"> · numerada: entra na ordem dela, do #1 em diante</template>
        </template>
        <template v-else-if="fonte === 'arquivo' && arquivo">Não achei títulos nesse arquivo.</template>
      </p>
      <p v-if="leitura.cortados" class="dica">A importação vai até {{ MAX_ITENS_IMPORTAR }} títulos: {{ leitura.cortados }} ficam de fora.</p>

      <label class="rotulo" for="importar-destino">Para onde</label>
      <select id="importar-destino" v-model="destino" class="campo" :disabled="ocupado">
        <option value="nova">Uma lista nova</option>
        <option value="quero-ver">Quero ver</option>
        <option v-for="l in listas.listas" :key="l.id" :value="l.id">{{ l.nome }}</option>
      </select>
      <p v-if="leitura.numerada && destino !== 'nova'" class="dica">Os números (#1, #2…) só ficam numa lista nova; aqui os títulos entram no fim, na ordem da lista.</p>
      <template v-if="destino === 'nova'">
        <label class="rotulo" for="importar-nome">Nome da lista nova</label>
        <input id="importar-nome" v-model="nomeNova" class="campo" type="text" :maxlength="MAX_NOME_LISTA" :disabled="ocupado" @input="nomeEditado = true" />
      </template>

      <div v-if="ocupado" class="progresso m-t-default" aria-live="polite">
        <p class="dica">{{ etapa === 'gravando' ? 'Salvando a lista…' : `Procurando no TMDB: ${progresso.feitos} de ${progresso.total}` }}</p>
        <div class="barra radius-pilula" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso da importação">
          <span class="radius-pilula" :style="{ width: `${etapa === 'gravando' ? 100 : pct}%` }"></span>
        </div>
      </div>
      <p v-if="etapa === 'erro'" class="msg-erro">{{ erro }}</p>

      <div class="acoes">
        <button class="btn muted radius-md medium" type="button" @click="fechar">{{ ocupado ? 'Cancelar' : 'Fechar' }}</button>
        <button class="btn primary radius-md medium" type="button" :disabled="!podeImportar" @click="comecar">
          {{ ocupado ? 'Importando…' : pedidos.length ? `Importar ${plural(pedidos.length, 'título', 'títulos')}` : 'Importar' }}
        </button>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 22px; line-height: 1.15; text-align: center; }
.descricao { margin: 0 0 16px; color: var(--muted); font-size: 12px; text-align: center; line-height: 1.55; }
.descricao b { color: var(--cream); }
.tipos { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 8px; }
.rotulo { display: block; margin: 16px 0 8px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.rotulo small { text-transform: none; letter-spacing: 0; }
.campo.area { min-height: 160px; font-size: 14px; }
select.campo { appearance: auto; }
.arquivo {
  margin-top: 16px; text-align: left; cursor: pointer; color: var(--cream);
  border: 1px dashed rgba(var(--gold-rgb), 0.5); background: rgba(var(--gold-rgb), 0.05);
}
.arquivo small { color: var(--muted); font-size: 11.5px; line-height: 1.4; }
.lidos { min-height: 18px; margin: 8px 4px 0; color: var(--muted); font-size: 12px; }
.lidos b { color: var(--cream); }
.dica { margin: 8px 4px 0; color: var(--muted); font-size: 11.5px; line-height: 1.5; }
.barra { height: 8px; margin-top: 8px; overflow: hidden; background: rgba(var(--cream-rgb), 0.08); }
.barra span { display: block; height: 100%; background: var(--gold); transition: width 0.3s ease; }
.nao-achados { max-height: 200px; overflow-y: auto; margin: 0; padding-left: 24px; color: var(--muted); font-size: 12px; line-height: 1.6; }
.btn-link { display: block; margin: 0 auto; padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; text-decoration: underline; cursor: pointer; }
.acoes { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
</style>
