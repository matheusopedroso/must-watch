<script setup>
/*
 * A linha da prévia que não casou com o elenco ("quem é Kittisak?"): escolher o ator à mão, "Só LOCAL" (o admin:
 * o TMDB não tem esse ator; entra só no Must Watch), "Só o personagem" (o admin: a voz fica no personagem, sem ator
 * nenhum — utils/pessoaLocal.js → personagemDaLinha) ou deixar pendente (a rotina grava quando aparecer).
 * Só mostra e avisa a escolha: quem troca a linha é o ModalImportarDublagem.
 */
import Carregando from '@/components/Carregando.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { nomeLatinoDe } from '@/services/nomesLatinos'
import { ehLinhaSoDePersonagem } from '@/utils/pessoaLocal'
import { computed } from 'vue'

const props = defineProps({
  linha: { type: Object, required: true },
  elenco: { type: Array, default: () => [] },        // o elenco do TMDB para escolher
  admin: { type: Boolean, default: false },          // guarda pendência e pode "Só LOCAL"
  daAnilist: { type: Boolean, default: false },      // do AniList não fica pendência
  escolhendo: { type: Boolean, default: false },     // procurando as vozes do ator escolhido
  elencoNoTmdb: { type: String, default: '' },       // link para completar o elenco no TMDB
})
const emit = defineEmits(['escolher'])

// "Vita Kornienko (Виталия Корниенко) — Buratino": o nome latino primeiro, que é o que a wiki escreve
const rotuloDoAtor = (p) => {
  const latino = nomeLatinoDe(p)
  return [latino ? `${latino} (${p.nome})` : p.nome, p.personagem].filter(Boolean).join(' — ')
}
const escolhida = computed(() => props.linha.como === 'escolha')
// a ficha colada "Tokomon: Miriam Ficher" lê o personagem no lugar do ator: sem personagem, o texto da linha
const personagem = computed(() => String(props.linha.linha?.personagem || props.linha.linha?.original || '').trim())
const opcoes = computed(() => [
  { valor: '', rotulo: escolhida.value ? 'Nenhum (deixar sem ator)' : 'Quem é no elenco? Escolher…' },
  ...(props.admin && personagem.value ? [{ valor: 'personagem', rotulo: personagem.value, complemento: 'Só o personagem (sem ator)' }] : []),
  // o "Só LOCAL" cadastra uma pessoa: não quando o nome é o do personagem (vira um ator falso)
  ...(props.admin && !ehLinhaSoDePersonagem(props.linha.linha) ? [{ valor: 'local', rotulo: props.linha.linha.original, complemento: 'Só LOCAL' }] : []),
  ...props.elenco.map((p) => ({ valor: String(p.id), rotulo: rotuloDoAtor(p) })),
])
const valor = computed(() => {
  if (!escolhida.value) return ''
  if (props.linha.ator?.soPersonagem) return 'personagem'
  return props.linha.ator?.soNoApp ? 'local' : String(props.linha.ator?.id)
})
const dica = computed(() => {
  if (props.daAnilist) return 'Não está no elenco do TMDB: escolha o ator ou "Só LOCAL" (do AniList, não fica pendente).'
  if (props.admin) return 'Não está no elenco do TMDB: escolha "Só o personagem", "Só LOCAL" ou deixe pendente (entra sozinho quando aparecer).'
  return 'Não está no elenco do TMDB: escolha o ator para importar.'
})
// o bloco fica dentro do <label> da linha: tocar no texto não marca a caixa
const naoMarcar = (e) => { if (!e.target.closest('a, select')) e.preventDefault() }
</script>

<template>
  <div class="d-grid gap-sx" @click="naoMarcar">
    <CampoSelect
      compacto
      :rotulo="`Quem é ${linha.linha.original} no elenco?`"
      :opcoes="opcoes"
      :model-value="valor"
      :desativado="escolhendo"
      @update:model-value="emit('escolher', $event)"
    />
    <Carregando v-if="escolhendo" em-linha texto="Procurando as vozes no TMDB…" />
    <small v-else-if="linha.situacao === 'sem-ator'" class="dica txt-color-muted">
      {{ dica }}
      <a v-if="elencoNoTmdb" :href="elencoNoTmdb" target="_blank" rel="noopener">Completar no TMDB ↗</a>
    </small>
  </div>
</template>

<style scoped>
.dica { font-size: 0.7188rem; line-height: 1.5; }
.dica a { color: var(--gold); white-space: nowrap; text-underline-offset: 3px; }
</style>
