<script setup>
/*
 * A faixa "Coleções" da Início: as franquias e coleções temáticas do Must Watch (utils/colecoes.js)
 * que o admin marcou para a Início, na ordem dele. Cada cartão leva à página da coleção (ou à
 * franquia automática do TMDB) e mostra o seu progresso nela, se você já viu algum título.
 * 1 leitura (colecoes/catalogo), guardada no aparelho por 6 horas. Some sem nenhuma coleção.
 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import FaixaTitulos from '@/components/FaixaTitulos.vue'
import { carregarCatalogoColecoes } from '@/repositorios/colecoes'
import { useHistoricoStore } from '@/stores/historico'
import { colecoesDaInicio, infoDaColecao, rotaDaColecao } from '@/utils/colecoes'

const router = useRouter()
const historico = useHistoricoStore()
const catalogo = shallowRef({})
const carregando = ref(true)

onMounted(async () => {
  try {
    catalogo.value = await carregarCatalogoColecoes()
  } catch {
    catalogo.value = {}
  } finally {
    carregando.value = false
  }
})

// sem tipo/id: a faixa não trata como título (sem moldura de status nem Quero ver)
const itens = computed(() => colecoesDaInicio(catalogo.value).map((e) => ({
  chave: `colecao:${e.slug}`,
  titulo: e.nome,
  imagem: e.fundo,
  info: infoDaColecao(e, historico.jaAssistiu),
  entrada: e,
})))
const abrir = (item) => router.push(rotaDaColecao(item.entrada))
</script>

<template>
  <FaixaTitulos
    id="colecoes"
    secao-inicio="colecoes"
    titulo="Coleções"
    icone="▦"
    :itens="itens"
    formato="cena"
    :carregando="carregando"
    :minimo="1"
    sem-acoes
    rotulo="Franquias e coleções do Must Watch"
    @abrir="abrir"
  />
</template>
