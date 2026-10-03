<script setup>
/*
 * Todos os dubladores cadastrados, com busca e "carregar mais" (mesmo molde de /estudios).
 * Desativados (homônimos, duplicados) não aparecem para o público.
 * Admin: vê os desativados com selo, filtra os sem TMDB (criados pela importação)
 * e, pelo menu de cada cartão, sincroniza com o TMDB ou exclui o dublador.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useContaStore } from '@/stores/conta'
import { useDubladoresStore } from '@/stores/dubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useSincronizarPessoa } from '@/composables/useSincronizarPessoa'
import { useNaoDublador } from '@/composables/useNaoDublador'
import { ehIdLocal } from '@/utils/pessoaLocal'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { useDublagensStore } from '@/stores/dublagens'
import BotaoAtualizar from '@/components/BotaoAtualizar.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import CartaoVoz from '@/components/CartaoVoz.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'

const router = useRouter()
const conta = useContaStore()
const dubladores = useDubladoresStore()
const pessoas = usePessoasStore()
const ui = useUiStore()
const dublagens = useDublagensStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

const carregando = ref(false)
const filtro = ref('todos') // admin: todos | semTmdb | desativados
const FILTROS_ADMIN = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'semTmdb', rotulo: 'Sem TMDB' },
  { id: 'desativados', rotulo: 'Desativados' },
]

// nome e foto corrigidos à mão (pessoas/) ganham do índice
const nomeDe = (d) => pessoas.complementoDe(d.id)?.nome || d.nome
const fotoDe = (d) => pessoas.fotoFinal(d.id, d.foto)

const lista = computed(() => dubladores.ordenados)
const listaDubladores = useListaPesquisavel(lista, {
  textoDe: (d) => [nomeDe(d), ...d.titulos, ...d.estudios],
  filtro: (d) => {
    const desativado = pessoas.estaDesativada(d.id)
    if (!ehAdmin.value) return !desativado
    if (filtro.value === 'semTmdb') return ehIdLocal(d.id)
    if (filtro.value === 'desativados') return desativado
    return true
  },
  porPagina: 24,
})
watch(filtro, () => listaDubladores.voltarAoInicio())

// complemento (nome/foto) só de quem está na tela
watch(
  () => listaDubladores.visiveis.value.map((d) => d.id),
  (ids) => { if (ids.length) pessoas.carregarVarios(ids) },
  { immediate: true },
)

async function carregar(forcar = false) {
  carregando.value = true
  try {
    await Promise.all([dubladores.carregar(forcar), pessoas.carregarDesativadas()])
  } finally {
    carregando.value = false
  }
}
onMounted(() => carregar())

const detalhe = (d) => `${d.obras} ${d.obras === 1 ? 'título' : 'títulos'}`
const resumo = (d) => [d.estudios.join(', '), d.titulos.join(' · ')].filter(Boolean).join(' — ')
const abrir = (d) => router.push({ name: 'ator', params: { id: d.id } })

/* Admin: "⋮" de cada cartão abre a folha de ações */
const dubladorMenu = ref(null)
const opcoesMenu = computed(() => {
  const d = dubladorMenu.value
  if (!d) return []
  return [
    {
      id: 'wiki',
      icone: 'wiki',
      rotulo: 'Completar pela wiki',
      descricao: 'Preenche só o que falta (foto, biografia, datas) pela página com o mesmo nome',
    },
    {
      id: 'descricao',
      icone: 'texto',
      rotulo: 'Gerar descrição',
      descricao: pessoas.complementoDe(d.id)?.biografia
        ? 'Substitui a biografia atual por um texto com os trabalhos cadastrados'
        : 'Monta a biografia com os trabalhos cadastrados (atores, títulos e estúdios)',
    },
    {
      id: 'sincronizar',
      icone: 'sincronizar',
      rotulo: 'Sincronizar dados',
      descricao: ehIdLocal(d.id) ? 'Sem página no TMDB para sincronizar' : 'Busca nome e foto no TMDB e atualiza as dublagens',
      desativado: ehIdLocal(d.id),
    },
    !ehIdLocal(d.id) && {
      id: 'nao-dublador',
      icone: 'nao-dublador',
      rotulo: 'Não é dublador',
      descricao: 'Ator ligado por engano: as dublagens vão para uma pessoa do app com o mesmo nome',
    },
    {
      id: 'excluir',
      icone: 'excluir',
      rotulo: 'Excluir dublador',
      descricao: `Sai de ${detalhe(d)}; não dá para desfazer`,
      perigo: true,
    },
  ].filter(Boolean)
})
function escolher(acao) {
  const d = dubladorMenu.value
  if (acao === 'wiki') completarPelaWiki(d)
  else if (acao === 'descricao') gerarDescricao(d)
  else if (acao === 'sincronizar') sincronizarDublador(d)
  else if (acao === 'nao-dublador') marcarNaoDublador({ id: d.id, nome: nomeDe(d) }, d.obras)
  else if (acao === 'excluir') excluir(d)
}

