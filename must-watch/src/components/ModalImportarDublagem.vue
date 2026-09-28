<script setup>
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { buscarAtores, imagem } from '@/services/tmdb'
import {
  WIKI_NOME, buscarPaginasWiki, interpretarWikitexto, normalizarNome, obterWikitexto,
} from '@/services/dublagemWiki'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { rotuloTemporadas } from '@/utils/temporadas'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
})
const emit = defineEmits(['fechar', 'concluido'])

const dublagens = useDublagensStore()
const estudios = useEstudiosStore()

const etapa = ref('busca')        // busca | previa
const termo = ref('')
const paginas = ref([])
const buscando = ref(false)
const processando = ref(false)
const salvando = ref(false)
const erro = ref('')
const modoColar = ref(false)
const textoColado = ref('')

const fonte = ref(null)           // { nome, url } da página escolhida
const estudio = ref('')
const linhas = ref([])            // prévia
const adicionais = ref([])
const estudiosDaPagina = ref([])

const selecionadas = computed(() => linhas.value.filter((l) => l.marcada))

watch(() => props.aberto, (v) => {
  if (!v) return
  etapa.value = 'busca'
  erro.value = ''
  modoColar.value = false
  textoColado.value = ''
  paginas.value = []
  linhas.value = []
  fonte.value = null
  termo.value = props.midia?.titulo || ''
  buscarPaginas(true)
})

async function buscarPaginas(inicial = false) {
  erro.value = ''
  buscando.value = true
  try {
    let achadas = await buscarPaginasWiki(termo.value)
    // na abertura, tenta também o título original quando o traduzido não acha nada
    const original = props.midia?.tituloOriginal
    if (inicial && !achadas.length && original && original !== termo.value) {
      achadas = await buscarPaginasWiki(original)
    }
    paginas.value = achadas
    if (!achadas.length) erro.value = 'Nenhuma página encontrada. Tente outro nome ou cole o código da página.'
  } catch {
    erro.value = 'Não foi possível acessar a wiki agora. Você pode colar o código da página.'
    modoColar.value = true
  } finally {
    buscando.value = false
  }
}

async function escolherPagina(pagina) {
  processando.value = true
  erro.value = ''
  try {
    const { titulo, url, wikitexto } = await obterWikitexto(pagina.titulo)
    await montarPrevia(wikitexto, { nome: WIKI_NOME, url, titulo })
  } catch {
    erro.value = 'Não foi possível abrir essa página. Tente de novo ou cole o código dela.'
  } finally {
    processando.value = false
  }
}

async function usarTextoColado() {
  if (!textoColado.value.trim()) return
  processando.value = true
  erro.value = ''
  try {
    await montarPrevia(textoColado.value, null)
  } finally {
    processando.value = false
  }
}

const ehSerie = computed(() => props.midia?.tipo === 'serie')
// números das temporadas da série no TMDB (as da wiki são limitadas a eles)
const temporadasDaSerie = computed(() => (props.midia?.temporadasDetalhes || []).map((t) => t.numero))
const totalTemporadas = computed(() => Math.max(0, ...temporadasDaSerie.value))
const temporadasValidas = (lista) => (ehSerie.value
  ? (lista || []).filter((t) => temporadasDaSerie.value.includes(t))
  : [])
const unir = (a, b) => [...new Set([...(a || []), ...(b || [])])].sort((x, y) => x - y)

// Procura o dublador no TMDB; só aceita quando o nome bate exatamente
async function dubladorNoTmdb({ nome, estudio, temporadas }) {
  const alvo = normalizarNome(nome)
  const achados = await buscarAtores(nome)
  const exato = achados.find((p) => normalizarNome(p.nome) === alvo)
  const base = exato ? { id: exato.id, nome: exato.nome, foto: exato.foto } : { id: null, nome, foto: null }
  return { ...base, estudio: estudio || null, temporadas: temporadasValidas(temporadas) }
}

const mesmoDublador = (a, b) =>
  (a.id && b.id && Number(a.id) === Number(b.id)) || normalizarNome(a.nome) === normalizarNome(b.nome)

