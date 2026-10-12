<script setup>
/*
 * "O que eu quero ver hoje?" — as perguntas e as escolhas, num modal.
 *
 * Ficavam abertas na Início e empurravam o resto da página para baixo: três linhas de
 * pergunta antes de qualquer conteúdo, todo dia, mesmo para quem não ia usar. Na Início ficou
 * só o convite de uma linha (QueroVerHoje.vue); o resto acontece aqui.
 *
 * As regras estão em utils/queroVerHoje.js (puro, testado); aqui é juntar o que o app já tem
 * e mostrar.
 *
 * ─── O que isto custa ─────────────────────────────────────────────────────────
 * Firestore: ZERO. Quero ver, listas, histórico e avaliações já estão em memória.
 * TMDB: uma chamada de `discover` por busca — e só quando o que a pessoa já separou não enche
 * as três vagas. Quem tem um Quero ver cheio quase nunca chega a pedir nada ao TMDB.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from './ModalBase.vue'
import { descobrir, imagem } from '@/services/tmdb'
import { useListasStore } from '@/stores/listas'
import { useHistoricoStore } from '@/stores/historico'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import { estaOculto } from '@/utils/naoMostrar'
import { entendeu, interpretar } from '@/utils/jargao'
import { buscarPorFrase } from '@/services/jargao'
import {
  PERGUNTAS,
  RESPOSTA_PADRAO,
  escolherHoje,
  generosFavoritos,
  parametrosDaResposta,
  respostaCompleta,
} from '@/utils/queroVerHoje'

const MAX_ESCOLHAS = 3
/* quantos candidatos próprios bastam antes de valer a pena pedir ao TMDB */
const CANDIDATOS_SUFICIENTES = 24

const props = defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])

const listas = useListasStore()
const historico = useHistoricoStore()
const avaliacoes = useAvaliacoesStore()
const config = useConfigStore()
const ui = useUiStore()

const resposta = ref({ ...RESPOSTA_PADRAO })
const escolhas = ref([])
const buscando = ref(false)
const vazio = ref(false)
const rodada = ref(0)
/* o que já foi oferecido nesta conversa: é o que faz o "Trocar" trazer outros, e não os mesmos */
const jaOferecidos = ref(new Set())

/*
 * Duas maneiras de responder à mesma pergunta:
 *   as três perguntas   para quem NÃO sabe o que quer
 *   a frase             para quem tem uma noção ("comédia besteirol anos 2000")
 * Com frase escrita, ela manda — é mais específica que qualquer combinação de três cliques.
 */
const frase = ref('')
const leitura = computed(() => interpretar(frase.value))
const porFrase = computed(() => frase.value.trim().length > 0)
const fraseServe = computed(() => entendeu(leitura.value))

const podeBuscar = computed(() => (porFrase.value ? fraseServe.value : respostaCompleta(resposta.value)))
/* com resultado na tela, as perguntas recolhem: o que importa passa a ser o que eu achei */
const mostrandoResultado = computed(() => escolhas.value.length > 0 || vazio.value)
const resumoDaBusca = computed(() => (porFrase.value
  ? leitura.value.entendido.map((e) => e.rotulo)
  : PERGUNTAS.map((p) => p.opcoes.find((o) => o.id === resposta.value[p.id])?.rotulo).filter(Boolean)))

function reiniciar() {
  // pergunta ou frase nova é conversa nova: o que foi recusado antes volta a valer
  jaOferecidos.value = new Set()
  escolhas.value = []
  vazio.value = false
}

function escolher(pergunta, opcao) {
  resposta.value = { ...resposta.value, [pergunta]: opcao }
  reiniciar()
}
watch(frase, reiniciar)

/* fechar e reabrir começa do zero — ninguém quer ver a resposta de ontem */
watch(() => props.aberto, (aberto) => {
  if (aberto) return
  frase.value = ''
  rodada.value = 0
  reiniciar()
})

