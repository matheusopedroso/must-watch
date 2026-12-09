<script setup>
import { gruposPorPapel, separarPapel } from '@/utils/papelDublador'
import { rotaPersonagem } from '@/utils/personagensDaObra'
import IconeApp from '@/components/IconeApp.vue'
import { estudiosParaExibir } from '@/utils/estudiosDublagem'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import { rotuloTemporadas } from '@/utils/temporadas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { usePessoasStore } from '@/stores/pessoas'
import { useContaStore } from '@/stores/conta'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { slugEstudio } from '@/utils/nomeEstudio'
import { nomeParaExibir } from '@/services/nomesLatinos'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  ator: { type: Object, default: null },
  titulo: { type: String, default: '' },
  lista: { type: Array, default: () => [] },
  fonte: { type: Object, default: null }, // { nome, url } da página de origem (wiki, DubLanet, AniList)
  // versões da ficha ({ id, estudio, ano }): quem está em mais de uma mostra o estúdio de cada uma
  versoes: { type: Array, default: () => [] },
  // o outro papel procurado na busca do Elenco ("Gonbe"): o grupo dele vem primeiro, destacado
  destaque: { type: String, default: '' },
  // a obra ({ chave } ou { tipo, id }): com ela, o nome de cada personagem leva à página dele
  obra: { type: Object, default: null },
})
const emit = defineEmits(['abrir', 'fechar'])
const estudiosDe = (d) => estudiosParaExibir(d, props.versoes)

/*
 * Os dubladores em seções pelo papel (utils/papelDublador.js): primeiro os do personagem do ator;
 * depois "Outros papéis", uma seção por personagem (no anime o mesmo ator original faz vários: a
 * seiyū da Nami também faz a Aphelandra e o Gonbe). Sem outros papéis, fica uma lista só, sem títulos.
 */
const personagemLimpo = computed(() => String(props.ator?.personagem || '').replace(/\s*\((?:voz|voice)\)\s*/gi, '').trim())
const secoes = computed(() => {
  const { principal, outros } = gruposPorPapel(props.lista, props.ator)
  const alvo = props.destaque.trim().toLowerCase()
  const eAlvo = (g) => Boolean(alvo) && g.papel.toLowerCase() === alvo
  const ordenados = alvo ? [...outros].sort((a, b) => Number(eAlvo(b)) - Number(eAlvo(a))) : outros
  return [
    principal.length && {
      chave: '::principal',
      titulo: outros.length && personagemLimpo.value ? `Como ${personagemLimpo.value}` : '',
      rota: rotaPersonagem(props.obra, personagemLimpo.value),
      dubladores: principal,
    },
    ...ordenados.map((g, i) => ({
      chave: g.papel,
      titulo: g.papel,
      rota: rotaPersonagem(props.obra, g.papel),
      dubladores: g.dubladores,
      primeiroOutro: i === 0 && principal.length > 0,
      destacado: eAlvo(g),
    })),
  ].filter(Boolean)
})

// foto do complemento local para quem não tem foto (ex.: dublador sem TMDB)
const pessoas = usePessoasStore()
const router = useRouter()
function abrirEstudio(nome) {
  const id = slugEstudio(nome)
  if (!id) return
  emit('fechar')
  router.push({ name: 'estudio', params: { id } })
}
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
watch(() => [props.aberto, props.lista], ([aberto, lista]) => {
  if (!aberto) return
  const ids = (lista || []).map(idDaPessoa).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })

/*
 * "Ouvir": quem tem amostra de voz ganha o botão; abre o mesmo modal da página do dublador
 * (components/pessoa/ModalAmostrasVoz.vue, só para ouvir — adicionar e tirar ficam na página dele).
 * As amostras vêm no complemento que a lista já carrega: nenhuma leitura a mais. O modal só é
 * baixado no primeiro toque.
 */
const ModalAmostrasVoz = defineAsyncComponent(() => import('@/components/pessoa/ModalAmostrasVoz.vue'))
const amostrasDe = (d) => pessoas.complementoDe(idDaPessoa(d))?.amostras || []
const ouvindo = ref(null) // { id, nome, amostras } — fica depois de fechar, para o modal sair animado
const vendoAmostras = ref(false)
function ouvir(d) {
  ouvindo.value = { id: idDaPessoa(d), nome: d.nome, amostras: amostrasDe(d) }
  vendoAmostras.value = true
}