async function montarPrevia(wikitexto, fonteEscolhida) {
  const lido = interpretarWikitexto(wikitexto, { totalTemporadas: totalTemporadas.value })
  if (!lido.linhas.length) {
    erro.value = 'Não encontrei a tabela de elenco com dubladores nesta página.'
    return
  }

  const elenco = [...(props.midia?.elenco || []), ...(props.midia?.elencoSecundario || [])]
  const porNome = new Map(elenco.map((p) => [normalizarNome(p.nome), p]))
  const chave = props.midia?.chave

  linhas.value = await Promise.all(lido.linhas.map(async (linha, i) => {
    const ator = porNome.get(normalizarNome(linha.original))
      || elenco.find((p) => p.personagem && linha.personagem
        && normalizarNome(p.personagem) === normalizarNome(linha.personagem))
      || null
    const dubladores = await Promise.all(linha.dubladores.map(dubladorNoTmdb))
    const existentes = ator ? dublagens.dubladoresDe(chave, ator.id) : []

    // quem da wiki ainda não está cadastrado para esse ator
    const novos = dubladores.filter((d) => !existentes.some((e) => mesmoDublador(e, d)))
    // quem já está cadastrado mas ganharia estúdio ou temporadas vindos da wiki
    const completa = existentes.some((e) => {
      const d = dubladores.find((x) => mesmoDublador(e, x))
      if (!d) return false
      return (!e.estudio && d.estudio) || unir(e.temporadas, d.temporadas).length > (e.temporadas || []).length
    })
    let situacao = 'novo'
    if (!ator) situacao = 'sem-ator'
    else if (existentes.length && !novos.length && !completa) situacao = 'igual'
    else if (existentes.length) situacao = 'soma'

    return {
      id: i,
      linha,
      ator,
      dubladores,
      existentes,
      novos,
      situacao,
      marcada: situacao === 'novo' || situacao === 'soma',
    }
  }))

  adicionais.value = lido.adicionais
  // estúdio padrão: o do infobox quando é um só (colunas por estúdio já vêm preenchidas)
  estudio.value = lido.estudios.length === 1 ? lido.estudios[0] : ''
  estudiosDaPagina.value = lido.estudios
  fonte.value = fonteEscolhida
  etapa.value = 'previa'
}

const ROTULO_SITUACAO = {
  novo: 'Novo',
  igual: 'Já cadastrado',
  soma: 'Completa o atual',
  'sem-ator': 'Ator não está no elenco do TMDB',
}

