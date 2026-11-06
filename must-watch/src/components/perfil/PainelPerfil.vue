<script setup>
/*
 * O Perfil (/ajustes sem ?aba), no padrão das telas: banner em cima (HeroPerfil.vue) e o conteúdo
 * organizado embaixo —
 *
 *   à esquerda: os números (NumerosPerfil.vue) e as faixas — Séries e Filmes (com a faixa colorida
 *               do status e a sua nota; "Ver tudo" abre Perfil → Séries / Filmes), Quero ver,
 *               suas listas e as vozes que você segue;
 *   à direita:  os atalhos (components/perfil/secoes.js → itensDoPerfil: vozes, retrospectiva,
 *               Configurações…) e "Sair da conta". No celular, vão para o fim.
 *
 * Tudo sai do que já está carregado em memória (histórico, listas e acompanhamento vêm do
 * localStorage na abertura): nenhuma leitura a mais no Firestore. Faixa vazia não aparece.
 */
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import HeroPerfil from '@/components/perfil/HeroPerfil.vue'
import NumerosPerfil from '@/components/perfil/NumerosPerfil.vue'
import FaixaPerfil from '@/components/perfil/FaixaPerfil.vue'
import LinhaPerfil from '@/components/perfil/LinhaPerfil.vue'
import IconeSecao from '@/components/perfil/IconeSecao.vue'
import CartaoMidia from '@/components/CartaoMidia.vue'
import CapaLista from '@/components/CapaLista.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import { itensDoPerfil } from '@/components/perfil/secoes'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useAvisosStore } from '@/stores/avisos'
import { useSairDaConta } from '@/composables/useSairDaConta'
import { usePlano } from '@/composables/usePlano'
import { nomeDoPlano } from '@/utils/planos'
import { midiaDeEntrada, plural } from '@/utils/midia'
import { posterDaCapa } from '@/utils/capaLista'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { assistidosRecentes, numerosDoPerfil } from '@/utils/numerosPerfil'
import { itensDaBiblioteca } from '@/utils/biblioteca'
import { ORDENS_BIBLIOTECA, ordenarItens } from '@/utils/ordenarLista'
import { useStatusDosTitulos } from '@/composables/useStatusDosTitulos'
import { useConfigStore } from '@/stores/config'
import { CATALOGO_GENEROS } from '@/utils/generos'
import { listasDoPerfil } from '@/utils/perfil'

const emit = defineEmits(['entrar', 'editar'])

const conta = useContaStore()
const historico = useHistoricoStore()
const listas = useListasStore()
const acompanhamento = useAcompanhamentoStore()
const avisos = useAvisosStore()
const sair = useSairDaConta()

const LIMITE = 20 // itens por faixa: o resto fica no "Ver tudo"
// celular: 2 por linha (FaixaPerfil)
const TAMANHO_CARTAO = '(max-width: 560px) 50vw, 152px'
const comCena = (e) => ({ ...midiaDeEntrada(e), fundo: e.fundo ?? null })

/* números e faixas */
const numeros = computed(() => numerosDoPerfil({ itens: historico.itens, episodios: historico.episodiosVistos }))
const recentes = computed(() => assistidosRecentes(historico.itens, LIMITE))
/* Séries e Filmes: o que você viu, está vendo, pausou ou quer ver, pela última atividade */
const fontes = computed(() => ({ historico: historico.itens, pausadas: acompanhamento.listaPausadas(), queroVer: listas.queroVer }))
const daBiblioteca = (tipo) => {
  const todos = itensDaBiblioteca(fontes.value, tipo)
  return { total: todos.length, itens: ordenarItens(todos, 'recentes', ORDENS_BIBLIOTECA).slice(0, LIMITE) }
}
const series = computed(() => daBiblioteca('serie'))
const filmes = computed(() => daBiblioteca('filme'))
const { statusDe } = useStatusDosTitulos(() => [...series.value.itens, ...filmes.value.itens])
const cartaoDe = (e) => ({ ...comCena(e), notaUsuario: e.notaUsuario ?? null })
const bibliotecas = computed(() => [
  { id: 'series', titulo: 'Séries', ...series.value },
  { id: 'filmes', titulo: 'Filmes', ...filmes.value },
].filter((b) => b.total))
const queroVer = computed(() => listas.queroVer.slice(0, LIMITE).map(comCena))
const minhasListas = computed(() => listas.listas.map((l) => ({ id: l.id, nome: l.nome, itens: l.itens, capa: posterDaCapa(l) })))
/* "Da sua vida": os gêneros favoritos e os filmes e séries da vida (Editar perfil; utils/perfil.js) */
const config = useConfigStore()
const daVida = computed(() => listasDoPerfil(config.perfil || {}))
const generosDaVida = computed(() => daVida.value.generos.map((id) => CATALOGO_GENEROS.find((g) => g.id === id)?.nome).filter(Boolean))
const titulosDaVida = computed(() => [...daVida.value.filmes, ...daVida.value.series])
const vozes = computed(() => [...acompanhamento.listaDubladoresSeguidos()].sort((a, b) => (b.em || 0) - (a.em || 0)))
const router = useRouter()
function abrirVoz(d) {
  const rota = rotaPessoa(d.id)
  if (rota) router.push(rota)
}
const vazio = computed(() => !series.value.total && !filmes.value.total && !listas.listas.length && !vozes.value.length)

