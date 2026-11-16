<script setup>
import IconeApp from '@/components/IconeApp.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import { computed, watchEffect } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { usePessoasStore } from '@/stores/pessoas'
import { aoFalharFoto, fotoOk } from '@/utils/fotosQuebradas'
import { ehIdLocal } from '@/utils/pessoaLocal'

// Foto redonda de pessoa; sem foto (ou com o link quebrado), as iniciais na cor da pessoa
// (AvatarVoz.vue, pelo `alt`, que é o nome) — sem nome, a silhueta.
// Tamanho: prop `tamanho` (px) ou a variável --foto-tamanho num elemento acima
// (útil para mudar no celular via @media). Padrão: 40px.
//
// `pessoa-id`: a foto local (o complemento: a enviada pelo admin ou copiada da wiki) entra sem a tela
// precisar pedir — quem não tem foto, ou é pessoa só do app (id "mw-…"), tem o complemento lido no
// lote do momento (stores/pessoas.js → pedirComplemento). Pessoa do TMDB com foto não gera leitura.
//
// REGRA (tests/fotos-de-pessoa.test.mjs barra quem esquecer): toda foto de pessoa passa `pessoa-id`.
// Sem ele, a foto do cadastro (a de quem não tem no TMDB) nunca aparece e a tela mostra só as
// iniciais. A imagem que NÃO é de um cadastro de pessoa (o rosto de um personagem, um espaço vazio)
// declara isso com `sem-cadastro`.
const props = defineProps({
  foto: { type: String, default: '' }, // caminho do TMDB ou link completo
  alt: { type: String, default: '' },
  tamanho: { type: Number, default: null },
  pessoaId: { type: [String, Number], default: null },
  semCadastro: { type: Boolean, default: false }, // só declara (a regra acima): não é foto de pessoa
})
const pessoas = usePessoasStore()
const temId = computed(() => props.pessoaId !== null && props.pessoaId !== '')
watchEffect(() => {
  if (temId.value && (!props.foto || ehIdLocal(String(props.pessoaId)))) pessoas.pedirComplemento(props.pessoaId)
})
// a foto a mostrar: com o id, a regra do app (local "Meu" > TMDB > local: utils/fotoPessoa.js)
const fotoVista = computed(() => (temId.value ? pessoas.fotoFinal(props.pessoaId, props.foto) : props.foto))
const estilo = computed(() => (props.tamanho ? { '--foto-tamanho': `${props.tamanho}px` } : undefined))
</script>

<template>
  <img referrerpolicy="no-referrer" v-surgir v-if="fotoOk(fotoVista)" class="foto-pessoa radius-full" :style="estilo" :src="imagem(fotoVista, 'm')" :alt="alt" loading="lazy" @error="aoFalharFoto($event, fotoVista)" />
  <!-- sem foto: as iniciais na cor da pessoa (AvatarVoz.vue); sem nome, a silhueta -->
  <span v-else class="foto-pessoa vazia flex-center radius-full" :style="estilo" aria-hidden="true">
    <AvatarVoz v-if="alt" :nome="alt" redondo />
    <IconeApp v-else nome="pessoa" />
  </span>
</template>

<style scoped>
.foto-pessoa {
  flex: 0 0 auto;
  width: var(--foto-tamanho, 40px);
  height: var(--foto-tamanho, 40px);
  object-fit: cover;
  background: var(--ink-2);
}
/*
 * Carregando: o próprio círculo brilha (o esqueleto do app, _esqueleto.scss) no lugar do buraco
 * vazio — o v-surgir deixava a foto invisível até chegar, e ela aparecia de repente. Chegou da
 * rede: entra com um clarão curto; do cache, aparece direto. O tamanho nunca muda.
 */
.foto-pessoa.surge:not(.surgiu) {
  opacity: 1;
  background: linear-gradient(100deg, var(--ink-2) 30%, var(--ink-3) 50%, var(--ink-2) 70%);
  background-size: 240% 100%;
  animation: brilho 1.3s linear infinite;
}
.foto-pessoa.chegou { animation: foto-chega 0.3s ease-out; }
@keyframes foto-chega { from { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
  .foto-pessoa.surge:not(.surgiu) { animation: none; }
  .foto-pessoa.chegou { animation: none; }
}
.vazia { position: relative; display: inline-flex; }
.vazia > svg {
  width: 42%;
  height: 42%;
  stroke: var(--muted);
  stroke-width: 1.8;
}
</style>