/* Admin: puxar os dados do dublador pela Dublagem Wiki (mesma função da tela "Completar dubladores") */
const conta = useContaStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const puxando = ref({}) // id -> 'carregando' | 'completado' | 'nada-novo' | 'sem-pagina' | 'erro'
const DICAS = {
  carregando: 'Buscando na wiki…',
  completado: 'Dados preenchidos pela wiki',
  'nada-novo': 'A wiki não tem nada novo',
  'sem-pagina': 'Sem página na wiki com esse nome',
  erro: 'Não foi possível buscar agora',
}
const estadoDe = (d) => puxando.value[idDaPessoa(d)] || null
async function puxarDaWiki(d) {
  const id = idDaPessoa(d)
  if (!id || estadoDe(d) === 'carregando') return
  puxando.value = { ...puxando.value, [id]: 'carregando' }
  let status = 'erro'
  try {
    status = (await pessoas.completarPelaWiki(id, d.nome)).status
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível puxar da wiki:', erro)
  }
  puxando.value = { ...puxando.value, [id]: status }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="255" rotulo="Dubladores" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Dubladores</h2>
    <p class="descricao-modal">
      Vozes de <b>{{ nomeParaExibir(ator) }}</b>
      <template v-if="ator?.personagem"> como <RouterLink v-if="rotaPersonagem(obra, personagemLimpo)" class="papel-link" :to="rotaPersonagem(obra, personagemLimpo)" @click="emit('fechar')">{{ personagemLimpo }}</RouterLink><template v-else>{{ ator.personagem }}</template></template>
      <template v-if="titulo"> em <i>{{ titulo }}</i></template>
    </p>

    <div class="d-grid gap-default">
      <section v-for="g in secoes" :key="g.chave" class="d-grid gap-sx" :class="{ 'outros-papeis p-t-default': g.primeiroOutro, destacado: g.destacado }">
        <h3 v-if="g.primeiroOutro" class="rotulo-caps txt-color-muted m-0">Outros papéis de {{ nomeParaExibir(ator) }}</h3>
        <h4 v-if="g.titulo" class="papel m-0">
          <!-- o personagem leva à página dele (as vozes, o ator original, as outras obras) -->
          <RouterLink v-if="g.rota" class="papel-link" :to="g.rota" @click="emit('fechar')">{{ g.titulo }}</RouterLink>
          <template v-else>{{ g.titulo }}</template>
        </h4>
        <div class="lista">
          <div
            v-for="d in g.dubladores"
            :key="idDaPessoa(d) || d.nome"
            class="item clicavel"
            @click="emit('abrir', d)"
          >
            <FotoPessoa :foto="fotoDe(d)" :pessoa-id="idDaPessoa(d)" :alt="d.nome" :tamanho="44" />
            <div class="info">
              <!-- o nome é o botão que abre o dublador (teclado e leitor de tela); a linha toda abre no clique.
                   A linha não é um "botão": tem os botões do estúdio e do "ouvir" dentro -->
              <span class="nome">
                <button class="nome-abrir" type="button" @click.stop="emit('abrir', d)">{{ d.nome }}</button>
                <span v-if="pessoas.complementoDe(idDaPessoa(d))?.starTalent" class="star" title="Star talent: celebridade convidada para dublar">★ Star talent</span>
              </span>
              <span v-if="estudiosDe(d).length || d.temporadas?.length" class="estudio">
                <template v-if="d.temporadas?.length">{{ rotuloTemporadas(d.temporadas) }}</template>
                <span v-if="d.temporadas?.length && estudiosDe(d).length"> · </span>
                <!-- um estúdio, vários com as temporadas de cada (Herbert Richers T1–7 · Cinevideo T8–10)
                     ou um por dublagem (Double Sound (1998) · Delart (2011)) -->
                <template v-for="(e, i) in estudiosDe(d)" :key="e.nome">
                  <span v-if="i"> · </span>
                  <button class="estudio-link" type="button" @click.stop="abrirEstudio(e.nome)">{{ e.nome }}</button>
                  <template v-if="e.detalhe"> ({{ e.detalhe.replace(/^Temporadas? /, 'T') }})</template>
                </template>
              </span>
              <!-- a anotação ("criança", "canções"); o papel já é o título da seção -->
              <span v-if="separarPapel(d).observacao" class="observacao">{{ separarPapel(d).observacao }}</span>
            </div>
            <button
              v-if="amostrasDe(d).length"
              class="acao-redonda ouvir"
              type="button"
              :title="`Ouvir a voz de ${d.nome}`"
              :aria-label="`Ouvir as amostras de voz de ${d.nome}`"
              @click.stop="ouvir(d)"
              @keydown.stop
            >
              <IconeApp nome="ouvir" />
            </button>
            <button
              v-if="ehAdmin"
              class="acao-redonda puxar"
              :class="estadoDe(d)"
              type="button"
              :disabled="estadoDe(d) === 'carregando'"
              :title="DICAS[estadoDe(d)] || 'Puxar dados da Dublagem Wiki'"
              :aria-label="DICAS[estadoDe(d)] || `Puxar dados de ${d.nome} da Dublagem Wiki`"
              @click.stop="puxarDaWiki(d)"
              @keydown.stop
            >
              <svg class="traco" v-if="estadoDe(d) === 'completado'" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
              <svg class="traco" v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
            </button>
            <IconeApp nome="seta-direita" class="seta" />
          </div>
        </div>
      </section>
    </div>
    <CreditoDublagem :url="fonte?.url || ''" :nome="fonte?.nome || ''" :anilist="lista.some((d) => d.origem === 'anilist')" />
  </ModalBase>

  <ModalAmostrasVoz
    v-if="ouvindo"
    :aberto="vendoAmostras && aberto"
    :pessoa-id="ouvindo.id"
    :nome="ouvindo.nome"
    :amostras="ouvindo.amostras"
    @fechar="vendoAmostras = false"
  />
</template>

<style scoped>
.lista { display: grid; gap: 8px; }
/* "Outros papéis": uma linha fina separa do personagem do ator; cada papel com o nome em cima */
.outros-papeis { border-top: 1px solid rgba(var(--cream-rgb), 0.08); }
.papel { font-family: var(--ui); font-size: 0.75rem; font-weight: 700; color: var(--cream); }
.destacado .papel { color: var(--gold); }
.papel-link { color: inherit; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgba(var(--cream-rgb), 0.3); }
.papel-link:hover { color: var(--gold); text-decoration-color: currentColor; }
.item {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 8px; border-radius: 14px;
  font: inherit; color: inherit; text-align: left;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.clicavel { cursor: pointer; }
.clicavel:hover { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); }
.info { flex: 1; min-width: 0; }
.nome { display: block; font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.estudio { display: block; margin-top: 4px; color: var(--muted); font-family: var(--ui); font-size: 0.6875rem; }
.estudio-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.estudio-link:hover {
  color: var(--gold);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.star {
  display: inline-block; margin-left: 8px; padding: 4px 8px; border-radius: 999px; vertical-align: 1px;
  border: 1px solid rgba(var(--gold-rgb), 0.5); color: var(--gold);
  font-family: var(--ui); font-size: 0.6562rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
}
.observacao { display: block; margin-top: 4px; color: var(--gold); font-family: var(--ui); font-size: 0.6875rem; font-style: italic; }
svg { width: 18px; height: 18px; stroke: var(--muted); stroke-width: 1.8; }
.seta { width: 16px; height: 16px; flex: 0 0 auto; }
.clicavel:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
/* os botões redondos no fim da linha: ouvir (todos) e puxar da wiki (admin) */
.acao-redonda {
  display: grid; place-items: center; width: 32px; height: 32px; flex: 0 0 auto; padding: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.12); border-radius: 50%; background: none; cursor: pointer;
}
.acao-redonda svg { width: 15px; height: 15px; }
.acao-redonda:hover { border-color: var(--gold); }
.acao-redonda:hover svg { stroke: var(--gold); }
.ouvir { border-color: rgba(var(--gold-rgb), 0.45); }
.ouvir :deep(svg) { stroke: var(--gold); fill: none; }
.puxar.carregando { cursor: default; animation: pulsar 1s ease-in-out infinite; }
.puxar.completado { border-color: rgba(var(--teal-rgb), 0.6); }
.puxar.completado svg { stroke: var(--teal); }
.puxar.sem-pagina, .puxar.nada-novo { opacity: 0.45; }
.puxar.erro { border-color: rgba(var(--erro-rgb), 0.6); }
.puxar.erro svg { stroke: var(--erro); }
@keyframes pulsar { 50% { opacity: 0.4; } }
/* o nome que abre o dublador: botão com o visual do texto */
.nome-abrir { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.item.clicavel:focus-within { border-color: rgba(var(--gold-rgb), 0.46); }
</style>
