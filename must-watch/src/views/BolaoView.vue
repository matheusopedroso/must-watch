<script setup>
/*
 * Bolão do Oscar (/bolao/<ano>): escolher quem leva cada categoria até a hora da cerimônia, jogar
 * com os amigos em grupos e ver o placar quando saírem os vencedores.
 *   Palpites  as 10 principais e, num "mais categorias", as técnicas (components/bolao/CategoriaBolao)
 *   Grupos    criar, entrar pelo código ou pelo link (?grupo=), chamar os amigos (GruposBolao)
 *   Placar    o geral, depois da cerimônia (PlacarBolao)
 * O estado e o custo: composables/useBolao.js. As regras (prazo, pesos, pontos): utils/bolao.js.
 * Quem grava (e confere o prazo): functions/bolao.js. Precisa da conta Google com acesso ao beta.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TopoPagina from '@/components/TopoPagina.vue'
import Abas from '@/components/Abas.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import CategoriaBolao from '@/components/bolao/CategoriaBolao.vue'
import GruposBolao from '@/components/bolao/GruposBolao.vue'
import PlacarBolao from '@/components/bolao/PlacarBolao.vue'
import { useBolao } from '@/composables/useBolao'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { apurarBolao } from '@/repositorios/bolao'
import { OSCAR, anoDoOscar } from '@/utils/temas'
import { lerCodigoGrupo, tempoAteFechar } from '@/utils/bolao'
import { formatarData } from '@/utils/datas'
import { numero, plural } from '@/utils/numeros'
import { definirSeo } from '@/utils/seo'

const route = useRoute()
const router = useRouter()
const conta = useContaStore()
const ui = useUiStore()

const ano = computed(() => (OSCAR[Number(route.params.ano)] ? Number(route.params.ano) : anoDoOscar()))
const bolao = useBolao(() => ano.value)
const eu = computed(() => conta.usuario?.uid || '')
const comConta = computed(() => conta.conectadoGoogle && conta.acesso)
const fechado = computed(() => bolao.situacao.value === 'fechado')

const datas = computed(() => OSCAR[ano.value] || {})
const cerimonia = computed(() => formatarData(datas.value.cerimonia, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))
const resumo = computed(() => {
  if (bolao.situacao.value === 'antes') return `Abre em ${formatarData(`${datas.value.indicados}T12:00:00`, { day: 'numeric', month: 'long' })}`
  if (bolao.situacao.value === 'aberto') return `Palpites abertos · ${tempoAteFechar(ano.value)}`
  return bolao.placar.value?.apuradas ? `${plural(bolao.placar.value.apuradas, 'categoria apurada', 'categorias apuradas')}` : 'Palpites fechados'
})
const PONTOS = 'Melhor Filme vale 5 pontos; direção e atuação, 3; roteiros, animação e internacional, 2; as técnicas, 1.'
const descricao = computed(() => (fechado.value
  ? `Os palpites fecharam quando a cerimônia começou (${cerimonia.value}). O placar sai enquanto os prêmios são entregues. ${PONTOS}`
  : `Escolha quem leva cada categoria. Os palpites fecham quando a cerimônia começar (${cerimonia.value}, horário de Brasília). ${PONTOS}`))
watch(ano, (a) => definirSeo({ titulo: `Bolão do Oscar ${a} | Must Watch`, robots: 'noindex,nofollow' }), { immediate: true })

/* abas: o placar só existe depois da cerimônia */
const aba = ref('palpites')
const abas = computed(() => [
  { id: 'palpites', rotulo: 'Palpites' },
  { id: 'grupos', rotulo: 'Grupos', total: bolao.grupos.value.length || undefined },
  ...(fechado.value ? [{ id: 'placar', rotulo: 'Placar' }] : []),
])

const principais = computed(() => bolao.categorias.value.filter((c) => c.principal))
const tecnicas = computed(() => bolao.categorias.value.filter((c) => !c.principal))
const vencedoresDe = (chave) => bolao.vencedores.value?.[chave] || []

/* entrar na conta antes de qualquer gravação (o modal do app, com o convite para quem não tem acesso) */
async function comLogin(acao) {
  if (await ui.exigirLogin('bolao', acao)) acao()
}
const salvar = () => comLogin(() => bolao.salvar())
const escolher = (categoria, id) => bolao.escolher(categoria, id)

