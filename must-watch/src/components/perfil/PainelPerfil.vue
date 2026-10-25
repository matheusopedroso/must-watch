<script setup>
/*
 * O Perfil (/ajustes sem ?aba), no padrão das telas: banner em cima (HeroPerfil.vue) e o conteúdo
 * organizado embaixo —
 *
 *   à esquerda: os números (NumerosPerfil.vue) e as faixas — Séries e Filmes (com a faixa colorida
 *               do status e a sua nota; "Ver tudo" abre Perfil → Séries / Filmes), Quero ver,
 *               suas listas e as vozes que você segue;
 *   à direita:  os Ajustes, as mesmas linhas de antes (components/perfil/secoes.js), mais
 *               "Reportar um problema" e "Sair da conta". No celular, vão para o fim.
 *
 * Tudo sai do que já está carregado em memória (histórico, listas e acompanhamento vêm do
 * localStorage na abertura): nenhuma leitura a mais no Firestore. Faixa vazia não aparece.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import HeroPerfil from '@/components/perfil/HeroPerfil.vue'
import NumerosPerfil from '@/components/perfil/NumerosPerfil.vue'
import FaixaPerfil from '@/components/perfil/FaixaPerfil.vue'
import LinhaPerfil from '@/components/perfil/LinhaPerfil.vue'
import IconeSecao from '@/components/perfil/IconeSecao.vue'
import CartaoMidia from '@/components/CartaoMidia.vue'
import CapaLista from '@/components/CapaLista.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { itensDoPerfil } from '@/components/perfil/secoes'
import { useContaStore } from '@/stores/conta'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useAvisosStore } from '@/stores/avisos'
import { useUiStore } from '@/stores/ui'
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

const emit = defineEmits(['entrar', 'editar'])

const conta = useContaStore()
const historico = useHistoricoStore()
const listas = useListasStore()
const acompanhamento = useAcompanhamentoStore()
const avisos = useAvisosStore()
const ui = useUiStore()
const sair = useSairDaConta()

const LIMITE = 20 // itens por faixa: o resto fica no "Ver tudo"
const TAMANHO_CARTAO = '(max-width: 560px) 112px, 152px'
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
const vozes = computed(() => [...acompanhamento.listaDubladoresSeguidos()].sort((a, b) => (b.em || 0) - (a.em || 0)))
const vazio = computed(() => !series.value.total && !filmes.value.total && !listas.listas.length && !vozes.value.length)

/* os ajustes: as linhas de antes, com o selo à direita (avisos novos, quantas vozes, o plano) */
const { plano: meuPlano, versao: versaoDaMatriz } = usePlano()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const linhas = computed(() => itensDoPerfil(ehAdmin.value))
function seloDe(id) {
  const novos = avisos.naoVistos.length
  if (id === 'avisos' && novos) return `${novos} ${novos === 1 ? 'novo' : 'novos'}`
  if (id === 'vozes' && vozes.value.length) return String(vozes.value.length)
  if (id === 'plano') return (versaoDaMatriz.value, nomeDoPlano(meuPlano.value))
  return ''
}
</script>

<template>
  <HeroPerfil :recentes="recentes" @entrar="emit('entrar')" @editar="emit('editar')" />

  <div class="painel d-grid">
    <div class="principal d-grid gap-lgg">
      <NumerosPerfil :numeros="numeros" />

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
        largura="200px"
        largura-movel="152px"
      >
        <RouterLink v-for="l in minhasListas" :key="l.id" :to="`/listas/${l.id}`" class="lista d-grid gap-sx">
          <CapaLista :itens="l.itens" :capa="l.capa" />
          <strong class="lista-nome">{{ l.nome }}</strong>
          <small class="lista-total">{{ plural(l.itens.length, 'título', 'títulos') }}</small>
        </RouterLink>
      </FaixaPerfil>

      <FaixaPerfil
        v-if="vozes.length"
        id="pf-vozes"
        titulo="Vozes que você segue"
        :total="vozes.length"
        :para="{ name: 'vozes' }"
        largura="120px"
        largura-movel="96px"
      >
        <component
          :is="rotaPessoa(d.id) ? RouterLink : 'span'"
          v-for="d in vozes"
          :key="d.id"
          :to="rotaPessoa(d.id) || undefined"
          class="voz d-grid gap-sx"
        >
          <FotoPessoa :foto="d.foto || ''" :alt="d.nome" />
          <span class="voz-nome">{{ d.nome }}</span>
        </component>
      </FaixaPerfil>

      <div v-if="vazio" class="vazio d-grid gap-default p-md radius-default">
        <strong class="titulo-secao">Seu perfil começa aqui</strong>
        <p class="m-0">
          Marque o que você já assistiu, salve o que quer ver e siga as vozes de que gosta: seus números,
          suas listas e suas vozes aparecem nesta tela.
        </p>
        <RouterLink to="/busca" class="btn primary radius-md smaller">Buscar títulos</RouterLink>
      </div>
    </div>

    <aside class="lateral d-grid gap-sx" aria-labelledby="pf-ajustes-titulo">
      <h2 id="pf-ajustes-titulo" class="section-kicker m-0">Ajustes</h2>
      <!-- a ordem é a de ORDEM_PERFIL (components/perfil/secoes.js), a mesma do menu do topo no PC -->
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

      <LinhaPerfil titulo="Reportar um problema" descricao="Algo estranho, dublagem errada ou uma ideia" @acionar="ui.abrirRelato()">
        <template #icone><IconeSecao nome="relatar" /></template>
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

/* cartões de lista e de voz dentro das faixas */
.lista,
.voz { color: var(--cream); text-decoration: none; }
.lista:hover :deep(.capa) { transform: translateY(-3px); }
.lista-nome {
  font-family: var(--display);
  font-size: 16px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.lista-total { color: var(--muted); font-size: 12px; }
.voz { justify-items: center; text-align: center; }
.voz .foto-pessoa { width: 100%; height: auto; aspect-ratio: 1; }
.voz:hover .voz-nome { color: var(--gold); }
.voz-nome { font-size: 12px; font-weight: 700; line-height: 1.3; }

.vazio { border: 1px dashed rgba(244, 237, 224, 0.12); color: var(--muted); justify-items: start; }
.vazio .titulo-secao { color: var(--cream); }
</style>
