<script setup>
/*
 * Divulgação → Contatos: o formulário de um contato (novo ou edição), aberto no próprio cartão.
 * As redes pedem só o @; "Página no app" liga o contato a um dublador do Must Watch (busca na
 * lista de dubladores que o app já guarda, 1 dia de cache): com ela, a mensagem pronta leva o link.
 * No tipo Estúdio, a página é a do estúdio (busca na lista de estúdios, também com 1 dia de cache).
 * Emite salvar(dados) com o que utils/contatosDivulgacao.js valida, ou cancelar.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useDubladoresStore } from '@/stores/dubladores'
import { useEstudiosStore } from '@/stores/estudios'
import { buscarVozes } from '@/utils/cartaoDivulgacao'
import { PRIORIDADES, REDES, TIPOS, buscarEstudios, handlesDasRedes, redesDoFormulario } from '@/utils/contatosDivulgacao'

const props = defineProps({
  contato: { type: Object, default: null }, // null = novo
  salvando: { type: Boolean, default: false },
})
const emit = defineEmits(['salvar', 'cancelar'])
const dubladores = useDubladoresStore()

const c = props.contato || {}
const campos = reactive({
  nome: c.nome || '',
  tipo: c.tipo || 'dublador',
  prioridade: c.prioridade || 2,
  papeis: c.papeis || '',
  seguidores: c.seguidores || '',
  motivo: c.motivo || '',
  fonte: c.fonte || '',
  pessoaId: c.pessoaId || null,
  estudioId: c.estudioId || null,
  ...handlesDasRedes(c.redes),
})
const prefixo = `contato-${c.id || 'novo'}`

/* página no app: o nome do dublador ligado (da lista) e a busca para ligar outro */
const busca = ref('')
watch(busca, (t) => { if (t.trim().length >= 2) dubladores.carregar() })
const resultados = computed(() => buscarVozes(dubladores.itens, busca.value))
const ligado = computed(() => (campos.pessoaId
  ? dubladores.itens.find((d) => String(d.id) === String(campos.pessoaId))?.nome || `#${campos.pessoaId}`
  : ''))
if (campos.pessoaId) dubladores.carregar()
function ligar(d) {
  campos.pessoaId = String(d.id)
  busca.value = ''
}

/* estúdio do app: o nome do ligado e a busca para ligar outro */
const estudios = useEstudiosStore()
const buscaEstudio = ref('')
watch(buscaEstudio, (t) => { if (t.trim().length >= 2) estudios.carregar() })
const estudiosAchados = computed(() => buscarEstudios(estudios.itens, buscaEstudio.value))
const estudioLigado = computed(() => (campos.estudioId
  ? estudios.itens.find((e) => e.id === campos.estudioId)?.nome || campos.estudioId
  : ''))
if (campos.estudioId) estudios.carregar()
function ligarEstudio(e) {
  campos.estudioId = e.id
  if (!campos.nome.trim()) campos.nome = e.nome
  buscaEstudio.value = ''
}

function enviar() {
  const { instagram, tiktok, youtube, x, ...resto } = campos
  emit('salvar', { ...resto, redes: redesDoFormulario({ instagram, tiktok, youtube, x }) })
}
</script>