/* o link de convite: ?grupo=CODIGO → o aviso para entrar no grupo */
const convite = computed(() => lerCodigoGrupo(route.query.grupo))
const jaNoGrupo = computed(() => (bolao.meu.value?.grupos || []).includes(convite.value))
function limparConvite() {
  const { grupo: _usado, ...resto } = route.query
  router.replace({ query: resto })
}
function entrarPeloLink() {
  comLogin(async () => {
    const r = await bolao.grupo('entrar', { codigo: convite.value })
    if (r) {
      ui.avisar(r.jaEstava ? `Você já está em ${r.nome}` : `Você entrou em ${r.nome} ✓`)
      limparConvite()
      aba.value = 'grupos'
    }
  })
}
watch(convite, (c) => { if (c) aba.value = 'grupos' }, { immediate: true })

async function criarGrupo(nome) {
  comLogin(async () => {
    const r = await bolao.grupo('criar', { nome })
    if (r) ui.avisar(`Grupo ${r.nome} criado ✓ Agora chame os amigos.`)
  })
}
const entrarGrupo = (codigo) => comLogin(async () => {
  const r = await bolao.grupo('entrar', { codigo })
  if (r) ui.avisar(r.jaEstava ? `Você já está em ${r.nome}` : `Você entrou em ${r.nome} ✓`)
})
async function sairGrupo(codigo) {
  const g = bolao.grupos.value.find((x) => x.codigo === codigo)
  const ok = await ui.confirmar({ grupo: 'Bolão', titulo: `Sair de ${g?.nome || 'o grupo'}?`, mensagem: 'Seus palpites continuam valendo no placar geral.', confirmar: 'Sair' })
  if (ok) await bolao.grupo('sair', { codigo })
}

/* o placar geral: a sua linha aparece mesmo fora dos primeiros */
const minhaLinha = computed(() => {
  const m = bolao.meu.value
  return m?.posicao ? { uid: eu.value, nome: m.nome, foto: m.foto, pontos: m.pontos || 0, acertos: m.acertos || 0, posicao: m.posicao } : null
})
const linhasPlacar = computed(() => {
  const ranking = bolao.placar.value?.ranking || []
  return minhaLinha.value && !ranking.some((l) => l.uid === eu.value) ? [...ranking, minhaLinha.value] : ranking
})

/* admin: apurar de novo (vencedor corrigido na Wikipédia depois da noite) */
const apurando = ref(false)
async function apurarAgora() {
  apurando.value = true
  try {
    const r = await apurarBolao(ano.value)
    ui.avisar(`Apurado ✓ ${numero(r.participantes)} participantes, ${r.apuradas} categorias`)
    await bolao.carregar()
  } catch (e) {
    ui.avisar(e?.message || 'Não deu para apurar agora.')
  } finally {
    apurando.value = false
  }
}
</script>