/* os ajustes: as linhas de antes, com o selo à direita (avisos novos, quantas vozes, o plano) */
const { plano: meuPlano, versao: versaoDaMatriz } = usePlano()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const linhas = computed(() => itensDoPerfil(ehAdmin.value))
function seloDe(id) {
  const novos = avisos.naoVistos.length
  if (id === 'configuracoes' && novos) return `${novos} ${novos === 1 ? 'aviso' : 'avisos'}`
  if (id === 'vozes' && vozes.value.length) return String(vozes.value.length)
  if (id === 'plano') return (versaoDaMatriz.value, meuPlano.value ? nomeDoPlano(meuPlano.value) : '') // vazio enquanto a conta carrega
  return ''
}
</script>

<template>
  <HeroPerfil :recentes="recentes" @entrar="emit('entrar')" @editar="emit('editar')" />

  <div class="painel d-grid">
    <div class="principal d-grid gap-lgg">
      <NumerosPerfil :numeros="numeros" />

      <!-- da sua vida: os gêneros favoritos e os filmes e séries da vida (Editar perfil) -->
      <FaixaPerfil v-if="titulosDaVida.length" id="pf-da-vida" titulo="Da sua vida" :total="titulosDaVida.length">
        <template #acao><button type="button" class="cabecalho-secao-link" @click="emit('editar')">Editar</button></template>
        <template v-if="generosDaVida.length" #sub>
          <ul class="generos-vida d-flex flex-wrap gap-sx lista-limpa" aria-label="Gêneros favoritos">
            <li v-for="g in generosDaVida" :key="g" class="genero-vida radius-pilula">{{ g }}</li>
          </ul>
        </template>
        <CartaoMidia v-for="t in titulosDaVida" :key="t.chave" :midia="t" :status="statusDe(t)" formato="poster" :sizes="TAMANHO_CARTAO" so-poster sem-quero-ver />
      </FaixaPerfil>
      <!-- ainda sem: o convite (só os gêneros, sem títulos, também chama) -->
      <button v-else-if="conta.conectadoGoogle" type="button" class="convite-vida d-flex align-center gap-default p-default radius-default" @click="emit('editar')">
        <span class="d-grid gap-sx">
          <strong>Da sua vida</strong>
          <span class="txt-color-muted">{{ generosDaVida.length ? `Você curte ${generosDaVida.join(', ')}. Agora` : 'Escolha até 3 gêneros e' }} conte os filmes e as séries da sua vida — eles aparecem aqui.</span>
        </span>
        <span class="btn-secundario pequeno" aria-hidden="true">Escolher</span>
      </button>

      <FaixaPerfil
        v-for="b in bibliotecas"
        :id="`pf-${b.id}`"
        :key="b.id"
        :titulo="b.titulo"
        :total="b.total"
        :para="{ name: 'biblioteca', params: { tipo: b.id } }"
      >
        <CartaoMidia
          v-for="e in b.itens"
          :key="e.chave"
          :midia="cartaoDe(e)"
          :status="statusDe(e)"
          :minha-nota="Number(e.notaUsuario) || null"
          formato="poster"
          :sizes="TAMANHO_CARTAO"
          so-poster
          sem-quero-ver
        />
      </FaixaPerfil>

      <FaixaPerfil v-if="queroVer.length" id="pf-quero-ver" titulo="Quero ver" :total="listas.queroVer.length" para="/listas/quero-ver">
        <CartaoMidia v-for="m in queroVer" :key="m.chave" :midia="m" formato="poster" :sizes="TAMANHO_CARTAO" so-poster />
      </FaixaPerfil>

      <FaixaPerfil
        v-if="minhasListas.length"
        id="pf-listas"
        titulo="Suas listas"
        :total="minhasListas.length"
        :para="{ name: 'listas' }"
      >
        <RouterLink v-for="l in minhasListas" :key="l.id" :to="`/listas/${l.id}`" class="lista d-grid gap-sx">
          <CapaLista :itens="l.itens" :capa="l.capa" />
          <strong class="lista-nome">{{ l.nome }}</strong>
          <small class="lista-total">{{ plural(l.itens.length, 'título', 'títulos') }}</small>
        </RouterLink>
      </FaixaPerfil>

      <!-- o retrato em pé das páginas de pessoa (pessoa/RetratoVoz.vue), do tamanho dos pôsteres -->
      <FaixaPerfil
        v-if="vozes.length"
        id="pf-vozes"
        titulo="Vozes que você segue"
        :total="vozes.length"
        :para="{ name: 'vozes' }"
      >
        <RetratoVoz
          v-for="d in vozes"
          :key="d.id"
          :nome="d.nome"
          :foto="d.foto || ''"
          :title="`Ver a página de ${d.nome}`"
          @click="abrirVoz(d)"
        />
      </FaixaPerfil>

      <div v-if="vazio" class="vazio d-grid gap-default p-md radius-default">
        <strong class="titulo-secao">Seu perfil começa aqui</strong>
        <p class="m-0">
          Marque o que você já assistiu, salve o que quer ver e siga as vozes de que gosta: seus números,
          suas listas e suas vozes aparecem nesta tela.
        </p>
        <RouterLink to="/busca" class="btn-principal pequeno">Buscar títulos</RouterLink>
      </div>
    </div>

    <aside class="lateral d-grid gap-sx" aria-labelledby="pf-ajustes-titulo">
      <h2 id="pf-ajustes-titulo" class="section-kicker m-0">Atalhos</h2>
      <!-- a ordem é a de ORDEM_PERFIL (components/perfil/secoes.js); "Reportar um problema" mora em Configurações → Ajuda -->
      <LinhaPerfil
        v-for="item in linhas"
        :key="item.id"
        :titulo="item.titulo"
        :descricao="item.descricao"
        :para="item.para"
        :selo="seloDe(item.id)"
      >
        <template #icone><IconeSecao :nome="item.icone" /></template>
      </LinhaPerfil>

      <LinhaPerfil v-if="conta.conectadoGoogle" titulo="Sair da conta" descricao="Seus dados continuam salvos na conta" perigo @acionar="sair">
        <template #icone><IconeSecao nome="sair" /></template>
      </LinhaPerfil>
    </aside>
  </div>
