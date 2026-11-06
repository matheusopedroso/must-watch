<script setup>
/*
 * Perfil → Conta → "Seu perfil": o resumo do que a pessoa preencheu e o botão que abre o
 * ModalEditarPerfil. O filme e a série da vida aparecem com pôster e levam à página do
 * título — é o que justifica guardar o título escolhido em vez de texto solto.
 *
 * Nada aqui consulta nada: tudo já veio no documento de configurações da abertura.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { imagem } from '@/services/tmdb/imagens'
import { CAMPOS_DO_PERFIL, idadeEm, listasDoPerfil, preenchidos } from '@/utils/perfil'
import { usePlano } from '@/composables/usePlano'
import { nomeDoPlano } from '@/utils/planos'

const emit = defineEmits(['editar'])
const config = useConfigStore()
const plano = usePlano()

const perfil = computed(() => config.perfil || {})
const quantos = computed(() => preenchidos(perfil.value))
const idade = computed(() => idadeEm(perfil.value.nascimento))
// as listas do perfil (gêneros, filmes e séries da vida; o formato antigo vira lista de um)
const listas = computed(() => listasDoPerfil(perfil.value))
const generos = computed(() => listas.value.generos.map((id) => CATALOGO_GENEROS.find((g) => g.id === id)?.nome).filter(Boolean))
const genero = computed(() => (generos.value.length > 1 ? `${generos.value.slice(0, -1).join(', ')} e ${generos.value.at(-1)}` : generos.value[0] || ''))

const favoritos = computed(() => [
  ...listas.value.filmes.map((item) => ({ chave: item.chave, rotulo: 'Filme da vida', item })),
  ...listas.value.series.map((item) => ({ chave: item.chave, rotulo: 'Série da vida', item })),
])

const paraTitulo = (item) => ({ name: 'detalhes', params: { tipo: item.tipo, id: item.id } })
</script>

<template>
  <CartaoAjuste
    titulo="Seu perfil"
    :selo="quantos ? `${quantos} de ${CAMPOS_DO_PERFIL.length}` : 'Em branco'"
    :ligado="quantos > 0"
    descricao="Nome, foto, data de nascimento, gêneros favoritos e os filmes e séries da sua vida."
  >
    <template #icone>
      <IconeApp nome="perfil" />
    </template>
    <template #acao>
      <button type="button" class="btn-secundario pequeno" @click="emit('editar')">Editar</button>
    </template>

    <ul class="resumo d-flex flex-wrap gap-sx lista-limpa">
      <li v-if="idade !== null" class="marca radius-pilula p-bl-sx p-i-default">{{ idade }} anos</li>
      <li v-if="genero" class="marca radius-pilula p-bl-sx p-i-default">Curte {{ genero }}</li>
      <li v-if="plano.plano.value" class="marca radius-pilula p-bl-sx p-i-default">Plano {{ nomeDoPlano(plano.plano.value) }}</li>
    </ul>

    <ul v-if="favoritos.length" class="favoritos d-grid gap-sx m-t-sx lista-limpa">
      <li v-for="f in favoritos" :key="f.chave">
        <RouterLink class="favorito d-flex align-center gap-default p-sx radius-sx" :to="paraTitulo(f.item)">
          <img v-if="f.item.poster" class="capa radius-sx" :src="imagem(f.item.poster, 'm')" alt="" loading="lazy" />
          <span v-else class="capa capa-vazia radius-sx" aria-hidden="true" />
          <span class="dados">
            <small>{{ f.rotulo }}</small>
            <strong>{{ f.item.titulo }}<span v-if="f.item.ano"> ({{ f.item.ano }})</span></strong>
          </span>
        </RouterLink>
      </li>
    </ul>
  </CartaoAjuste>
</template>

<style scoped>
.marca {
  border: 1px solid rgba(var(--gold-rgb), 0.4);
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
  font-size: 0.75rem;
  font-weight: 700;
}
.favorito {
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.025);
  color: inherit;
  text-decoration: none;
}
.favorito:hover { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.07); }
.capa { width: 36px; height: 54px; object-fit: cover; flex: 0 0 auto; }
.capa-vazia { background: var(--ink-3); }
.dados { display: grid; gap: 4px; min-width: 0; }
.dados small { color: var(--muted); font-size: 0.75rem; letter-spacing: 0.06em; text-transform: uppercase; }
.dados strong { font-size: 0.875rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
