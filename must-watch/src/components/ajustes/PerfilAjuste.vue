<script setup>
/*
 * Perfil → Conta → "Seu perfil": o resumo do que a pessoa preencheu e o botão que abre o
 * ModalEditarPerfil. O filme e a série da vida aparecem com pôster e levam à página do
 * título — é o que justifica guardar o título escolhido em vez de texto solto.
 *
 * Nada aqui consulta nada: tudo já veio no documento de configurações da abertura.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import CartaoAjuste from '@/components/CartaoAjuste.vue'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { imagem } from '@/services/tmdb'
import { CAMPOS_DO_PERFIL, idadeEm, preenchidos } from '@/utils/perfil'
import { usePlano } from '@/composables/usePlano'
import { nomeDoPlano } from '@/utils/planos'

const emit = defineEmits(['editar'])
const config = useConfigStore()
const plano = usePlano()

const perfil = computed(() => config.perfil || {})
const quantos = computed(() => preenchidos(perfil.value))
const idade = computed(() => idadeEm(perfil.value.nascimento))
const genero = computed(() => CATALOGO_GENEROS.find((g) => g.id === perfil.value.generoFavorito)?.nome || '')

const favoritos = computed(() => [
  { chave: 'filme', rotulo: 'Filme da vida', item: perfil.value.filmeDaVida },
  { chave: 'serie', rotulo: 'Série da vida', item: perfil.value.serieDaVida },
].filter((f) => f.item))

const paraTitulo = (item) => ({ name: 'detalhes', params: { tipo: item.tipo, id: item.id } })
</script>

<template>
  <CartaoAjuste
    titulo="Seu perfil"
    :selo="quantos ? `${quantos} de ${CAMPOS_DO_PERFIL.length}` : 'Em branco'"
    :ligado="quantos > 0"
    descricao="Nome, foto, data de nascimento, gênero favorito e os títulos da sua vida."
  >
    <template #icone>
      <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
    </template>
    <template #acao>
      <button type="button" class="btn contorno smaller" @click="emit('editar')">Editar</button>
    </template>

    <ul class="resumo d-flex flex-wrap gap-sx">
      <li v-if="idade !== null" class="marca radius-pilula p-bl-sx p-i-default">{{ idade }} anos</li>
      <li v-if="genero" class="marca radius-pilula p-bl-sx p-i-default">Curte {{ genero }}</li>
      <li class="marca radius-pilula p-bl-sx p-i-default">Plano {{ nomeDoPlano(plano.plano.value) }}</li>
    </ul>

    <ul v-if="favoritos.length" class="favoritos d-grid gap-sx m-t-sx">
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
.resumo,
.favoritos { list-style: none; margin: 0; padding: 0; }
.marca {
  border: 1px solid rgba(var(--gold-rgb), 0.4);
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
  font-size: 12px;
  font-weight: 700;
}
.favorito {
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.025);
  color: inherit;
  text-decoration: none;
}
.favorito:hover { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.07); }
.capa { width: 36px; height: 54px; object-fit: cover; flex: 0 0 auto; }
.capa-vazia { background: var(--ink-3); }
.dados { display: grid; gap: 4px; min-width: 0; }
.dados small { color: var(--muted); font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; }
.dados strong { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