async function importar() {
  if (!selecionadas.value.length || salvando.value) return
  salvando.value = true
  const chave = props.midia?.chave
  const padrao = estudio.value.trim() || null
  const estudioDe = (d) => d.estudio || padrao

  // cadastra na lista do seletor todos os estúdios que serão usados
  const usados = new Set(selecionadas.value.flatMap((l) => l.novos.map(estudioDe)).filter(Boolean))
  for (const nome of usados) await estudios.adicionar(nome)

  let ok = 0
  for (const l of selecionadas.value) {
    // mescla: quem já estava continua (e ganha estúdio/temporadas que faltavam);
    // quem é novo entra com o estúdio e as temporadas da wiki
    const lista = [
      ...l.existentes.map((e) => {
        const d = l.dubladores.find((x) => mesmoDublador(e, x))
        if (!d) return e
        return { ...e, estudio: e.estudio || estudioDe(d), temporadas: unir(e.temporadas, d.temporadas) }
      }),
      ...l.novos.map((d) => ({ ...d, estudio: estudioDe(d), temporadas: d.temporadas || [] })),
    ]
    if (await dublagens.definir(chave, l.ator, lista, props.midia)) ok++
  }
  if (ok && fonte.value) await dublagens.definirFonte(chave, fonte.value)

  salvando.value = false
  emit('concluido', { importados: ok, total: selecionadas.value.length })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Importar dublagem" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Importar dublagem</h2>
    <p class="descricao">
      Dados de <b>{{ WIKI_NOME }}</b> para <i>{{ midia?.titulo }}</i>. Nada é salvo antes da sua confirmação.
    </p>

    <!-- 1. Escolher a página -->
    <template v-if="etapa === 'busca'">
      <div v-if="!modoColar">
        <div class="linha-busca">
          <input
            v-model="termo"
            class="campo"
            type="search"
            placeholder="Nome da página na wiki"
            @keydown.enter.prevent="buscarPaginas()"
          />
          <button class="btn-busca" type="button" :disabled="buscando" @click="buscarPaginas()">
            {{ buscando ? 'Buscando…' : 'Buscar' }}
          </button>
        </div>

        <div v-if="paginas.length" class="paginas">
          <button
            v-for="p in paginas"
            :key="p.titulo"
            class="pagina"
            type="button"
            :disabled="processando"
            @click="escolherPagina(p)"
          >
            <span>{{ p.titulo }}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>
      </div>

      <div v-else>
        <textarea
          v-model="textoColado"
          class="campo area"
          rows="8"
          placeholder="Cole aqui o código da página (Editar → Código-fonte)"
        ></textarea>
        <button class="btn-principal" type="button" :disabled="processando || !textoColado.trim()" @click="usarTextoColado">
          Ler código
        </button>
      </div>

      <p v-if="processando" class="aviso">Lendo a página e procurando os dubladores no TMDB…</p>
      <p v-if="erro" class="erro">{{ erro }}</p>

      <button class="alternar" type="button" @click="modoColar = !modoColar; erro = ''">
        {{ modoColar ? 'Buscar a página na wiki' : 'Prefiro colar o código da página' }}
      </button>
    </template>

    <!-- 2. Prévia e confirmação -->
    <template v-else>
      <a v-if="fonte" class="fonte" :href="fonte.url" target="_blank" rel="noopener">
        Página: {{ fonte.titulo }}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
      </a>

      <label class="rotulo">Estúdio padrão</label>
      <SeletorEstudio v-model="estudio" />
      <p v-if="estudiosDaPagina.length > 1" class="aviso aviso-estudio">
        A página cita {{ estudiosDaPagina.join(', ') }}. Quando a tabela separa os dubladores por estúdio,
        cada um já vem com o seu; o estúdio padrão vale para quem ficou sem.
      </p>

      <div class="previa-topo">
        <span>{{ selecionadas.length }} de {{ linhas.length }} selecionados</span>
      </div>

      <div class="previa">
        <label
          v-for="l in linhas"
          :key="l.id"
          class="previa-item"
          :class="[l.situacao, { marcada: l.marcada }]"
        >
          <input
            v-model="l.marcada"
            type="checkbox"
            :disabled="l.situacao === 'sem-ator' || l.situacao === 'igual'"
          />
          <img v-if="l.ator?.foto" :src="imagem(l.ator.foto, 'm')" alt="" />
          <div v-else class="sem-foto">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </div>
          <div class="previa-info">
            <strong>{{ l.ator?.nome || l.linha.original }}</strong>
            <span>{{ l.linha.personagem }}</span>
            <span class="previa-voz">
              Voz:
              <template v-for="(d, i) in l.dubladores" :key="d.nome">
                <b>{{ d.nome }}</b><small v-if="!d.id"> (manual)</small>
                <small v-if="d.estudio || estudio || d.temporadas?.length">
                  · {{ [ehSerie ? rotuloTemporadas(d.temporadas) : '', d.estudio || estudio].filter(Boolean).join(' · ') }}
                </small><template v-if="i < l.dubladores.length - 1">; </template>
              </template>
            </span>
            <span v-if="l.situacao === 'soma'" class="previa-atual">
              Já cadastrado: {{ l.existentes.map((d) => d.nome).join(', ') }}
            </span>
          </div>
          <span class="selo">{{ ROTULO_SITUACAO[l.situacao] }}</span>
        </label>
      </div>

      <p v-if="adicionais.length" class="aviso">
        {{ adicionais.length }} {{ adicionais.length === 1 ? 'voz adicional' : 'vozes adicionais' }} na página
        não {{ adicionais.length === 1 ? 'é importada' : 'são importadas' }} (não têm ator ligado).
      </p>

      <div class="acoes">
        <button class="btn-secundario" type="button" :disabled="salvando" @click="etapa = 'busca'">Voltar</button>
        <button class="btn-principal" type="button" :disabled="salvando || !selecionadas.length" @click="importar">
          {{ salvando ? 'Importando…' : `Importar ${selecionadas.length}` }}
        </button>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 16px; }
