<script setup>
/*
 * Editar o perfil profissional (admin, dentro do ModalPerfilDublagem.vue). Trava por campo: o que
 * você mudar fica marcado "editado" e a Dublagem Wiki não troca mais; "usar a Wiki" destrava (o
 * campo volta a vir da wiki na próxima atualização). Campo apagado e salvo também trava (vazio de
 * propósito). Regras em utils/perfilDublagem.js (perfilParaFormulario / perfilDoFormulario).
 */
import { reactive, ref } from 'vue'
import ListaEditavel from '@/components/ListaEditavel.vue'
import { GRUPOS_FAMILIA, REDES, perfilDoFormulario, perfilParaFormulario } from '@/utils/perfilDublagem'

const props = defineProps({
  perfil: { type: Object, default: null },
  salvando: { type: Boolean, default: false },
})
const emit = defineEmits(['salvar', 'cancelar'])

const form = reactive(perfilParaFormulario(props.perfil))
const liberar = ref(new Set())
const editado = (campo) => form.editados.includes(campo) && !liberar.value.has(campo)
function alternarTrava(campo) {
  const s = new Set(liberar.value)
  if (s.has(campo)) s.delete(campo)
  else s.add(campo)
  liberar.value = s
}

const NOTA = { chave: 'n', rotulo: 'Nota', curto: true }
const PERIODO = [{ chave: 't', rotulo: 'Ano', curto: true, numerico: true }, { chave: 'n', rotulo: 'Nota (ex.: direção de dublagem)' }]
const LISTAS = [
  { campo: 'ocupacoes', rotulo: 'Ocupação', campos: [{ chave: 't', rotulo: 'Ocupação' }] },
  { campo: 'inicio', rotulo: 'Começou na dublagem', campos: PERIODO },
  { campo: 'saida', rotulo: 'Saiu', campos: PERIODO },
  { campo: 'primeiro', rotulo: 'Primeiro trabalho', campos: [{ chave: 't', rotulo: 'Título' }, NOTA] },
  { campo: 'ultimo', rotulo: 'Último trabalho', campos: [{ chave: 't', rotulo: 'Título' }, NOTA] },
  { campo: 'locais', rotulo: 'Onde dubla', campos: [{ chave: 't', rotulo: 'Cidade, UF' }, { chave: 'n', rotulo: 'Período', curto: true }] },
  { campo: 'empresas', rotulo: 'Empresas', campos: [{ chave: 't', rotulo: 'Empresa' }] },
  {
    campo: 'familia', rotulo: 'Família na dublagem',
    campos: [{ chave: 't', rotulo: 'Nome' }, { chave: 'n', rotulo: 'Parentesco', curto: true }, { chave: 'g', rotulo: 'Grupo', opcoes: Object.entries(GRUPOS_FAMILIA).map(([valor, rotulo]) => ({ valor, rotulo })) }],
  },
]

const salvar = () => emit('salvar', perfilDoFormulario(form, props.perfil, [...liberar.value]))
</script>

<template>
  <form class="d-grid gap-sm" @submit.prevent="salvar">
    <p class="descricao-modal m-0">O que você mudar fica marcado <b>editado</b> e a Dublagem Wiki não troca mais.</p>

    <template v-for="bloco in [{ campo: 'nomeCompleto', rotulo: 'Nome completo' }, { campo: 'status', rotulo: 'Status' }]" :key="bloco.campo">
      <label class="d-grid gap-sx">
        <span class="d-flex align-center justify-between gap-sx">
          <span class="rotulo-campo">{{ bloco.rotulo }}</span>
          <button v-if="form.editados.includes(bloco.campo)" class="trava" :class="{ solta: !editado(bloco.campo) }" type="button" @click="alternarTrava(bloco.campo)">
            {{ editado(bloco.campo) ? 'Editado · usar a Wiki' : 'Volta a vir da Wiki · desfazer' }}
          </button>
        </span>
        <input v-model="form[bloco.campo]" class="campo compacto" type="text" maxlength="160" />
      </label>
    </template>

    <div v-for="l in LISTAS" :key="l.campo" class="d-grid gap-sx">
      <span class="d-flex align-center justify-between gap-sx">
        <span class="rotulo-campo">{{ l.rotulo }}</span>
        <button v-if="form.editados.includes(l.campo)" class="trava" :class="{ solta: !editado(l.campo) }" type="button" @click="alternarTrava(l.campo)">
          {{ editado(l.campo) ? 'Editado · usar a Wiki' : 'Volta a vir da Wiki · desfazer' }}
        </button>
      </span>
      <ListaEditavel v-model="form[l.campo]" :campos="l.campos" />
    </div>

    <div class="d-grid gap-sx">
      <span class="d-flex align-center justify-between gap-sx">
        <span class="rotulo-campo">Redes (@perfil ou o link)</span>
        <button v-if="form.editados.includes('redes')" class="trava" :class="{ solta: !editado('redes') }" type="button" @click="alternarTrava('redes')">
          {{ editado('redes') ? 'Editado · usar a Wiki' : 'Volta a vir da Wiki · desfazer' }}
        </button>
      </span>
      <div class="redes d-grid gap-sx">
        <label v-for="r in REDES" :key="r.id" class="d-grid gap-sx">
          <span class="nota-ficha">{{ r.rotulo }}</span>
          <input v-model="form.redes[r.id]" class="campo compacto" type="text" maxlength="200" placeholder="@perfil" />
        </label>
      </div>
    </div>

    <div class="d-flex justify-end gap-sx">
      <button class="btn-secundario pequeno" type="button" :disabled="salvando" @click="emit('cancelar')">Cancelar</button>
      <button class="btn-principal pequeno" type="submit" :disabled="salvando">{{ salvando ? 'Salvando…' : 'Salvar' }}</button>
    </div>
  </form>
</template>

<style scoped>
.redes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.trava {
  padding: 0; border: 0; background: none; color: var(--gold); cursor: pointer;
  font-family: var(--ui); font-size: var(--texto-min); font-weight: 700;
}
.trava.solta { color: var(--teal); }
.trava:hover { text-decoration: underline; text-underline-offset: 2px; }
</style>
