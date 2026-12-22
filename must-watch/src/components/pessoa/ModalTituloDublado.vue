<script setup>
/* Modal com os atores que esta pessoa dublou numa obra (e se fez "outras vozes" nela: titulo.vozesAdicionais). */
import '@/assets/components/_voz-modal.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import IconeApp from '@/components/IconeApp.vue'
import { RouterLink } from 'vue-router'
import { rotaPersonagem } from '@/utils/personagensDaObra'
import { imagem } from '@/services/tmdb/imagens'
import { rotuloTemporadas } from '@/utils/temporadas'
import { nomesDosEstudios } from '@/utils/estudiosDublagem'
import { usePessoasStore } from '@/stores/pessoas'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { computed, watch } from 'vue'

const props = defineProps({
  titulo: { type: Object, default: null },   // { chave, titulo, tipo, ano, poster, atores }
  nomePessoa: { type: String, default: '' },
})
const emit = defineEmits(['fechar', 'abrir-obra', 'abrir-pessoa'])

const pessoas = usePessoasStore()
// "2 atores", "3 personagens" (só o personagem, sem ator: utils/pessoaLocal.js) ou os dois
const contagemDosPapeis = computed(() => {
  const atores = (props.titulo?.atores || []).filter((a) => !a.soPersonagem).length
  const personagens = (props.titulo?.atores || []).length - atores
  return [atores && `${atores} ${atores === 1 ? 'ator' : 'atores'}`, personagens && `${personagens} ${personagens === 1 ? 'personagem' : 'personagens'}`].filter(Boolean).join(' e ')
})
const fotoAtor = (a) => pessoas.fotoFinal(a.id, a.foto)
watch(() => props.titulo, (t) => {
  const ids = (t?.atores || []).map((a) => a.id).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
})
</script>

<template>
  <ModalBase :aberto="Boolean(titulo)" :camada="250" rotulo="Atores dublados" @fechar="emit('fechar')">
    <template v-if="titulo">
      <div class="voz-modal-topo">
        <img loading="lazy" v-if="titulo.poster" class="titulo-modal-poster" :src="imagem(titulo.poster, 'm')" :alt="`Pôster de ${titulo.titulo}`" />
        <div v-else class="titulo-modal-poster card-titulo-sem-poster" aria-hidden="true"></div>
        <div>
          <h2 class="voz-modal-nome">{{ titulo.titulo }}</h2>
          <p class="voz-modal-sub">
            {{ [titulo.ano, titulo.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }} ·
            <template v-if="titulo.atores.length">{{ nomePessoa }} dublou {{ contagemDosPapeis }}</template>
            <template v-else>{{ nomePessoa }} fez vozes adicionais</template>
          </p>
          <p v-if="titulo.vozesAdicionais && titulo.atores.length" class="voz-modal-sub m-0">Também fez vozes adicionais{{ titulo.estudioVozes ? ` (${titulo.estudioVozes})` : '' }}.</p>
          <p v-else-if="titulo.estudioVozes && !titulo.atores.length" class="voz-modal-sub m-0">{{ titulo.estudioVozes }}</p>
        </div>
      </div>

      <div v-if="titulo.atores.length" class="voz-modal-lista">
        <button
          v-for="a in titulo.atores"
          :key="`${a.id}-${a.personagem}`"
          class="voz-modal-item"
          type="button"
          :disabled="!a.id"
          @click="emit('abrir-pessoa', a.id)"
        >
          <FotoPessoa :foto="fotoAtor(a)" :pessoa-id="a.id" :alt="a.nome || a.personagem" :tamanho="46" />
          <div class="voz-modal-info">
            <strong>{{ a.soPersonagem ? a.personagem : a.nome }}</strong>
            <!-- o personagem leva à página dele (o clique não abre o ator da linha) -->
            <span v-if="a.soPersonagem" class="voz-modal-extra">Personagem, sem ator</span>
            <span v-else-if="a.personagem">como <RouterLink v-if="rotaPersonagem(titulo, a.personagem)" class="voz-modal-personagem-link" :to="rotaPersonagem(titulo, a.personagem)" @click.stop="emit('fechar')">{{ a.personagem }}</RouterLink><template v-else>{{ a.personagem }}</template></span>
            <!-- todos os estúdios: por temporada ou um por dublagem (Double Sound · Delart) -->
            <span v-if="nomesDosEstudios(a).length || a.temporadas?.length" class="voz-modal-extra">
              {{ [rotuloTemporadas(a.temporadas), ...nomesDosEstudios(a)].filter(Boolean).join(' · ') }}
            </span>
            <span v-if="a.observacao" class="voz-modal-obs">{{ a.observacao }}</span>
          </div>
          <!-- o rosto do personagem ao lado do papel (quando a ficha da wiki tem a imagem) -->
          <span class="d-flex align-center gap-sx">
            <FotoPessoa v-if="a.personagemImagem" class="voz-modal-personagem" sem-cadastro :foto="a.personagemImagem" :alt="a.personagem || ''" :title="a.personagem || null" :tamanho="40" />
            <IconeApp nome="seta-direita" v-if="a.id" class="voz-modal-seta" />
          </span>
        </button>
      </div>

      <button class="btn-principal voz-modal-perfil w-full" type="button" @click="emit('abrir-obra', titulo)">
        Ver {{ titulo.tipo === 'serie' ? 'a série' : 'o filme' }}
      </button>
    </template>
  </ModalBase>
</template>
