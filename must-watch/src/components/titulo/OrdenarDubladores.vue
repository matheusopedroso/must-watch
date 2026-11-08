<script setup>
/*
 * Admin → "Ordenar" em "Dubladores desta obra": arrastar (ou ↑ ↓) para escolher quem aparece
 * primeiro no trilho. Os 12 de cima são os que aparecem; o resto fica no "Ver todos".
 * Salvar grava a ordem no documento da dublagem (1 gravação: stores/dublagens.js → salvarDestaque);
 * "Ordem automática" apaga a escolha (a voz principal de cada personagem, na ordem do elenco).
 * Só baixa quando o admin abre (DubladoresDestaque.vue).
 */
import { ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import IconeApp from '@/components/IconeApp.vue'
import { useArrastoEntreListas } from '@/composables/useArrastoEntreListas'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk } from '@/utils/fotosQuebradas'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  itens: { type: Array, default: () => [] }, // [{ id, nome, foto, papel }] na ordem atual
  visiveis: { type: Number, default: 12 },    // quantos aparecem no trilho
  escolhida: { type: Boolean, default: false }, // a ordem atual já é do admin (mostra "Ordem automática")
  salvando: { type: Boolean, default: false },
})
const emit = defineEmits(['fechar', 'salvar'])

const lista = ref([])
watch(() => props.aberto, (aberto) => { if (aberto) lista.value = [...props.itens] }, { immediate: true })

function mover(id, indice) {
  const de = lista.value.findIndex((x) => String(x.id) === String(id))
  if (de < 0) return
  const nova = [...lista.value]
  const [item] = nova.splice(de, 1)
  nova.splice(Math.max(0, Math.min(indice, nova.length)), 0, item)
  lista.value = nova
}
const arrasto = useArrastoEntreListas({ aoSoltar: (id, _lista, indice) => mover(id, indice) })
</script>

<template>
  <ModalBase :aberto="aberto" :camada="300" largura="560px" rotulo="Ordenar os dubladores" @fechar="emit('fechar')">
    <h2 class="modal-titulo">Ordenar os dubladores</h2>
    <p class="modal-desc">Arraste (ou use as setas). Os {{ visiveis }} primeiros aparecem na página; o resto, em “Ver todos”.</p>

    <ol :ref="arrasto.lista" class="ordem d-grid gap-sx m-0 p-0" data-lista="ordem">
      <li
        v-for="(item, i) in lista"
        :key="item.id"
        class="linha d-flex align-center gap-default radius-default"
        :class="{ 'fora-do-trilho': i >= visiveis, 'primeiro-fora': i === visiveis }"
        :data-chave="item.id"
      >
        <span class="posicao txt-color-muted" aria-hidden="true">{{ i + 1 }}</span>
        <span class="retrato">
          <img v-if="fotoOk(item.foto)" :src="imagem(item.foto, 'p')" alt="" loading="lazy" referrerpolicy="no-referrer" />
          <AvatarVoz v-else :nome="item.nome" />
        </span>
        <span class="textos d-grid">
          <strong>{{ item.nome }}</strong>
          <small class="txt-color-muted">{{ item.papel }}</small>
        </span>
        <span class="setas d-flex gap-sx">
          <button class="seta" type="button" :disabled="i === 0" :aria-label="`Subir ${item.nome}`" @click="mover(item.id, i - 1)">
            <IconeApp nome="seta-cima" />
          </button>
          <button class="seta" type="button" :disabled="i === lista.length - 1" :aria-label="`Descer ${item.nome}`" @click="mover(item.id, i + 1)">
            <IconeApp nome="seta-baixo" />
          </button>
        </span>
      </li>
    </ol>

    <div class="modal-acoes">
      <button v-if="escolhida" class="btn-secundario" type="button" :disabled="salvando" @click="emit('salvar', [])">Ordem automática</button>
      <button class="btn-principal" type="button" :disabled="salvando" :aria-busy="salvando" @click="emit('salvar', lista.map((x) => x.id))">
        {{ salvando ? 'Salvando…' : 'Salvar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.modal-titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; text-align: center; }
.modal-desc { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; text-align: center; }
.modal-acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.ordem { list-style: none; max-height: 56vh; overflow-y: auto; }
.linha { padding: 8px; background: rgba(var(--cream-rgb), 0.04); border: 1px solid rgba(var(--cream-rgb), 0.06); cursor: grab; user-select: none; }
/* a linha que separa o trilho do "Ver todos" */
.primeiro-fora { margin-top: 16px; position: relative; }
.primeiro-fora::before { content: 'Só em “Ver todos”'; position: absolute; top: -20px; left: 8px; color: var(--muted); font-size: var(--texto-min); }
.fora-do-trilho { opacity: 0.6; }
.posicao { width: 24px; text-align: right; font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.retrato { position: relative; display: grid; place-items: center; flex: 0 0 40px; width: 40px; height: 40px; overflow: hidden; border-radius: var(--raio-pilula); background: var(--ink-2); }
.retrato img { width: 100%; height: 100%; object-fit: cover; }
.textos { min-width: 0; flex: 1; }
.textos strong { font-size: 0.8125rem; }
.textos small, .textos strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.seta { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid rgba(var(--cream-rgb), 0.12); border-radius: var(--raio-pilula); background: none; color: var(--cream); cursor: pointer; }
.seta:disabled { opacity: 0.3; cursor: default; }
.seta :deep(svg) { width: 16px; height: 16px; }
:global(.arrasto-fantasma) { opacity: 0.4; }
</style>