</template>

<style scoped>
/* conteúdo à esquerda, ajustes à direita, na largura do conteúdo */
.painel {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto 48px;
  grid-template-columns: minmax(0, 1fr) 360px;
  align-items: start;
  gap: 48px;
}
.principal { min-width: 0; }
/* os ajustes acompanham a rolagem no PC (a coluna da esquerda é bem mais alta) */
.lateral { position: sticky; top: calc(var(--topo-pagina) + 16px); }

/* celular e tablet: uma coluna, os ajustes no fim */
@media (max-width: 1000px) {
  .painel { grid-template-columns: minmax(0, 1fr); gap: 40px; }
  .lateral { position: static; }
}

/* cartões de lista dentro das faixas */
.lista { color: var(--cream); text-decoration: none; }
.lista:hover :deep(.capa) { transform: translateY(-3px); }
.lista-nome {
  font-family: var(--display);
  font-size: 1rem;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.lista-total { color: var(--muted); font-size: 0.75rem; }

/* os gêneros favoritos, embaixo do título de "Da sua vida" */
.genero-vida {
  padding: 4px 16px;
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  color: var(--cream);
  font-size: 0.75rem;
  font-weight: 700;
}
.convite-vida {
  width: 100%;
  border: 1px dashed rgba(var(--cream-rgb), 0.16);
  background: rgba(var(--cream-rgb), 0.025);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
}
.convite-vida > .d-grid { flex: 1 1 auto; min-width: 0; }
.convite-vida:hover { border-color: rgba(var(--cream-rgb), 0.32); }
.vazio { border: 1px dashed rgba(var(--cream-rgb), 0.12); color: var(--muted); justify-items: start; }
.vazio .titulo-secao { color: var(--cream); }
</style>