<template>
  <TopoPagina
    :titulo="`Bolão do Oscar ${ano}`"
    :resumo="resumo"
    :descricao="descricao"
  >
    <template #direita><Abas v-model="aba" :abas="abas" rotulo="Seções do bolão" direita /></template>
  </TopoPagina>

  <div class="bolao m-b-md">
    <!-- chegou pelo link de um grupo -->
    <section v-if="convite && !jaNoGrupo" class="aviso d-flex flex-wrap align-center gap-default p-default radius-default m-b-md">
      <p class="m-0">Você foi chamado para um grupo do bolão (código <strong>{{ convite }}</strong>).</p>
      <span class="d-flex gap-sx m-l-auto">
        <button class="link" type="button" @click="limparConvite">agora não</button>
        <button class="btn primary radius-md medium" type="button" :disabled="bolao.ocupadoGrupo.value" @click="entrarPeloLink">Entrar no grupo</button>
      </span>
    </section>

    <section v-if="!comConta" class="aviso d-flex flex-wrap align-center gap-default p-default radius-default m-b-md">
      <p class="m-0">Para palpitar e jogar com os amigos, entre com a sua conta Google.</p>
      <button class="btn primary radius-md medium m-l-auto" type="button" @click="comLogin(() => bolao.carregar())">Entrar</button>
    </section>

    <div v-if="bolao.carregando.value" class="d-grid gap-default" aria-busy="true">
      <div v-for="n in 3" :key="n" class="esqueleto radius-default esq-categoria" />
    </div>

    <!-- palpites -->
    <template v-else-if="aba === 'palpites'">
      <EstadoVazio
        v-if="!bolao.categorias.value.length"
        emoji="🏆"
        :titulo="bolao.situacao.value === 'antes' ? 'Os indicados ainda não saíram' : 'Os indicados não carregaram'"
        :texto="bolao.situacao.value === 'antes'
          ? `A Academia anuncia os indicados em ${formatarData(`${datas.indicados}T12:00:00`, { day: 'numeric', month: 'long' })}: aí os palpites abrem. Já dá para montar o seu grupo de amigos.`
          : 'Tente de novo daqui a pouco.'"
      />
      <template v-else>
        <p class="contagem m-0 m-b-md txt-color-muted">
          {{ bolao.contagem.value.principais }} de {{ principais.length }} principais
          <template v-if="bolao.contagem.value.tecnicas"> · {{ plural(bolao.contagem.value.tecnicas, 'técnica', 'técnicas') }}</template>
          <template v-if="fechado && bolao.meu.value?.pontos !== undefined"> · <strong class="txt-color-primary">{{ plural(bolao.meu.value.pontos, 'ponto', 'pontos') }}</strong></template>
        </p>
        <div class="d-grid gap-md">
          <CategoriaBolao
            v-for="c in principais" :key="c.chave" :categoria="c" :palpite="bolao.rascunho.value[c.chave] || ''"
            :fechado="!bolao.aberto.value" :vencedores="vencedoresDe(c.chave)" @escolher="escolher"
          />
        </div>
        <details v-if="tecnicas.length" class="mais m-t-md">
          <summary class="d-flex align-center gap-sx p-default radius-default">
            Mais categorias ({{ tecnicas.length }}) <span class="txt-color-muted">· opcionais, 1 ponto cada</span>
          </summary>
          <div class="d-grid gap-md m-t-md">
            <CategoriaBolao
              v-for="c in tecnicas" :key="c.chave" :categoria="c" :palpite="bolao.rascunho.value[c.chave] || ''"
              :fechado="!bolao.aberto.value" :vencedores="vencedoresDe(c.chave)" @escolher="escolher"
            />
          </div>
        </details>
      </template>
    </template>

    <!-- grupos -->
    <GruposBolao
      v-else-if="aba === 'grupos'"
      :ano="ano" :grupos="bolao.grupos.value" :fechado="fechado" :eu="eu" :categorias="bolao.categorias.value" :ocupado="bolao.ocupadoGrupo.value"
      @criar="criarGrupo" @entrar="entrarGrupo" @sair="sairGrupo"
    />

    <!-- placar geral -->
    <template v-else-if="aba === 'placar'">
      <p v-if="minhaLinha" class="m-0 m-b-default">
        Você está em <strong class="txt-color-primary">{{ minhaLinha.posicao }}º</strong> de {{ numero(bolao.placar.value?.participantes) }},
        com {{ plural(minhaLinha.pontos, 'ponto', 'pontos') }}.
      </p>
      <PlacarBolao v-if="linhasPlacar.length" :linhas="linhasPlacar" :eu="eu" />
      <EstadoVazio v-else emoji="⏳" titulo="O placar sai durante a cerimônia" texto="A apuração roda de meia em meia hora enquanto os prêmios são entregues." />
      <button v-if="conta.usuario?.admin" class="btn contorno medium m-t-md" type="button" :disabled="apurando" @click="apurarAgora">
        {{ apurando ? 'Apurando…' : 'Apurar agora (admin)' }}
      </button>
    </template>
  </div>

  <!-- palpites sem salvar: a barra fica à vista até salvar -->
  <div v-if="bolao.aberto.value && bolao.mudou.value" class="salvar position-fixed d-flex align-center gap-default p-sx radius-pilula" role="status">
    <span>Palpites sem salvar</span>
    <button class="btn primary radius-md medium" type="button" :disabled="bolao.salvando.value" @click="salvar">
      {{ bolao.salvando.value ? 'Salvando…' : 'Salvar palpites' }}
    </button>
  </div>
</template>

<style scoped>
.bolao { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin-inline: auto; }
.aviso { border: 1px solid rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.08); font-size: 14px; }
.contagem { font-size: 14px; }
.esq-categoria { height: 320px; }
.mais summary { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03); cursor: pointer; font-weight: 700; list-style: none; }
.mais summary::-webkit-details-marker { display: none; }
.mais summary::after { content: '▾'; margin-left: auto; color: var(--muted); }
.mais[open] summary::after { content: '▴'; }
/* acima da barra de baixo do celular (a TabBar) e centralizada no computador */
.salvar {
  left: 50%; bottom: 24px; z-index: 60; transform: translateX(-50%);
  border: 1px solid rgba(var(--gold-rgb), 0.5); background: rgba(var(--vidro-rgb), 0.92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45); font-size: 14px; white-space: nowrap;
}
.salvar > span { padding-left: 16px; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: var(--texto-min); text-decoration: underline; cursor: pointer; }
@media (max-width: 560px) {
  .salvar { bottom: calc(env(safe-area-inset-bottom, 0px) + 96px); }
}
</style>
