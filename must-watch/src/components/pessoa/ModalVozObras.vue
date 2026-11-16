<script setup>
/*
 * Modal com as obras de um grupo de voz (dublador desta pessoa, ou ator que ela dublou). Também
 * nas páginas especiais (especial/SecaoEspecial.vue): os personagens de um dublador naquela página,
 * com `subtitulo` no lugar do "Voz de…".
 */
import '@/assets/components/_voz-modal.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import IconeApp from '@/components/IconeApp.vue'
import { RouterLink } from 'vue-router'
import { rotaPersonagem } from '@/utils/personagensDaObra'
import { imagem } from '@/services/tmdb/imagens'
import { rotuloTemporadas } from '@/utils/temporadas'
import { nomesDosEstudios } from '@/utils/estudiosDublagem'
import ModalBase from '@/components/ModalBase.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'

defineProps({
  voz: { type: Object, default: null },      // { id, nome, foto, legenda, obras }
  nomePessoa: { type: String, default: '' },
  subtitulo: { type: String, default: '' }, // no lugar do "Voz de <pessoa> em N títulos"
})
const emit = defineEmits(['fechar', 'abrir-obra', 'abrir-pessoa'])
</script>

<template>
  <ModalBase :aberto="Boolean(voz)" :camada="250" rotulo="Dublagens" @fechar="emit('fechar')">
    <template v-if="voz">
      <div class="voz-modal-topo">
        <FotoPessoa :foto="voz.foto" :alt="voz.nome" :pessoa-id="voz.id" :tamanho="64" />
        <div>
          <h2 class="voz-modal-nome">{{ voz.nome }}</h2>
          <p v-if="subtitulo" class="voz-modal-sub">{{ subtitulo }}</p>
          <p v-else class="voz-modal-sub">
            {{ voz.legenda === 'Voz de' ? `Voz de ${nomePessoa}` : `Dublado por ${nomePessoa}` }} em
            {{ voz.obras.length }} {{ voz.obras.length === 1 ? 'título' : 'títulos' }}
          </p>
        </div>
      </div>

      <div class="voz-modal-lista">
        <button v-for="o in voz.obras" :key="o.chave" class="voz-modal-item" type="button" @click="emit('abrir-obra', o)">
          <img v-if="o.poster" :src="imagem(o.poster, 'm')" :alt="`Pôster de ${o.titulo}`" loading="lazy" />
          <div v-else class="voz-modal-sem-poster" aria-hidden="true"></div>
          <div class="voz-modal-info">
            <strong>{{ o.titulo }}</strong>
            <span>{{ [o.ano, o.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</span>
            <span v-if="o.personagem">como <RouterLink v-if="rotaPersonagem(o, o.personagem)" class="voz-modal-personagem-link" :to="rotaPersonagem(o, o.personagem)" @click.stop="emit('fechar')">{{ o.personagem }}</RouterLink><template v-else>{{ o.personagem }}</template></span>
            <!-- todos os estúdios: por temporada ou um por dublagem (Double Sound · Delart) -->
            <span v-if="nomesDosEstudios(o).length || o.temporadas?.length" class="voz-modal-extra">
              {{ [rotuloTemporadas(o.temporadas), ...nomesDosEstudios(o)].filter(Boolean).join(' · ') }}
            </span>
            <span v-if="o.observacao" class="voz-modal-obs">{{ o.observacao }}</span>
          </div>
          <span class="d-flex align-center gap-sx">
            <FotoPessoa v-if="o.personagemImagem" class="voz-modal-personagem" sem-cadastro :foto="o.personagemImagem" :alt="o.personagem || ''" :title="o.personagem || null" :tamanho="40" />
            <IconeApp nome="seta-direita" class="voz-modal-seta" />
          </span>
        </button>
      </div>

      <button
        v-if="voz.id"
        class="btn-principal voz-modal-perfil w-full"
        type="button"
        @click="emit('abrir-pessoa', voz.id)"
      >Ver página de {{ voz.nome }}</button>
    </template>
  </ModalBase>
</template>