/*
 * Admin: completar pela wiki sem sair da lista (mesma regra da ferramenta em lote do admin):
 * só aceita a página com o nome exato e só preenche campos vazios.
 */
const ROTULOS_CAMPOS = { foto: 'foto', biografia: 'biografia', nascimento: 'nascimento', localNascimento: 'local', situacao: 'situação', falecimento: 'falecimento' }
const completando = ref(null)
async function completarPelaWiki(d) {
  if (completando.value) return
  completando.value = d.id
  const nome = nomeDe(d)
  try {
    const r = await pessoas.completarPelaWiki(d.id, nome)
    if (r.status === 'completado') ui.avisar(`${nome}: ${r.campos.map((c) => ROTULOS_CAMPOS[c] || c).join(', ')} pela wiki ✓`)
    else if (r.status === 'nada-novo') ui.avisar(`${nome}: nada novo na wiki`)
    else ui.avisar(`Sem página "${nome}" na wiki. Para outra grafia, use Editar na página do dublador.`)
  } catch {
    ui.avisar('Não foi possível consultar a wiki agora')
  } finally {
    completando.value = null
  }
}

/*
 * Admin: gerar a biografia com os trabalhos cadastrados (mesmo texto do botão
 * "Gerar com os dados do app" da página). 1 leitura do índice do dublador, em cache.
 */
const gerandoDescricao = ref(null)
async function gerarDescricao(d) {
  if (gerandoDescricao.value) return
  const nome = nomeDe(d)
  if (pessoas.complementoDe(d.id)?.biografia && !(await ui.confirmar({
    grupo: 'Dublador',
    titulo: `Substituir a biografia de ${nome}?`,
    mensagem: 'A biografia atual será trocada por um texto gerado com os trabalhos cadastrados. Dá para editar depois na página do dublador.',
    confirmar: 'Substituir',
  }))) return
  gerandoDescricao.value = d.id
  try {
    const { obras } = await dublagens.carregarDadosDublador(d.id)
    const texto = descricaoDublador(nome, obras)
    if (!texto) {
      ui.avisar(`${nome}: sem trabalhos cadastrados para montar o texto`)
      return
    }
    ui.avisar(await pessoas.salvarBiografia(d.id, texto) ? `${nome}: descrição gerada ✓` : 'Não foi possível salvar agora')
  } catch {
    ui.avisar('Não foi possível gerar agora')
  } finally {
    gerandoDescricao.value = null
  }
}

/* Admin: sincronizar com o TMDB (mesmo da página da pessoa) */
const { sincronizando, sincronizar } = useSincronizarPessoa()
const { marcando, marcarNaoDublador } = useNaoDublador()
async function sincronizarDublador(d) {
  const resultado = await sincronizar(d.id)
  if (resultado?.pessoa) {
    dubladores.atualizar(d.id, { nome: resultado.pessoa.nome || d.nome, foto: resultado.pessoa.foto || d.foto })
  }
}

