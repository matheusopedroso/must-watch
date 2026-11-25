<script setup>
/*
 * Agenda → um dia da semana: a prévia (a imagem do TikTok, em pé; o app tem várias), o que é, a
 * legenda (editável até agendar) e as ações do estado em que ele está:
 *   rascunho   Trocar (o próximo candidato) · Aprovar · Pular
 *   aprovado   Voltar a rascunho
 *   agendado   Cancelar (tira do Zernio; volta a rascunho)
 *   publicado  Ver no TikTok
 *   erro       Trocar · Tentar de novo (volta a aprovado)
 *   pulado     Retomar
 * Regras e estados: utils/agendaPosts.js.
 */
import { computed, ref, watch } from 'vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import Carregando from '@/components/Carregando.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ESTADOS, TIPOS_DE_POST } from '@/utils/agendaPosts'
import { dataDoDia, diaMesCurto, diaDaSemana } from '@/utils/datas'

const props = defineProps({
  dia: { type: String, required: true },
  post: { type: Object, default: null },
  tipo: { type: String, default: null }, // o do padrão (o post pode ainda não existir)
  andamento: { type: String, default: '' }, // "Montando: Guilherme Briggs…"
  passou: { type: Boolean, default: false },
  horario: { type: String, default: '' }, // o horário deste dia (no teste A/B, com o grupo: "12:00 · B")
})
const emit = defineEmits(['trocar', 'preparar', 'estado', 'legenda', 'cancelar'])

const quando = computed(() => {
  const d = dataDoDia(props.dia)
  const semana = diaDaSemana(d)
  return `${semana.charAt(0).toLocaleUpperCase('pt-BR')}${semana.slice(1)}, ${diaMesCurto(d)}`
})
const tipoDoPost = computed(() => props.post?.tipo || props.tipo)
const estado = computed(() => props.post?.estado || null)
const editavel = computed(() => !props.passou && ['rascunho', 'aprovado', 'erro'].includes(estado.value))
const legenda = ref(props.post?.legenda || '')
watch(() => props.post?.legenda, (l) => { legenda.value = l || '' })
const salvarLegenda = () => { if (legenda.value !== (props.post?.legenda || '')) emit('legenda', legenda.value) }
</script>

<template>
  <article class="dia cartao d-grid gap-sx" :class="[`dia-${estado || 'vazio'}`, { passou }]">
    <header class="d-flex flex-wrap align-center justify-between gap-sx">
      <div class="d-grid">
        <strong class="quando">{{ quando }}<template v-if="horario"> · {{ horario }}</template></strong>
        <span class="txt-color-muted tipo">{{ tipoDoPost ? TIPOS_DE_POST[tipoDoPost]?.rotulo : 'Sem post' }}<template v-if="post?.alvo?.nome"> · {{ post.alvo.nome }}</template></span>
      </div>
      <span v-if="estado" class="selo-estado" :class="`tom-${ESTADOS[estado]?.tom}`">{{ ESTADOS[estado]?.rotulo }}</span>
    </header>

    <Carregando v-if="andamento" :texto="andamento" />
    <template v-else-if="post?.imagens?.length">
      <div class="imagens d-flex gap-sx">
        <a v-for="(url, i) in post.imagens" :key="url" :href="url" target="_blank" rel="noopener" class="imagem radius-default" :title="`Abrir a imagem ${i + 1}`">
          <img :src="url" :alt="`Imagem ${i + 1} do post de ${quando}`" loading="lazy" />
        </a>
      </div>
      <textarea
        v-model="legenda"
        class="campo legenda-post"
        rows="5"
        maxlength="4000"
        aria-label="Legenda do post"
        :disabled="!editavel"
        @blur="salvarLegenda"
      />
    </template>
    <EstadoVazio v-else-if="tipoDoPost && !post?.erro" compacto texto="Ainda não preparado." />
    <EstadoVazio v-else-if="!tipoDoPost" compacto texto="O padrão não tem post neste dia." />

    <CaixaAviso v-if="post?.erro" tipo="erro">{{ post.erro }}</CaixaAviso>

    <footer v-if="!andamento && !passou" class="d-flex flex-wrap gap-sx">
      <template v-if="!post || (!post.imagens?.length && estado !== 'pulado')">
        <button v-if="tipoDoPost" class="btn-secundario pequeno" type="button" @click="emit('preparar')">Preparar</button>
      </template>
      <template v-else-if="estado === 'rascunho'">
        <button class="btn-principal pequeno" type="button" @click="emit('estado', 'aprovado')">Aprovar</button>
        <button class="btn-secundario pequeno" type="button" @click="emit('trocar')">Trocar</button>
        <button class="btn-secundario pequeno" type="button" @click="emit('estado', 'pulado')">Pular</button>
      </template>
      <button v-else-if="estado === 'aprovado'" class="btn-secundario pequeno" type="button" @click="emit('estado', 'rascunho')">Voltar a rascunho</button>
      <button v-else-if="estado === 'agendado'" class="btn-secundario pequeno" type="button" @click="emit('cancelar')">Cancelar o agendamento</button>
      <template v-else-if="estado === 'erro'">
        <button class="btn-secundario pequeno" type="button" @click="emit('estado', 'aprovado')">Tentar de novo</button>
        <button class="btn-secundario pequeno" type="button" @click="emit('trocar')">Trocar</button>
      </template>
      <button v-else-if="estado === 'pulado'" class="btn-secundario pequeno" type="button" @click="emit('estado', 'rascunho')">Retomar</button>
    </footer>
    <a v-if="estado === 'publicado' && post?.link" :href="post.link" target="_blank" rel="noopener" class="btn-link">Ver no TikTok</a>
  </article>
</template>

<style scoped lang="scss">
.dia { align-content: start; }
.dia.passou { opacity: 0.6; }
.quando { font-size: 0.875rem; }
.tipo { font-size: var(--texto-min); }
.imagens { overflow-x: auto; }
.imagem { flex: 0 0 auto; display: block; width: 96px; aspect-ratio: 9 / 16; overflow: hidden; background: rgba(var(--cream-rgb), 0.06); }
.imagem img { width: 100%; height: 100%; object-fit: contain; display: block; }
.legenda-post { width: 100%; resize: vertical; font-size: var(--texto-min); line-height: 1.5; }

.selo-estado {
  padding: 4px 8px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cor-rgb), 0.5);
  color: rgb(var(--cor-rgb)); font-size: 0.6875rem; font-weight: 700; white-space: nowrap;
  --cor-rgb: var(--cream-rgb);
  &.tom-info { --cor-rgb: var(--gold-rgb); }
  &.tom-sucesso { --cor-rgb: var(--teal-rgb); }
  &.tom-erro { --cor-rgb: var(--erro-rgb); }
}
</style>