/* ── o que o app já tem na mão (nada disto consulta nada) ─────────────────── */

/* Map(chave → mídia) de tudo que a pessoa já separou, para os candidatos e para o gosto dela */
function acervoProprio() {
  const mapa = new Map()
  const emListas = new Map()
  for (const item of listas.queroVer || []) if (item?.chave) mapa.set(item.chave, item)
  for (const lista of listas.listas || []) {
    for (const item of lista.itens || []) {
      if (!item?.chave) continue
      if (!mapa.has(item.chave)) mapa.set(item.chave, item)
      if (!emListas.has(item.chave)) emListas.set(item.chave, lista.nome)
    }
  }
  // o histórico não vira candidato (já viu), mas diz o gênero do que ela avaliou
  for (const item of historico.itens || []) if (item?.chave && !mapa.has(item.chave)) mapa.set(item.chave, item)
  return { mapa, emListas }
}

function montarContexto(acervo) {
  return {
    queroVer: new Set((listas.queroVer || []).map((i) => i.chave).filter(Boolean)),
    emListas: acervo.emListas,
    vistos: new Set((historico.itens || []).map((i) => i.chave).filter(Boolean)),
    generosFavoritos: generosFavoritos(avaliacoes.dados, acervo.mapa),
    ehOculto: (midia) => estaOculto(midia, config.naoMostrar),
  }
}

/* ── a busca ──────────────────────────────────────────────────────────────── */

async function decidir() {
  if (!podeBuscar.value || buscando.value) return
  buscando.value = true
  vazio.value = false
  rodada.value += 1
  try {
    const acervo = acervoProprio()
    const contexto = { ...montarContexto(acervo), jaOferecidos: jaOferecidos.value }
    const pagina = 1 + (rodada.value - 1) % 3 // "Trocar" também vira a página, não só a semente

    let candidatos = []
    /*
     * A peneira que o motor aplica depois. Numa busca por frase ela é neutra: quem escreveu
     * "terror violento" não quer o filtro de "pegada" tirando terror das escolhas.
     */
    let peneira = resposta.value

    if (porFrase.value) {
      /*
       * Frase: o dicionário (utils/jargao.js) vira parâmetros e o TMDB responde. O acervo
       * próprio NÃO entra como candidato — ele não foi filtrado por esta frase —, mas um
       * título dela que volte do TMDB continua ganhando pontos por estar no Quero ver.
       */
      peneira = { tempo: 'aberto', companhia: 'sozinho', pegada: 'qualquer' }
      const { tipo, params } = await buscarPorFrase(frase.value)
      const { midias } = await descobrir(tipo, { ...params, page: pagina })
      candidatos = midias
    } else {
      // primeiro o que é dela: o Quero ver e as listas, sem o histórico (que já foi visto)
      const proprios = [...acervo.mapa.values()].filter((m) => !contexto.vistos.has(m.chave))
      candidatos = proprios

      /*
       * Só pede ao TMDB quando o acervo próprio não dá base para escolher. Não é economia de
       * dinheiro (o TMDB é de graça), é de tempo: a resposta sai na hora quando não precisa ir.
       */
      if (proprios.length < CANDIDATOS_SUFICIENTES) {
        // "pouco tempo" cabe tanto num episódio quanto num filme curto: alterna a cada Trocar
        const tipo = resposta.value.tempo === 'pouco' && rodada.value % 2 === 0 ? 'serie' : 'filme'
        try {
          const { midias } = await descobrir(tipo, { ...parametrosDaResposta(resposta.value, tipo), page: pagina })
          candidatos = [...proprios, ...midias]
        } catch {
          // sem o TMDB ainda dá para responder com o que é dela
        }
      }
    }

    const opcoes = {
      max: MAX_ESCOLHAS,
      semente: `${rodada.value}`,
      /*
       * Na busca por frase, título sem nada de pessoal fica SEM motivo: a linha-resumo acima
       * já diz por que os três estão ali, e repetir isso em cada cartão é só ruído. Quando há
       * um motivo de verdade ("está no seu Quero ver", a nota), ele continua aparecendo.
       */
      motivoPadrao: porFrase.value ? '' : undefined,
    }
    let achadas = escolherHoje(candidatos, peneira, contexto, opcoes)

    /*
     * Acabaram os títulos novos? Então o "Trocar" recomeça a rodada em vez de não responder
     * nada — melhor repetir um bom título do que deixar a pessoa na mão.
     */
    if (!achadas.length && jaOferecidos.value.size) {
      jaOferecidos.value = new Set()
      achadas = escolherHoje(candidatos, peneira, { ...contexto, jaOferecidos: jaOferecidos.value }, opcoes)
    }

    for (const item of achadas) jaOferecidos.value.add(item.midia.chave)
    escolhas.value = achadas
    vazio.value = achadas.length === 0
  } catch {
    ui.avisar('Não foi possível escolher agora')
  } finally {
    buscando.value = false
  }
}