/* Admin: excluir das dublagens (dublador que não existe, criado por engano na importação) */
const excluindo = ref(null)
async function excluir(d) {
  if (excluindo.value) return
  const nome = nomeDe(d)
  if (!(await ui.confirmar({
    grupo: 'Dublador',
    titulo: `Excluir ${nome} das dublagens?`,
    mensagem: `Ele sai de ${detalhe(d)} e do índice de dubladores${ehIdLocal(d.id) ? ', e some da busca' : ''}. Os atores ficam sem esse dublador. Não dá para desfazer.`,
    confirmar: 'Excluir',
    perigo: true,
  }))) return
  excluindo.value = d.id
  try {
    const resultado = await dubladores.excluir(d.id)
    if (!resultado) {
      ui.avisar('Não foi possível excluir agora')
      return
    }
    const n = resultado.obras.length
    ui.avisar(`${nome} excluído de ${n} ${n === 1 ? 'dublagem' : 'dublagens'}`)
  } finally {
    excluindo.value = null
  }
}
</script>

<template>
  <CabecalhoTela titulo="Dubladores" subtitulo="vozes da dublagem brasileira" />

  <div class="dubladores">
    <div class="topo">
      <BuscaLista v-model="listaDubladores.busca.value" placeholder="Buscar dublador, título ou estúdio" rotulo="Buscar dubladores" />
      <div class="filtros">
        <template v-if="ehAdmin">
          <button
            v-for="f in FILTROS_ADMIN"
            :key="f.id"
            class="chip"
            :class="{ ativo: filtro === f.id }"
            type="button"
            @click="filtro = f.id"
          >
            {{ f.rotulo }}
          </button>
        </template>
        <BotaoAtualizar :carregando="carregando" @atualizar="carregar(true)" />
      </div>
    </div>

    <p class="contagem">
      {{ listaDubladores.filtrados.value.length }} {{ listaDubladores.filtrados.value.length === 1 ? 'dublador' : 'dubladores' }}
    </p>

    <!-- primeira carga: esqueleto no formato dos cartões -->
    <div v-if="carregando && !lista.length" class="grade" aria-busy="true">
      <div v-for="n in 12" :key="n" class="esqueleto cartao-esqueleto"></div>
    </div>

    <div v-else-if="listaDubladores.visiveis.value.length" class="grade">
      <div v-for="d in listaDubladores.visiveis.value" :key="d.id" class="item">
        <CartaoVoz
          :nome="nomeDe(d)"
          :foto="fotoDe(d)"
          :detalhe="detalhe(d)"
          :resumo="resumo(d)"
          :selo="ehAdmin && pessoas.estaDesativada(d.id) ? 'Desativado' : ''"
          :title="`Ver a página de ${nomeDe(d)}`"
          @click="abrir(d)"
        />
        <BotaoMaisAcoes
          v-if="ehAdmin"
          :ocupado="excluindo === d.id || sincronizando === d.id || marcando === d.id || completando === d.id"
          :rotulo="`Opções de ${nomeDe(d)}`"
          @click="dubladorMenu = d"
        />
      </div>
    </div>

    <p v-else class="vazio">
      {{ lista.length ? 'Nenhum dublador encontrado para essa busca.' : 'Nenhum dublador cadastrado ainda.' }}
    </p>

    <ModalAcoes
      :aberto="Boolean(dubladorMenu)"
      :titulo="dubladorMenu ? nomeDe(dubladorMenu) : ''"
      :subtitulo="dubladorMenu ? resumo(dubladorMenu) : ''"
      :opcoes="opcoesMenu"
      @escolher="escolher"
      @fechar="dubladorMenu = null"
    />

    <BotaoCarregarMais
      v-if="listaDubladores.restantes.value > 0"
      :restantes="listaDubladores.restantes.value"
      @carregar="listaDubladores.carregarMais()"
    />
  </div>
</template>

<style scoped>
.dubladores {
  width: min(1040px, calc(100% - 32px));
  margin: 0 auto 48px;
}
.topo {
  display: grid;
  gap: 10px;
}
.topo :deep(.busca-lista) {
  margin: 0;
}
.filtros {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.contagem {
  margin: 18px 2px 10px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
/* 2 por linha; 1 no celular */
.grade {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 640px) {
  .grade {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* cartão + menu de ações (admin) lado a lado */
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  animation: subir 0.25s ease both;
}
.item > :first-child {
  flex: 1;
}
.cartao-esqueleto {
  height: 70px;
  border-radius: 14px;
}
.vazio {
  color: var(--muted);
  text-align: center;
}
</style>