.descricao b { color: var(--cream); }
.linha-busca { display: flex; gap: 8px; }
.campo {
  flex: 1; min-width: 0; width: 100%; box-sizing: border-box; background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px;
  padding: 12px 16px; color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.campo:focus { border-color: var(--gold); }
.area { border-radius: 14px; resize: vertical; font-family: ui-monospace, monospace; font-size: 11.5px; }
.btn-busca, .btn-principal, .btn-secundario {
  flex: 0 0 auto; border-radius: 999px; padding: 0 18px; min-height: 44px; cursor: pointer;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
}
.btn-busca, .btn-principal { border: 0; background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803; }
.btn-secundario { border: 1px solid rgba(244, 237, 224, 0.2); background: none; color: var(--cream); }
.btn-principal { display: block; width: 100%; margin-top: 10px; }
button:disabled { opacity: 0.55; cursor: default; }
.paginas { display: grid; gap: 6px; margin-top: 12px; max-height: 280px; overflow-y: auto; }
.pagina {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%;
  padding: 11px 12px; border-radius: 12px; font: inherit; font-size: 13px; color: var(--cream); text-align: left; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.pagina:hover:not(:disabled) { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.07); }
svg { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.aviso { font-size: 12px; color: var(--muted); margin: 12px 4px 0; }
.erro { font-size: 12px; color: #d98a78; margin: 12px 4px 0; }
.alternar {
  display: block; width: 100%; margin-top: 14px; padding: 11px; border-radius: 999px;
  border: 1px dashed rgba(232, 184, 75, 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; cursor: pointer;
}
.fonte { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 14px; color: var(--gold); font-size: 12px; text-decoration: none; }
.fonte svg { stroke: var(--gold); width: 14px; height: 14px; }
.aviso-estudio { margin: 8px 4px 0; line-height: 1.5; }
.rotulo { display: block; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.previa-topo { margin: 16px 2px 8px; color: var(--muted); font-size: 12px; }
.previa { display: grid; gap: 6px; max-height: min(46vh, 460px); overflow-y: auto; overscroll-behavior: contain; }
.previa-item {
  display: grid; grid-template-columns: auto 40px minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding: 8px 10px; border-radius: 12px; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.previa-item.marcada { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.06); }
.previa-item.sem-ator, .previa-item.igual { opacity: 0.55; cursor: default; }
.previa-item input { accent-color: var(--gold); width: 16px; height: 16px; }
.previa-item img, .sem-foto { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; }
.previa-info { min-width: 0; display: grid; gap: 1px; }
.previa-info strong { font-size: 13px; }
.previa-info span { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.previa-info .previa-voz { white-space: normal; line-height: 1.45; }
.previa-voz b { color: var(--cream); }
.previa-voz small { color: var(--muted); }
.previa-atual { color: #d9a63a !important; }
.selo {
  padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  color: var(--muted); font-size: 10px; font-weight: 700; white-space: nowrap;
}
.novo .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
.soma .selo { border-color: rgba(232, 184, 75, 0.5); color: var(--gold); }
.acoes { display: grid; grid-template-columns: auto 1fr; gap: 8px; margin-top: 14px; }
.acoes .btn-principal { margin-top: 0; }
@media (max-width: 520px) {
  .previa-item { grid-template-columns: auto 36px minmax(0, 1fr); }
  .selo { grid-column: 3; justify-self: start; }
}
</style>
