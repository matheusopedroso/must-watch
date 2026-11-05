<script setup>
/*
 * "Nas coleções do Must Watch": as coleções montadas pelo admin em que este título está
 * (utils/colecoes.js). A franquia do TMDB já tem a seção dela (ColecaoTitulo.vue).
 * Só lê o catálogo quando a seção chega perto da tela (1 leitura guardada no aparelho por 6 horas,
 * a mesma da faixa da Início). Sem nenhuma coleção, não aparece.
 */
import { computed, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { useIntersectionObserver } from '@vueuse/core'
import { carregarCatalogoColecoes } from '@/repositorios/colecoes'
import { imagem } from '@/services/tmdb/imagens'
import { useHistoricoStore } from '@/stores/historico'
import { colecoesDoTitulo, infoDaColecao, rotaDaColecao } from '@/utils/colecoes'

const props = defineProps({ chave: { type: String, required: true } })

const historico = useHistoricoStore()
const sentinela = ref(null)
const catalogo = shallowRef(null)
const { stop } = useIntersectionObserver(sentinela, async ([e]) => {
  if (!e?.isIntersecting || catalogo.value) return
  stop()
  try {
    catalogo.value = await carregarCatalogoColecoes()
  } catch {
    catalogo.value = {}
  }
}, { rootMargin: '400px 0px' })

const colecoes = computed(() => (catalogo.value ? colecoesDoTitulo(catalogo.value, props.chave) : []))
</script>

<template>
  <div ref="sentinela">
    <section v-if="colecoes.length" class="secao-separada" aria-labelledby="colecoes-do-titulo">
      <h2 id="colecoes-do-titulo" class="titulo-secao m-0">Nas coleções do Must Watch</h2>
      <ul class="colecoes d-grid gap-sx lista-limpa m-t-default">
        <li v-for="c in colecoes" :key="c.slug">
          <RouterLink class="colecao d-flex align-center gap-default p-sx radius-default" :to="rotaDaColecao(c)">
            <img v-if="c.fundo" class="cena radius-sx" :src="imagem(c.fundo, 'c')" alt="" loading="lazy" />
            <span class="d-grid">
              <strong>{{ c.nome }}</strong>
              <small>{{ infoDaColecao(c, historico.jaAssistiu) }}</small>
            </span>
          </RouterLink>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.colecoes { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
.colecao {
  border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03);
  color: var(--cream); text-decoration: none; transition: border-color 0.15s;
}
.colecao:hover, .colecao:focus-visible { border-color: rgba(var(--gold-rgb), 0.5); outline: none; }
.cena { width: 96px; aspect-ratio: 16 / 9; flex: 0 0 auto; object-fit: cover; }
.colecao span { min-width: 0; gap: 4px; }
.colecao strong { overflow: hidden; font-family: var(--ui); font-size: 0.875rem; text-overflow: ellipsis; white-space: nowrap; }
.colecao small { color: var(--muted); font-size: 0.75rem; }
</style>