<template>
  <form class="form-contato d-grid gap-default" @submit.prevent="enviar">
    <div class="campos d-grid gap-sx">
      <label class="largo">
        <span>Nome</span>
        <input :id="`${prefixo}-nome`" v-model="campos.nome" type="text" maxlength="80" required placeholder="Ex.: Flora Paulita" />
      </label>
      <label>
        <span>Tipo</span>
        <select :id="`${prefixo}-tipo`" v-model="campos.tipo">
          <option v-for="t in TIPOS" :key="t.id" :value="t.id">{{ t.rotulo }}</option>
        </select>
      </label>
      <label>
        <span>Prioridade</span>
        <select :id="`${prefixo}-prioridade`" v-model.number="campos.prioridade">
          <option v-for="p in PRIORIDADES" :key="p.id" :value="p.id">{{ p.rotulo }}</option>
        </select>
      </label>
      <label class="largo">
        <span>Personagens ou assunto</span>
        <input :id="`${prefixo}-papeis`" v-model="campos.papeis" type="text" maxlength="300" placeholder="Ex.: Eleven (Stranger Things), Tikki (Miraculous)" />
      </label>
      <label v-for="r in REDES" :key="r.id">
        <span>{{ r.rotulo }}</span>
        <input :id="`${prefixo}-${r.id}`" v-model="campos[r.id]" type="text" maxlength="80" placeholder="@ ou link do perfil" />
      </label>
      <label>
        <span>Seguidores</span>
        <input :id="`${prefixo}-seguidores`" v-model="campos.seguidores" type="text" maxlength="60" placeholder="Ex.: 45 mil no Instagram" />
      </label>
      <label>
        <span>Fonte (link)</span>
        <input :id="`${prefixo}-fonte`" v-model="campos.fonte" type="url" maxlength="300" placeholder="https://…" />
      </label>
      <label class="largo">
        <span>Por que abordar</span>
        <textarea :id="`${prefixo}-motivo`" v-model="campos.motivo" maxlength="400" rows="2" placeholder="O gancho da conversa"></textarea>
      </label>

      <div v-if="campos.tipo === 'dublador'" class="largo d-grid gap-sx">
        <span class="rotulo-campo">Página no app</span>
        <div v-if="campos.pessoaId" class="d-flex flex-wrap align-center gap-sx">
          <span class="selo ok">{{ ligado }}</span>
          <button class="link" type="button" @click="campos.pessoaId = null">desligar</button>
        </div>
        <input :id="`${prefixo}-voz`" v-model="busca" type="search" placeholder="Buscar o dublador no app para ligar a página" aria-label="Buscar dublador no app" />
        <div v-if="resultados.length" class="d-flex flex-wrap gap-sx">
          <button v-for="d in resultados" :key="d.id" class="chip" type="button" @click="ligar(d)">{{ d.nome }}</button>
        </div>
      </div>

      <div v-else-if="campos.tipo === 'estudio'" class="largo d-grid gap-sx">
        <span class="rotulo-campo">Página no app</span>
        <div v-if="campos.estudioId" class="d-flex flex-wrap align-center gap-sx">
          <span class="selo ok">{{ estudioLigado }}</span>
          <button class="link" type="button" @click="campos.estudioId = null">desligar</button>
        </div>
        <input :id="`${prefixo}-estudio`" v-model="buscaEstudio" type="search" placeholder="Buscar o estúdio no app para ligar a página" aria-label="Buscar estúdio no app" />
        <div v-if="estudiosAchados.length" class="d-flex flex-wrap gap-sx">
          <button v-for="e in estudiosAchados" :key="e.id" class="chip" type="button" @click="ligarEstudio(e)">{{ e.nome }}<template v-if="e.obras"> · {{ e.obras }}</template></button>
        </div>
      </div>
    </div>

    <div class="d-flex flex-wrap gap-sx justify-end">
      <button class="btn-secundario" type="button" @click="emit('cancelar')">Cancelar</button>
      <button class="btn-principal" type="submit" :disabled="salvando || !campos.nome.trim()">{{ salvando ? 'Salvando…' : 'Salvar' }}</button>
    </div>
  </form>
</template>

<style scoped>
.campos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.campos .largo { grid-column: 1 / -1; }
.campos textarea { min-height: 64px; padding: 8px 16px; resize: vertical; line-height: 1.5; }
.selo.ok { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: var(--texto-min); text-decoration: underline; cursor: pointer; }
@media (max-width: 560px) {
  .campos { grid-template-columns: minmax(0, 1fr); }
}
</style>
