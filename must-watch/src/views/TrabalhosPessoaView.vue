<script setup>
/*
 * "Ver tudo" dos trabalhos de uma pessoa (/ator/:id/trabalhos/:categoria, e /diretor/…): a lista
 * completa de uma categoria — Atuação, Títulos dublados, Atores dublados, Dubladores, Direção de
 * dublagem, Tradução… — com busca e ROLAGEM INFINITA (BotaoCarregarMais automático). A página da
 * pessoa mostra só as faixas, com um limite, e o "Ver tudo" de cada uma traz para cá.
 *
 * No topo, "‹ <nome>", a categoria e as categorias que a pessoa tem, para trocar sem voltar.
 * Os dados são os mesmos da página da pessoa (usePessoa, já em cache se você veio de lá); as
 * listas são os componentes das antigas abas (components/pessoa/Aba*.vue).
 */
import '@/assets/paginas/pessoaPagina.scss' // o CSS das páginas de pessoa (fora do CSS da primeira abertura)
import { computed, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { usePessoa } from '@/composables/usePessoa'
import { useDublagemDaPessoa } from '@/composables/useDublagemDaPessoa'
import { useCreditosFicha } from '@/composables/useCreditosFicha'
import { abasDaPessoa, rotulosDeCreditos } from '@/utils/pessoa'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { plural } from '@/utils/midia'
import Abas from '@/components/Abas.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import AbaVozes from '@/components/pessoa/AbaVozes.vue'
import AbaTitulosDublados from '@/components/pessoa/AbaTitulosDublados.vue'
import AbaCreditos from '@/components/pessoa/AbaCreditos.vue'
import ModaisTrabalhos from '@/components/pessoa/ModaisTrabalhos.vue'

const props = defineProps({
  papel: { type: String, default: 'ator' }, // ator | diretor
  categoria: { type: String, default: '' },
})
const ehDiretor = props.papel === 'diretor'
const router = useRouter()

const modais = ref(null)
const { id, pessoa, erro, tentarDeNovo, dublagens, dubladoresDoAtor, vozesAdicionais } = usePessoa(props.papel, { aoTrocar: () => modais.value?.fechar() })
const { vozes, atoresDublados, titulos } = useDublagemDaPessoa(dubladoresDoAtor, dublagens, vozesAdicionais)
const creditosFicha = useCreditosFicha(() => pessoa.value?.nome)
const rotulosCreditos = rotulosDeCreditos(ehDiretor)
const ROTULO_FICHA = { dirDublagem: 'Direção de dublagem', traducao: 'Tradução' }
const creditos = computed(() => pessoa.value?.creditos || {})

/* as categorias que esta pessoa tem (as mesmas das antigas abas, com o total) */
const categorias = computed(() => abasDaPessoa({
  rotulos: rotulosCreditos,
  creditos: creditos.value,
  dublados: atoresDublados.value.length,
  titulos: titulos.value.length,
  vozes: vozes.value.length,
  dirDublagem: creditosFicha.direcao.value.length,
  traducao: creditosFicha.traducao.value.length,
}))
// a da URL; desconhecida (ou que a pessoa não tem), a primeira que ela tem
const atual = computed(() => {
  const ids = categorias.value.map((c) => c.id)
  return ids.includes(props.categoria) ? props.categoria : ids[0] || props.categoria
})
const nomeDaRota = ehDiretor ? 'trabalhos-diretor' : 'trabalhos-ator'
const aba = computed({
  get: () => atual.value,
  set: (categoria) => { if (categoria !== atual.value) router.replace({ name: nomeDaRota, params: { id: id.value, categoria } }) },
})
const info = computed(() => categorias.value.find((c) => c.id === atual.value) || null)
const rotulo = computed(() => info.value?.rotulo || rotulosCreditos[atual.value] || ROTULO_FICHA[atual.value] || 'Trabalhos')
const voltarPara = computed(() => rotaPessoa(id.value, null, props.papel))

watchEffect(() => {
  if (pessoa.value?.nome) document.title = `${rotulo.value} de ${pessoa.value.nome} — Must Watch`
})
</script>

<template>
  <!-- .ator-page: o visual das listas é o da página da pessoa (paginas/_pessoa.scss) -->
  <div class="trabalhos-pessoa ator-page">
    <ErroCarregar v-if="erro" :tipo="erro" o-que="os trabalhos" :reserva="voltarPara" @tentar="tentarDeNovo" />

    <template v-else>
      <header class="topo d-grid gap-default">
        <div class="d-grid gap-sx">
          <BotaoVoltar :para="voltarPara" :rotulo="pessoa?.nome || 'Voltar'" />
          <h1 class="titulo m-0">{{ rotulo }}</h1>
          <p v-if="info" class="resumo m-0">{{ pessoa?.nome }} · {{ plural(info.total, 'item', 'itens') }}</p>
        </div>
        <Abas v-if="categorias.length > 1" v-model="aba" :abas="categorias" rotulo="Categorias de trabalho" esquerda />
      </header>

      <div v-if="pessoa" class="conteudo">
        <AbaVozes
          v-if="atual === 'dubladores'"
          :key="`vozes-${id}`"
          :grupos="vozes"
          rotulo="Dubladores"
          singular="dublador"
          plural="dubladores"
          placeholder="Buscar por dublador, título ou personagem"
          vazio="Nenhum dublador encontrado para essa busca."
          infinita
          @abrir="modais?.abrirVoz($event)"
        />
        <AbaVozes
          v-else-if="atual === 'dublados'"
          :key="`dublados-${id}`"
          :grupos="atoresDublados"
          rotulo="Atores dublados"
          singular="ator"
          plural="atores"
          placeholder="Buscar por ator, título ou personagem"
          vazio="Nenhum ator encontrado para essa busca."
          infinita
          @abrir="modais?.abrirVoz($event)"
        />
        <AbaTitulosDublados
          v-else-if="atual === 'titulos'"
          :key="`titulos-${id}`"
          :titulos="titulos"
          :nome-pessoa="pessoa?.nome || ''"
          infinita
          @abrir="modais?.abrirTitulo($event)"
        />
        <AbaCreditos
          v-else-if="rotulosCreditos[atual]"
          :key="`creditos-${id}-${atual}`"
          :aba="atual"
          :rotulo="rotulo"
          :obras="creditos[atual] || []"
          :tem-adulto-oculto="Boolean(pessoa.obras?.some((obra) => obra.adulto))"
          infinita
          @episodios="modais?.abrirEpisodios($event)"
        />
        <!-- direção e tradução das dublagens: o mesmo cartão de crédito, com "Delart · 2011" -->
        <AbaCreditos
          v-else-if="ROTULO_FICHA[atual]"
          :key="`ficha-${id}-${atual}`"
          :aba="atual"
          :rotulo="rotulo"
          :obras="atual === 'dirDublagem' ? creditosFicha.direcao.value : creditosFicha.traducao.value"
          infinita
        />

        <CreditoDublagem v-if="['dubladores', 'dublados', 'titulos'].includes(atual)" />
      </div>

      <div v-else class="conteudo d-grid gap-sx" aria-busy="true">
        <div v-for="n in 6" :key="n" class="esqueleto linha-esq" />
      </div>
    </template>

    <ModaisTrabalhos ref="modais" :pessoa="pessoa" />
  </div>
</template>

<style scoped>
.trabalhos-pessoa { padding-bottom: 48px; }
/* na largura da Início, como a Biblioteca e as Listas (dobrado: vence o .ator-page .conteudo) */
.trabalhos-pessoa .topo,
.trabalhos-pessoa .conteudo {
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
}
.topo { padding: 24px 0; }
.titulo { font-family: var(--display); font-size: clamp(2rem, 5vw, 3.5rem); font-weight: 600; line-height: 1.05; }
.resumo { color: var(--muted); font-size: 0.75rem; letter-spacing: 0.14em; text-transform: uppercase; }
.linha-esq { height: 72px; border-radius: var(--raio); }
</style>
