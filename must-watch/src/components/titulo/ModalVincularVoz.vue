<script setup>
/*
 * "Vincular a um personagem" (admin): a voz adicional vira dubladora de um ator do elenco
 * (Elenco → Vozes adicionais → microfone). Escolhe o ator (busca por nome ou personagem) e grava
 * numa vez só: a pessoa entra na lista do ator e sai das vozes adicionais (ou fica nas duas, se
 * marcar "também fez outras vozes"). Uso raro: o modal só é baixado quando abre.
 * Regra da lista em utils/vozesAdicionais.js → listaComAVoz.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import '@/assets/components/_voz-modal.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import { computed, ref, watch } from 'vue'
import BuscaLista from '@/components/BuscaLista.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import IconeApp from '@/components/IconeApp.vue'
import ModalBase from '@/components/ModalBase.vue'
import { normalizarBusca } from '@/composables/useListaPesquisavel'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { buscarNomesLatinos, nomeLatinoDe } from '@/services/nomesLatinos'

const props = defineProps({
  voz: { type: Object, default: null }, // a voz adicional (com `cartao` para a foto)
  midia: { type: Object, required: true },
})
const emit = defineEmits(['fechar'])

const dublagens = useDublagensStore()
const ui = useUiStore()

const busca = ref('')
const manter = ref(false)
const salvando = ref(0)

// principais e demais, sem repetir; quem já tem dublador mostra quem é (ajuda a achar o personagem certo)
const elenco = computed(() => [...(props.midia.elenco || []), ...(props.midia.elencoSecundario || [])]
  .filter((p, i, todos) => p?.id && todos.findIndex((x) => x.id === p.id) === i))
const termo = computed(() => normalizarBusca(busca.value))
const atores = computed(() => elenco.value
  .map((p) => ({ ...p, nomeLatino: nomeLatinoDe(p) }))
  .filter((p) => !termo.value || [p.nome, p.nomeLatino, p.personagem].some((t) => normalizarBusca(t).includes(termo.value)))
  .slice(0, 80)
  .map((p) => ({ ...p, vozes: dublagens.dubladoresDe(props.midia.chave, p.id).map((d) => d.nome) })))

watch(() => props.voz, (voz) => {
  busca.value = ''
  manter.value = false
  if (voz) buscarNomesLatinos(elenco.value) // Фёдор Бондарчук → "Fedor Bondarchuk" (1×, em cache)
})

async function vincular(ator) {
  if (salvando.value) return
  salvando.value = ator.id
  try {
    const r = await dublagens.vincularVozAoAtor(props.midia.chave, props.voz, ator, props.midia, { manter: manter.value })
    if (r === false || r?.ok === false) throw new Error(r?.aviso || 'a gravação foi recusada')
    ui.avisar(r?.aviso || `${props.voz.nome} agora dubla ${ator.personagem || ator.nome} ✓`)
    emit('fechar')
  } catch (erro) {
    ui.avisar(`Não deu para vincular (${erro?.message || erro})`, { icone: 'aviso' })
  } finally {
    salvando.value = 0
  }
}
</script>

<template>
  <ModalBase :aberto="Boolean(voz)" :camada="260" rotulo="Vincular a um personagem" @fechar="emit('fechar')">
    <template v-if="voz">
      <div class="voz-modal-topo">
        <FotoPessoa :foto="voz.cartao?.foto || ''" :pessoa-id="voz.cartao?.id" :alt="voz.nome" :tamanho="56" />
        <div>
          <h2 class="voz-modal-nome">{{ voz.nome }}</h2>
          <p class="voz-modal-sub">Quem {{ voz.nome.split(' ')[0] }} dubla neste título?</p>
        </div>
      </div>

      <BuscaLista v-model="busca" placeholder="Buscar ator ou personagem" rotulo="Buscar no elenco" class="m-b-default" />

      <div v-if="atores.length" class="voz-modal-lista">
        <button
          v-for="a in atores"
          :key="a.id"
          class="voz-modal-item"
          type="button"
          :disabled="Boolean(salvando)"
          @click="vincular(a)"
        >
          <FotoPessoa :foto="a.foto" :pessoa-id="a.id" :alt="a.nome" :tamanho="46" />
          <div class="voz-modal-info">
            <strong>{{ a.nomeLatino || a.nome }}<small v-if="a.nomeLatino" class="nome-original txt-color-muted">{{ a.nome }}</small></strong>
            <span v-if="a.personagem">como {{ a.personagem }}</span>
            <span v-if="a.vozes.length" class="voz-modal-extra">voz: {{ a.vozes.join(', ') }}</span>
          </div>
          <span v-if="salvando === a.id" class="giro" aria-hidden="true"></span>
          <IconeApp v-else nome="seta-direita" class="voz-modal-seta" />
        </button>
      </div>
      <EstadoVazio v-else compacto><template #texto>Ninguém no elenco com “{{ busca.trim() }}”.</template></EstadoVazio>

      <label class="d-flex align-center gap-sx m-t-default voz-modal-sub">
        <input v-model="manter" type="checkbox" />
        Também fez outras vozes (continua nas vozes adicionais)
      </label>
    </template>
  </ModalBase>
</template>