function recomecar() {
  escolhas.value = []
  vazio.value = false
}

/*
 * Abrir um título é o `ui.abrirDetalhes` — o mesmo caminho de todo cartão do app (CartaoMidia,
 * PorqueVoceViu, ColecaoTitulo…). Eu tinha feito um `router.push` à mão aqui, e um push não é
 * a mesma coisa: `abrirDetalhes` também guarda a mídia (`ui.lembrar`), que é o que faz a página
 * de detalhes desenhar na hora em vez de esperar o TMDB, e registra em "Abertos recentemente".
 *
 * Fechar ANTES de navegar é de propósito: com o modal aberto, a pilha do ModalBase ainda está
 * de pé quando a Início desmonta.
 */
function abrir(midia) {
  if (!midia?.id) return
  emit('fechar')
  ui.abrirDetalhes(midia)
}

const legenda = (midia) => [midia.ano, midia.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ')
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="O que eu quero ver hoje?" largura="560px" @fechar="emit('fechar')">
    <h2 class="titulo">O que eu quero ver hoje?</h2>
    <!-- com a resposta na tela a explicação vira ruído: o espaço é das escolhas -->
    <p v-if="!mostrandoResultado" class="desc">
      Descreva o que você quer — ou responda três coisas e eu escolho, do seu Quero ver, das
      suas listas e do que combina com você.
    </p>

    <!-- com resultado na tela as perguntas viram uma linha-resumo: o foco passa a ser a resposta -->
    <button
      v-if="mostrandoResultado"
      type="button"
      class="resumo d-flex align-center justify-between gap-sx p-sx radius-md"
      @click="recomecar"
    >
      <span class="resumo-texto">
        <span v-for="item in resumoDaBusca" :key="item" class="resumo-item">{{ item }}</span>
      </span>
      <span class="resumo-trocar">Mudar</span>
    </button>

    <template v-else>
      <!--
        A frase: para quem já tem uma noção ("comédia besteirol anos 2000"). O dicionário
        (utils/jargao.js) traduz na hora, e os chips mostram o que foi entendido — assim a
        pessoa confere antes de buscar, em vez de descobrir no resultado que "besteirol" foi
        ignorado.
      -->
      <label class="frase-campo d-flex align-center gap-sx p-sx radius-md">
        <svg class="frase-lupa" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          v-model="frase"
          type="search"
          class="frase-input"
          placeholder="ou descreva: comédia besteirol anos 2000"
          aria-label="Descreva o que você quer ver"
          @keydown.enter.prevent="decidir"
        />
      </label>

      <p v-if="porFrase" class="frase-leitura d-flex align-center gap-sx">
        <template v-if="fraseServe">
          <b v-for="item in resumoDaBusca" :key="item" class="ficha radius-pilula">{{ item }}</b>
          <span v-if="leitura.sobrou.length" class="frase-sobra">não conheço: {{ leitura.sobrou.join(', ') }}</span>
        </template>
        <span v-else class="frase-sobra">Não reconheci nada aí. Tente um gênero, uma época ou uma pegada — "terror anos 80", "comédia romântica".</span>
      </p>

      <div v-if="!porFrase" class="perguntas d-grid gap-default">
      <fieldset v-for="pergunta in PERGUNTAS" :key="pergunta.id" class="pergunta">
        <legend class="pergunta-titulo">{{ pergunta.titulo }}</legend>
        <div class="opcoes d-grid gap-sx">
          <button
            v-for="opcao in pergunta.opcoes"
            :key="opcao.id"
            type="button"
            class="opcao radius-md"
            :class="{ ativo: resposta[pergunta.id] === opcao.id }"
            :aria-pressed="resposta[pergunta.id] === opcao.id"
            @click="escolher(pergunta.id, opcao.id)"
          >
            <b>{{ opcao.rotulo }}</b>
            <small v-if="opcao.dica">{{ opcao.dica }}</small>
          </button>
        </div>
        </fieldset>
      </div>
    </template>

    <!-- as escolhas -->
    <div v-if="buscando && !escolhas.length" class="escolhas d-grid gap-sx" aria-hidden="true">
      <div v-for="n in MAX_ESCOLHAS" :key="n" class="esqueleto escolha-esqueleto radius-md" />
    </div>

    <ol v-else-if="escolhas.length" class="escolhas d-grid gap-sx">
      <li v-for="(item, i) in escolhas" :key="item.midia.chave">
        <button type="button" class="escolha d-flex align-center gap-default p-sx radius-md" @click="abrir(item.midia)">
          <span class="escolha-capa radius-sx">
            <!-- w154: o slot tem 48px, e numa tela retina o w92 sairia borrado -->
            <img v-if="item.midia.poster" :src="imagem(item.midia.poster, 's')" :alt="item.midia.titulo" loading="lazy" decoding="async" />
            <b v-if="i === 0" class="escolha-selo">1ª</b>
          </span>
          <span class="escolha-corpo">
            <b class="escolha-titulo">{{ item.midia.titulo }}</b>
            <small class="escolha-meta">{{ legenda(item.midia) }}</small>
            <small v-if="item.motivo" class="escolha-motivo">{{ item.motivo }}</small>
          </span>
          <svg class="escolha-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
        </button>
      </li>
    </ol>

    <p v-else-if="vazio" class="nada p-default radius-md">
      Não achei nada novo com essas respostas — você já viu o que combinava. Mude a pegada ou o
      tempo e eu tento de novo.
    </p>

    <div class="rodape d-flex align-center justify-between gap-default">
      <button type="button" class="btn contorno smaller" @click="emit('fechar')">Fechar</button>
      <button type="button" class="btn primary radius-md smaller" :disabled="!podeBuscar || buscando" @click="decidir">
        <span v-if="buscando" class="giro" aria-hidden="true" />
        {{ mostrandoResultado ? 'Trocar' : 'Ver o que eu achei' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0; font-family: var(--display); font-size: 24px; text-align: center; }
.desc { margin: 0 auto 24px; max-width: 40ch; color: var(--muted); font-size: 12px; line-height: 1.55; text-align: center; }

/* ── a frase ── */
.frase-campo { border: 1px solid rgba(244, 237, 224, 0.14); background: rgba(244, 237, 224, 0.04); cursor: text; }
.frase-campo:focus-within { border-color: rgba(var(--gold-rgb), 0.55); }
.frase-lupa { flex: 0 0 auto; width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; }
.frase-input { flex: 1 1 auto; min-width: 0; border: 0; background: none; color: var(--cream); font: 400 13px/1.4 var(--ui); outline: none; }
.frase-input::placeholder { color: var(--muted); }
.frase-leitura { margin: 8px 0 0; flex-wrap: wrap; min-height: 24px; }
.ficha { padding: 4px 8px; background: rgba(var(--gold-rgb), 0.14); color: var(--gold); font-size: 10.5px; font-weight: 800; }
.frase-sobra { color: var(--muted); font-size: 11px; line-height: 1.45; }
.perguntas { margin-top: 16px; }

/* ── perguntas: uma coluna por opção, para o rótulo e a dica caberem lado a lado ── */
.pergunta { margin: 0; padding: 0; border: 0; }
.pergunta-titulo { padding: 0 0 8px; color: var(--muted); font-size: 10px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
/* uma linha por pergunta: colunas pelo nº de opções, para as três linhas terem o mesmo ritmo */
.opcoes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pergunta:last-child .opcoes { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.opcao {
  display: grid;
  /* a grade iguala a altura das opções da linha; sem isto, quem não tem dica fica colado no topo */
  align-content: center;
  gap: 4px;
  padding: 8px;
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.03);
  color: var(--muted);
  font-family: var(--ui);
  text-align: center;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.opcao b { color: var(--cream); font-size: 12.5px; font-weight: 700; }
.opcao small { font-size: 10px; line-height: 1.3; }
.opcao:hover { border-color: rgba(244, 237, 224, 0.24); background: rgba(244, 237, 224, 0.06); }
.opcao.ativo { border-color: rgba(var(--gold-rgb), 0.55); background: rgba(var(--gold-rgb), 0.12); }
.opcao.ativo b { color: var(--gold); }

/* ── a linha-resumo que substitui as perguntas quando há resposta ── */
.resumo { width: 100%; border: 1px dashed rgba(244, 237, 224, 0.14); background: none; cursor: pointer; font-family: var(--ui); }
.resumo:hover { border-color: rgba(var(--gold-rgb), 0.5); }
.resumo-texto { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; color: var(--cream); font-size: 12px; font-weight: 700; text-align: left; }
.resumo-item + .resumo-item::before { content: '·'; margin-right: 8px; color: var(--muted); }
.resumo-trocar { flex: 0 0 auto; color: var(--gold); font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }

/* ── as escolhas ── */
.escolhas { margin: 16px 0 0; padding: 0; list-style: none; }
.escolha-esqueleto { height: 88px; }
.escolha {
  width: 100%;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: rgba(244, 237, 224, 0.03);
  cursor: pointer;
  font-family: var(--ui);
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.escolha:hover, .escolha:focus-visible { background: rgba(244, 237, 224, 0.07); border-color: rgba(var(--gold-rgb), 0.4); transform: translateY(-1px); outline: none; }
.escolha-capa { position: relative; flex: 0 0 48px; width: 48px; height: 72px; overflow: hidden; background: var(--ink-2); }
.escolha-capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
.escolha-selo { position: absolute; top: 0; left: 0; padding: 2px 8px; border-radius: 0 0 8px 0; background: var(--gold); color: #140f08; font-size: 9px; font-weight: 900; }
/* `flex: 1` é o que empurra a seta para a borda direita, em vez de ela colar no texto */
.escolha-corpo { flex: 1 1 auto; display: grid; gap: 4px; min-width: 0; text-align: left; }
.escolha-titulo { color: var(--cream); font-family: var(--display); font-size: 15px; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.escolha-meta { color: var(--muted); font-size: 9.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.escolha-motivo { color: var(--gold); font-size: 11.5px; line-height: 1.4; }
.escolha-seta { flex: 0 0 auto; width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

.nada { margin: 16px 0 0; border: 1px dashed rgba(244, 237, 224, 0.12); color: var(--muted); font-size: 12.5px; line-height: 1.6; text-align: center; }
.rodape { margin-top: 24px; }

@media (max-width: 460px) {
  .opcoes, .pergunta:last-child .opcoes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
