<script setup>
/*
 * Admin, antes das abas do título: o aviso de que o DubLanet traz outro dublador para quem já tem
 * voz (o lote anota em dublagens/{obra}.dublanetDiferente — services/importacaoEmLote.js).
 * Uma linha só: a mensagem e, no outro extremo, "Diferenças" (o modal) e "Importar" (o Importar
 * dublagem já no tópico: a prévia põe os dois lado a lado).
 *
 * No modal, cada ator com os dois nomes e quantas dublagens cada um tem. O botão de cada cartão marca
 * a voz certa — uma ou as duas (outra versão) — e "Salvar" grava no título (utils/indiceDublanet.js →
 * listaEscolhidaDaDivergencia) e guarda o par como pessoas diferentes (o lote não aponta de novo).
 * Quando os nomes parecem a mesma pessoa, "Mesma pessoa" ("Gaby Milani" × "Gabriela Milani") resolve ali mesmo: a de menos dublagens passa para a de mais
 * (a mesma junção dos "Parecidos" de Dubladores) e o nome fica aprendido — a próxima importação
 * já manda para a pessoa certa (indices/apelidosDublagem). Regra: utils/indiceDublanet.js.
 */
import { computed, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import { useRouter } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'
import { useAcoesDublador } from '@/composables/useAcoesDublador'
import { idDoTopicoDublanet } from '@/utils/fichaDublanet'
import { chaveDoParDaDivergencia, decisaoDaDivergencia, itensDoTextoDaDivergencia, listaEscolhidaDaDivergencia, topicoDoAviso } from '@/utils/indiceDublanet'
import { mesmaPessoaProvavel, mesmoPeloApelido, nomesParecidos } from '@/utils/dubladorParecido'
import { mesmoDublador } from '@/utils/listaImportacao'
import { pessoaDaBusca } from '@/utils/pessoasDaBusca'

const props = defineProps({
  chave: { type: String, required: true },
  midia: { type: Object, default: null },
  elenco: { type: Array, default: () => [] }, // o elenco completo (principal, secundário e os do app): quem é o ator de cada diferença
})
const emit = defineEmits(['importar-dublanet'])

const dublagens = useDublagensStore()
const dubladores = useDubladoresStore()
const ui = useUiStore()
const acoes = useAcoesDublador()
const router = useRouter()

// o cartão abre a página da pessoa (quem ainda não está no app não tem página)
function abrirPessoa(lado) {
  if (!lado.noApp || !lado.id) return
  aberto.value = false
  router.push({ name: 'ator', params: { id: lado.id } })
}

const diferente = computed(() => dublagens.conferenciaDe(props.chave).dublanetDiferente || null)
const tid = computed(() => idDoTopicoDublanet(diferente.value?.url || ''))
// anotações antigas (sem itens): só o texto, uma linha por ator
const linhasDeTexto = computed(() => String(diferente.value?.texto || '').split(';').map((t) => t.trim()).filter(Boolean))
const aberto = ref(false)

// quantas dublagens cada um tem: a lista de dubladores (o índice, guardado no aparelho o dia)
const porId = ref(new Map())
const porNome = ref(new Map())
const chaveDoNome = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
// de onde veio: "Kim Possible · Animações Ocidentais" — um tópico de outra produção fica óbvio.
// Avisos antigos não guardaram o tópico: o índice do DubLanet (1 vez por sessão) dá o nome
const entradasDoIndice = ref([])
const deOnde = computed(() => topicoDoAviso(diferente.value, entradasDoIndice.value))
async function abrir() {
  aberto.value = true
  if (!diferente.value?.topico?.titulo && diferente.value?.url) {
    import('@/repositorios/indiceDublanet').then((m) => m.carregarIndiceDublanet()).then((e) => { entradasDoIndice.value = e || [] }).catch(() => {})
  }
  const lista = await dubladores.carregar().catch(() => [])
  porId.value = new Map((lista || []).map((d) => [String(d.id), d]))
  // o de mais dublagens ganha quando dois têm o mesmo nome
  const nomes = new Map()
  for (const d of lista || []) {
    const k = chaveDoNome(d.nome)
    if (!nomes.has(k) || (Number(d.obras) || 0) > (Number(nomes.get(k).obras) || 0)) nomes.set(k, d)
  }
  porNome.value = nomes
}
// avisos antigos guardaram só o texto: os itens saem dele, com as pessoas achadas pelo nome
const itensBrutos = computed(() => (diferente.value?.itens?.length
  ? diferente.value.itens
  : itensDoTextoDaDivergencia(diferente.value?.texto, (nome) => porNome.value.get(chaveDoNome(nome)))))
const itens = computed(() => itensBrutos.value.map((item) => ({ item, ...decisaoDaDivergencia(item, (id) => porId.value.get(id)) })))
// "Mesma pessoa" só quando os nomes parecem a mesma pessoa (Mariana × Alexandre nunca)
const pareceMesma = ({ lados: [cad, dub] }) => Boolean(cad && dub) &&
  (mesmaPessoaProvavel(cad.nome, dub.nome) || mesmoPeloApelido(cad.nome, dub.nome) || nomesParecidos(cad.nome, dub.nome))
const contagem = (lado) => (lado.noApp ? `${lado.obras} ${lado.obras === 1 ? 'dublagem' : 'dublagens'}` : 'não está no app')

const resolvendo = ref('')
async function mesmaPessoa({ item, alvo, origem }) {
  if (resolvendo.value) return
  const passa = origem.noApp && origem.obras > 0
  if (!(await ui.confirmar({
    grupo: 'Dados diferentes no DubLanet',
    titulo: `${origem.nome} é ${alvo.nome}?`,
    mensagem: passa
      ? `As ${origem.obras} dublagens de ${origem.nome} passam para ${alvo.nome} e ${origem.nome} sai da lista. As próximas importações com "${origem.nome}" já vão para ${alvo.nome}. Não dá para desfazer.`
      : `As próximas importações com "${origem.nome}" vão para ${alvo.nome}.`,
    confirmar: 'É a mesma pessoa',
  }))) return
  resolvendo.value = item.ator
  try {
    const destino = alvo.item || { id: alvo.id, nome: alvo.nome, obras: alvo.obras }
    if (passa && origem.item && String(origem.id) !== String(alvo.id)) {
      const n = await acoes.juntarSemPerguntar(origem.item, destino)
      if (n === null) { ui.avisar('Não deu para juntar agora.', { icone: 'aviso' }); return }
    }
    // o nome aprendido: a importação consulta antes de tudo (services/importarDublagem.js)
    const [{ salvarApelidoDublagem }, { normalizarNome }] = await Promise.all([import('@/repositorios/pessoas'), import('@/services/dublagemWiki/marcacao')])
    const pessoa = pessoaDaBusca(destino)
    await salvarApelidoDublagem(normalizarNome(origem.nome), { id: pessoa.id, local: pessoa.local, nome: pessoa.nome })
    await tirarDoAviso(item)
    ui.avisar(`${origem.nome} = ${alvo.nome} ✓`)
  } finally {
    resolvendo.value = ''
  }
}

// tira o ator do aviso; sem nenhum, o aviso sai (um aviso antigo é regravado já com os itens)
async function tirarDoAviso(item) {
  const resto = itensBrutos.value.filter((i) => i.ator !== item.ator)
  await dublagens.marcarDublanetDiferente(props.chave, resto.length ? { ...diferente.value, n: resto.length, itens: resto } : null)
  if (!resto.length) aberto.value = false
}

/* a voz certa de cada ator: { [ator]: { cadastrado: bool, dublanet: bool } } */
const escolhas = ref({})
const LADOS = ['cadastrado', 'dublanet']
const marcado = (d, i) => Boolean(escolhas.value[d.item.ator]?.[LADOS[i]])
const algumMarcado = (d) => LADOS.some((_, i) => marcado(d, i))
function marcar(d, i) {
  const atual = escolhas.value[d.item.ator] || {}
  escolhas.value = { ...escolhas.value, [d.item.ator]: { ...atual, [LADOS[i]]: !atual[LADOS[i]] } }
}
// o ator da diferença no elenco: pelo id (avisos novos) ou pelo nome (os antigos)
const atorDoItem = (item) => props.elenco.find((a) => (item.atorId ? String(a.id) === String(item.atorId) : a.nome === item.ator)) || null

async function salvarEscolha({ item, lados: [cad, dub] }) {
  const escolha = escolhas.value[item.ator] || {}
  if (resolvendo.value || !(escolha.cadastrado || escolha.dublanet)) return
  const ator = atorDoItem(item)
  if (!ator && escolha.dublanet) { ui.avisar(`${item.ator} não está no elenco daqui: use "Importar e comparar".`); return }
  resolvendo.value = item.ator
  try {
    // só a de aqui: nada muda no título (o DubLanet é que errou)
    if (escolha.dublanet) {
      const lista = listaEscolhidaDaDivergencia(dublagens.dubladoresDe(props.chave, ator.id), item, escolha, mesmoDublador)
      const r = await dublagens.definir(props.chave, ator, lista, props.midia)
      if (!(r === true || r?.ok)) { ui.avisar(r?.aviso || 'Não deu para salvar agora.'); return }
    }
    // duas pessoas: o lote não aponta mais esse par (indices/naoMesmaPessoa)
    const [a, b] = chaveDoParDaDivergencia(item).split('|')
    const { marcarNaoMesmaPessoa } = await import('@/repositorios/pessoas')
    await marcarNaoMesmaPessoa(a, b).catch(() => false)
    await tirarDoAviso(item)
    ui.avisar(escolha.cadastrado && escolha.dublanet ? `${item.ator}: ${cad.nome} e ${dub.nome} ✓`
      : `${item.ator}: ${escolha.dublanet ? dub.nome : cad.nome} ✓`)
  } finally {
    resolvendo.value = ''
  }
}

function importar() {
  aberto.value = false
  if (tid.value) emit('importar-dublanet', tid.value)
}
async function conferido() {
  aberto.value = false
  await dublagens.marcarDublanetDiferente(props.chave, null)
}
</script>

<template>
  <section v-if="diferente" class="alerta-dublanet d-flex align-center justify-between gap-default p-default radius-default m-b-md" role="status">
    <p class="mensagem d-flex align-center gap-sx m-0">
      <IconeApp nome="reportar" />
      <span><strong>Tem dados diferentes no DubLanet</strong> · {{ diferente.n }} {{ diferente.n === 1 ? 'ator' : 'atores' }}</span>
    </p>
    <div class="botoes d-flex align-center gap-sx">
      <button class="btn-secundario pequeno" type="button" @click="abrir">Diferenças</button>
      <button v-if="tid" class="btn-principal pequeno" type="button" @click="importar">Importar</button>
    </div>

    <ModalBase :aberto="aberto" rotulo="Diferenças no DubLanet" largura="560px" @fechar="aberto = false">
      <h2 class="titulo-modal">Diferenças no DubLanet</h2>
      <p class="descricao-modal">O tópico traz outro nome para quem já tem voz aqui. Nada foi trocado.</p>
      <p v-if="deOnde" class="de-onde d-flex align-center justify-center gap-sx m-0 m-t-sx">
        <span class="txt-color-muted">Do tópico</span>
        <a v-if="diferente.url" :href="diferente.url" target="_blank" rel="noopener">{{ deOnde }}</a>
        <strong v-else>{{ deOnde }}</strong>
      </p>
      <!-- cada ator: o personagem em cima e as duas pessoas embaixo, uma por linha (o cartão da aba Elenco) -->
      <div class="diferencas d-grid gap-default m-t-default">
        <section v-for="d in itens" :key="d.item.ator" class="diferenca d-grid gap-sx p-default radius-default">
          <h3 class="m-0">{{ d.item.personagem || d.item.ator }}<small v-if="d.item.personagem" class="txt-color-muted"> · {{ d.item.ator }}</small></h3>
          <!-- o cartão abre a página; o botão dele marca a voz certa (uma ou as duas) -->
          <CartaoPessoa
            v-for="(lado, i) in d.lados"
            :key="i"
            :class="{ escolhido: marcado(d, i) }"
            :pessoa="{ id: lado.id, nome: lado.nome, foto: lado.item?.foto || null, soNoApp: !lado.id || String(lado.id).startsWith('mw-'), personagem: `${i ? 'No DubLanet' : 'Cadastrado aqui'} · ${contagem(lado)}` }"
            @abrir="abrirPessoa(lado)"
          >
            <template #acoes>
              <button
                class="escolher pequeno"
                :class="marcado(d, i) ? 'btn-principal' : 'btn-secundario'"
                type="button"
                :aria-pressed="marcado(d, i)"
                :title="`${lado.nome} dubla ${d.item.personagem || d.item.ator} neste título`"
                @click.stop="marcar(d, i)"
              >{{ marcado(d, i) ? '✓ Esta voz' : 'Esta voz' }}</button>
            </template>
          </CartaoPessoa>
          <div class="acoes d-flex flex-wrap align-center justify-end gap-default">
            <span v-if="resolvendo === d.item.ator" class="txt-color-muted">Gravando…</span>
            <template v-else>
              <button v-if="pareceMesma(d)" class="link-modal" type="button" :disabled="Boolean(resolvendo)" :title="`Juntar em ${d.alvo.nome}`" @click="mesmaPessoa(d)">Mesma pessoa: fica {{ d.alvo.nome }}</button>
              <small v-if="!algumMarcado(d)" class="txt-color-muted">Marque a voz certa: uma ou as duas</small>
              <button v-else class="btn-principal pequeno" type="button" :disabled="Boolean(resolvendo)" @click="salvarEscolha(d)">Salvar</button>
            </template>
          </div>
        </section>
        <p v-for="t in itens.length ? [] : linhasDeTexto" :key="t" class="diferenca p-default radius-default m-0">{{ t }}</p>
      </div>
      <div class="d-flex flex-wrap align-center justify-between gap-default m-t-md">
        <div class="d-flex align-center gap-default">
          <a v-if="diferente.url" class="link-modal" :href="diferente.url" target="_blank" rel="noopener">Abrir o tópico</a>
          <button class="link-modal" type="button" title="Já conferi: tirar o aviso" @click="conferido">Conferido</button>
        </div>
        <button v-if="tid" class="btn-principal" type="button" @click="importar">Importar e comparar</button>
      </div>
    </ModalBase>
  </section>
</template>

<style scoped>
.alerta-dublanet { width: 100%; border: 1px solid rgba(var(--erro-rgb), 0.45); background: rgba(var(--erro-rgb), 0.08); }
.mensagem { min-width: 0; color: var(--cream); font-size: 0.8125rem; }
.mensagem strong { color: var(--erro); font-family: var(--ui); }
.mensagem :deep(svg) { width: 18px; height: 18px; color: var(--erro); flex-shrink: 0; }
.botoes { flex-shrink: 0; }
.diferenca { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); font-size: 0.8125rem; line-height: 1.5; }
.diferenca h3 { font-family: var(--ui); font-size: 0.875rem; }
.link-modal { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 0.8125rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link-modal:hover, .link-modal:focus-visible { color: var(--cream); outline: none; }
.escolhido { border-color: rgba(var(--selecao-rgb), 0.6); }
.escolher { flex-shrink: 0; }
.de-onde { flex-wrap: wrap; font-size: 0.8125rem; text-align: center; }
.de-onde a { color: var(--gold); font-weight: 700; }
/* celular: a mensagem numa linha, os dois botões embaixo, dividindo a largura */
@media (max-width: 560px) {
  .alerta-dublanet { flex-wrap: wrap; }
  .botoes { width: 100%; }
  .botoes > * { flex: 1; }
  .diferenca .acoes { justify-content: space-between; }
}
</style>
