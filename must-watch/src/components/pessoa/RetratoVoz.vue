<script setup>
/*
 * Retrato em pé de uma pessoa nas faixas da página da pessoa ("Quem mais dublou", "Vozes no
 * Brasil"): a foto 3:4, com o número de vezes no canto de cima ("3 títulos") e, embaixo, o nome e
 * o primeiro título. O mesmo formato dos dubladores na página do título (DubladoresDestaque.vue).
 * É um botão: quem usa abre o modal com as obras (ModalVozObras).
 * Também serve para um TÍTULO dublado (formato "poster", 2:3): o pôster, o nome do título e "Voz de
 * <personagem>" embaixo, e no canto o que vier em `selo` (ex.: "2 personagens").
 * `emMemoria`: quem faleceu — a foto em preto e branco (a cor volta de leve ao passar o mouse).
 * `carregando`: buscando o que abrir — um véu com o giro por cima da foto, sem mexer no tamanho
 * do cartão (o giro de sempre dos botões ocupados, de _carregando.scss, entrava como mais uma
 * linha da grade e empurrava a foto para baixo).
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, aoFalharFoto } from '@/utils/fotosQuebradas'
import { plural } from '@/utils/midia'

const props = defineProps({
  nome: { type: String, required: true },
  foto: { type: String, default: '' },
  total: { type: Number, default: 0 }, // em quantos títulos
  resumo: { type: String, default: '' }, // o primeiro título, na linha de baixo
  formato: { type: String, default: 'retrato' }, // retrato (3:4, foto de pessoa) | poster (2:3, título)
  selo: { type: String, default: null }, // o texto do canto; sem ele, "N títulos" (de `total`)
  soImagem: { type: Boolean, default: false }, // só a imagem (o pôster já diz o nome; vai na dica)
  borrado: { type: Boolean, default: false }, // conteúdo adulto: a imagem borrada (quem usa decide revelar)
  emMemoria: { type: Boolean, default: false }, // faleceu: a foto em preto e branco
  carregando: { type: Boolean, default: false }, // buscando o que abrir: o giro por cima da foto
})
const textoSelo = computed(() => props.selo ?? (props.total ? plural(props.total, 'título', 'títulos') : ''))
</script>

<template>
  <button
    class="retrato-voz d-grid gap-sx p-0"
    type="button"
    :aria-busy="carregando || undefined"
    :aria-label="soImagem ? [emMemoria ? `${nome} (em memória)` : nome, resumo, textoSelo].filter(Boolean).join(': ') : undefined"
  >
    <span class="foto radius-default" :class="[formato, { 'em-memoria': emMemoria }]">
      <!-- as iniciais (e a onda da voz) ficam sempre embaixo e a foto entra por cima quando chega:
           o quadro nunca fica vazio enquanto ela carrega -->
      <IconeApp v-if="formato === 'poster' && !fotoOk(foto)" nome="tela" />
      <AvatarVoz v-else-if="formato !== 'poster'" :nome="nome" />
      <img v-surgir referrerpolicy="no-referrer" v-if="fotoOk(foto)" class="sobre-iniciais" :class="{ borrado }" :src="imagem(foto, 'c')" alt="" loading="lazy" @error="aoFalharFoto($event, foto)" />
      <!-- o selo fica em cima da foto, mas o leitor de tela o lê depois do nome (o .so-leitor lá embaixo) -->
      <span v-if="textoSelo" class="vezes radius-pilula" aria-hidden="true">{{ textoSelo }}</span>
      <!-- algo a mais por cima da imagem (ex.: o "D" do admin, o olho do conteúdo adulto) -->
      <slot name="sobre" />
      <span v-if="carregando" class="carregando-foto position-absolute d-grid" aria-hidden="true"><span class="giro" /></span>
    </span>
    <template v-if="!soImagem">
      <strong class="nome">{{ nome }}<span v-if="emMemoria" class="so-leitor"> (em memória)</span></strong>
      <small v-if="resumo" class="resumo">{{ resumo }}</small>
      <span v-if="textoSelo" class="so-leitor">, {{ textoSelo }}</span>
    </template>
  </button>
</template>

<style scoped>
.retrato-voz {
  align-content: start;
  width: 100%;
  /* numa grade, o cartão fica do tamanho da coluna: sem isto a trilha interna crescia até a
     largura natural da imagem (342 px) e os cartões se encavalavam */
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  cursor: pointer;
}
.foto {
  position: relative;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.12);
  background: var(--ink-2);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  transition: border-color 0.2s, transform 0.2s;
}
.foto.poster { aspect-ratio: 2 / 3; }
/* sempre a largura da coluna: o .poster da página da pessoa (paginas/_pessoa.scss: a foto grande do
   topo, 220px) pegava também os pôsteres das grades e deixava buracos entre eles */
.retrato-voz .foto, .retrato-voz .foto.poster { width: 100%; }
/* a imagem cobre o quadro sem dar tamanho a ele: quem manda é a coluna e o aspect-ratio */
.foto img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
.foto.poster img { object-position: center; }
.foto img.borrado { filter: blur(16px); transform: scale(1.1); }
/* em memória: preto e branco; ao passar o mouse, um pouco da cor volta */
.foto.em-memoria img { filter: grayscale(1); transition: filter 0.3s; }
.retrato-voz:hover .foto.em-memoria img,
.retrato-voz:focus-visible .foto.em-memoria img { filter: grayscale(0.6); }
.foto svg { width: 40%; height: 40%; stroke: var(--muted); stroke-width: 1.4; }
.retrato-voz:hover .foto,
.retrato-voz:focus-visible .foto { border-color: var(--gold); transform: translateY(-2px); }
.retrato-voz:focus-visible { outline: none; }
/* quantas vezes, no canto de cima */
.vezes {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 4px 8px;
  background: rgba(var(--veu-rgb), 0.82);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: var(--gold);
  font-size: var(--texto-min);
  font-weight: 800;
  white-space: nowrap;
}
/* buscando: o véu com o giro fica por cima da foto (o giro global dos botões ocupados sai daqui) */
.retrato-voz[aria-busy='true']::before { content: none; }
.carregando-foto { inset: 0; place-items: center; background: rgba(var(--veu-rgb), 0.6); }
.carregando-foto .giro { width: 32px; height: 32px; border-width: 3px; color: var(--cream); } /* o giro global (_carregando.scss), maior */
.nome, .resumo { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome { font-size: 0.8125rem; line-height: 1.3; }
.resumo { margin-top: -4px; color: var(--muted); font-size: 0.75rem; }
</style>
