<script setup>
/*
 * Pedido de remoção ou correção na página de uma pessoa (foto, dados, outro).
 * Aberto a qualquer visitante; vai para Painel → Remoções.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import { ref, watch } from 'vue'
import { EMAIL_CONTATO, mailtoContato } from '@/utils/dominio'
import ModalBase from '@/components/ModalBase.vue'
import { criarPedidoRemocao } from '@/repositorios/remocoes'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  pessoa: { type: Object, default: null }, // { id, nome }
})
const emit = defineEmits(['enviado', 'fechar'])

const TIPOS = [
  { id: 'foto', rotulo: 'Foto' },
  { id: 'dados', rotulo: 'Dados ou trabalhos' },
  { id: 'outro', rotulo: 'Outro' },
]
const tipo = ref('foto')
const motivo = ref('')
const contato = ref('')
const enviando = ref(false)
const erro = ref('')

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  tipo.value = 'foto'
  motivo.value = ''
  contato.value = ''
  erro.value = ''
})

async function enviar() {
  if (enviando.value || !motivo.value.trim()) return
  enviando.value = true
  erro.value = ''
  try {
    const ok = await criarPedidoRemocao({
      tipo: tipo.value,
      pessoa: { id: String(props.pessoa?.id || ''), nome: props.pessoa?.nome || '' },
      motivo: motivo.value,
      contato: contato.value,
    })
    if (!ok) throw new Error('sem conexão')
    emit('enviado')
  } catch (e) {
    erro.value = `Não foi possível enviar agora (${e?.message || e}).`
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" rotulo="Solicitar remoção ou correção" @fechar="emit('fechar')">
    <h2 class="titulo">Solicitar remoção ou correção</h2>
    <p class="descricao">
      Sobre <b>{{ pessoa?.nome }}</b>. Se você é a pessoa, o autor da foto ou o responsável pelo conteúdo,
      descreva o pedido. Ele é analisado e atendido o quanto antes. Prefere e-mail?
      <a :href="mailtoContato(`Correção: ${pessoa?.nome || ''}`)">{{ EMAIL_CONTATO }}</a>
    </p>

    <div class="tipos" role="radiogroup" aria-label="O que precisa mudar">
      <button
        v-for="t in TIPOS"
        :key="t.id"
        class="chip"
        :class="{ ativo: tipo === t.id }"
        type="button"
        role="radio"
        :aria-checked="tipo === t.id"
        @click="tipo = t.id"
      >{{ t.rotulo }}</button>
    </div>

    <label class="rotulo" for="motivo-remocao">O que precisa ser removido ou corrigido?</label>
    <textarea
      id="motivo-remocao"
      v-model="motivo"
      class="campo area"
      rows="4"
      maxlength="2000"
      placeholder="Ex.: sou o autor da foto e não autorizei o uso; o trabalho em tal título não é meu…"
    ></textarea>

    <label class="rotulo" for="contato-remocao">Contato para retorno <small>(opcional: e-mail ou rede social)</small></label>
    <input id="contato-remocao" v-model="contato" class="campo" type="text" maxlength="200" autocomplete="email" />

    <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="enviando" @click="emit('fechar')">Cancelar</button>
      <button class="btn-principal" type="button" :disabled="enviando || !motivo.trim()" @click="enviar">
        {{ enviando ? 'Enviando…' : 'Enviar pedido' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; line-height: 1.15; text-align: center; }
.descricao { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; text-align: center; line-height: 1.55; }
.descricao b { color: var(--cream); }
.tipos { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 8px; }
.rotulo { display: block; margin: 16px 0 8px; color: var(--muted); font-size: var(--texto-min); letter-spacing: 0.1em; text-transform: uppercase; }
.rotulo small { text-transform: none; letter-spacing: 0; }
.campo.area { min-height: 96px; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
