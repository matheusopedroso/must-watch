<script setup>
/*
 * Admin: canal fixo da Pluto TV para um título (canal próprio, sempre no ar — ex.: Mr. Bean).
 * Cola o link do canal (https://pluto.tv/br/live-tv/<canal>) ou só o nome do fim do link.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { carregarCanaisFixosPlutoFirebase, salvarCanalFixoPlutoFirebase } from '@/services/firebase/pluto'
import { slugDoCanalPluto, linkCanalPluto } from '@/utils/pluto'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
})
const emit = defineEmits(['fechar', 'salvo'])
const ui = useUiStore()

const link = ref('')
const nome = ref('')
const existente = ref(null)
const salvando = ref(false)

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem preparar)
watch(() => props.aberto, async (aberto) => {
  if (!aberto || !props.midia) return
  const fixos = await carregarCanaisFixosPlutoFirebase()
  existente.value = fixos[props.midia.chave] || null
  link.value = existente.value ? linkCanalPluto({ slug: existente.value.slug }) : ''
  nome.value = existente.value?.nome || ''
}, { immediate: true })

const slug = computed(() => slugDoCanalPluto(link.value))

async function salvar(canal) {
  if (salvando.value) return
  salvando.value = true
  try {
    await salvarCanalFixoPlutoFirebase(props.midia.chave, canal)
    ui.avisar(canal ? 'Canal da Pluto TV salvo ✓' : 'Canal da Pluto TV removido')
    emit('salvo')
    emit('fechar')
  } catch (erro) {
    ui.avisar(`Não foi possível salvar (${erro?.message || erro})`)
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Canal na Pluto TV" @fechar="emit('fechar')">
    <div class="canal-pluto d-grid gap-default">
      <div>
        <h2 class="m-b-sx">Canal fixo na Pluto TV</h2>
        <p class="texto-ajuda">
          Para títulos com canal próprio, sempre no ar (ex.: um canal só de Mr. Bean). O selo
          "Ver no Pluto TV" aparece sempre na página de {{ midia?.titulo }}.
        </p>
      </div>
      <label class="d-grid gap-sx">
        <span class="rotulo">Link do canal</span>
        <input v-model="link" class="campo p-sx radius-sx" type="url" placeholder="https://pluto.tv/br/live-tv/nome-do-canal" />
        <small v-if="link && !slug" class="erro">Não reconheci o canal neste link.</small>
        <small v-else-if="slug" class="texto-ajuda">Canal: {{ slug }}</small>
      </label>
      <label class="d-grid gap-sx">
        <span class="rotulo">Nome do canal (opcional)</span>
        <input v-model="nome" class="campo p-sx radius-sx" type="text" maxlength="80" placeholder="Ex.: Mr. Bean" />
      </label>
      <div class="d-flex flex-wrap gap-sx">
        <button class="btn primary radius-md medium" type="button" :disabled="!slug || salvando" @click="salvar({ slug, nome, titulo: midia?.titulo, poster: midia?.poster })">Salvar</button>
        <a v-if="slug" class="btn contorno radius-md smaller" :href="linkCanalPluto({ slug })" target="_blank" rel="noopener">Testar link</a>
        <button v-if="existente" class="btn contorno radius-md smaller" type="button" :disabled="salvando" @click="salvar(null)">Remover</button>
      </div>
    </div>
  </ModalBase>
</template>

<style scoped>
.canal-pluto h2 { font-family: var(--display); font-size: 1.3rem; }
.texto-ajuda { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.5; }
.rotulo { color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
.campo { width: 100%; border: 1px solid rgba(244, 237, 224, 0.15); background: rgba(244, 237, 224, 0.04); color: var(--cream); font: inherit; }
.erro { color: #ff8a8d; font-size: 12px; }
</style>
