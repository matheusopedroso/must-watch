<script setup>
/*
 * Divulgação → Vídeos → "Áudio da dublagem": um trecho por cena (cada personagem da voz, ou cada
 * dublagem do título). O arquivo é do aparelho (áudio ou vídeo: mp3, m4a, wav, mp4, mov, webm), lido
 * no navegador (services/videoDivulgacao.js → lerTrecho) e não vai para servidor nenhum. Marca onde o
 * trecho começa e quanto dura (até MAX_TRECHO s); a cena do vídeo cresce para caber o trecho.
 *
 * v-model: { [chave da cena]: { nome, buffer, total, inicio, duracao } }
 */
import { markRaw, ref } from 'vue'
import { MAX_TRECHO } from '@/utils/videoDivulgacao'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  cenas: { type: Array, required: true }, // [{ chave, rotulo }] (utils → cenasComTrecho)
  modelValue: { type: Object, required: true },
  desativado: { type: Boolean, default: false },
  semAudioNaGravacao: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'ouvir', 'liberar'])
const ui = useUiStore()
const lendo = ref('')

const arredondar = (n) => Math.round(n * 10) / 10
const atualizar = (chave, mudanca) => emit('update:modelValue', { ...props.modelValue, [chave]: { ...props.modelValue[chave], ...mudanca } })
function remover(chave) {
  const { [chave]: _fora, ...resto } = props.modelValue
  emit('update:modelValue', resto)
}

async function escolher(chave, evento) {
  const arquivo = evento.target.files?.[0]
  evento.target.value = ''
  if (!arquivo) return
  emit('liberar') // o toque de escolher o arquivo já libera o som da prévia
  lendo.value = chave
  try {
    const { lerTrecho } = await import('@/services/videoDivulgacao')
    const buffer = await lerTrecho(arquivo)
    const total = arredondar(buffer.duration)
    emit('update:modelValue', {
      ...props.modelValue,
      [chave]: { nome: arquivo.name, buffer: markRaw(buffer), total, inicio: 0, duracao: Math.min(MAX_TRECHO, total) },
    })
  } catch (e) {
    ui.avisar(`Não deu para usar esse arquivo (${e?.message || e})`)
  } finally {
    lendo.value = ''
  }
}

/* "começa em": o fim do trecho não passa do fim do arquivo */
function mudarInicio(chave, valor) {
  const t = props.modelValue[chave]
  const inicio = Math.max(0, Math.min(arredondar(Number(valor) || 0), Math.max(0, t.total - 0.5)))
  atualizar(chave, { inicio, duracao: Math.min(t.duracao, arredondar(t.total - inicio)) })
}
function mudarDuracao(chave, valor) {
  const t = props.modelValue[chave]
  atualizar(chave, { duracao: Math.max(0.5, Math.min(arredondar(Number(valor) || 0), MAX_TRECHO, arredondar(t.total - t.inicio))) })
}
</script>

<template>
  <div class="trechos d-grid gap-sx">
    <span class="legenda txt-color-muted">Áudio da dublagem (opcional)</span>
    <p class="dica">
      Um trecho por cena, do seu aparelho (áudio ou vídeo). Fica só no seu navegador. Até {{ MAX_TRECHO }} s por trecho:
      a cena espera o áudio terminar.
    </p>
    <p v-if="semAudioNaGravacao && Object.keys(modelValue).length" class="aviso-audio p-default radius-default">
      Este navegador grava o vídeo em tempo real e o áudio não entra. Use o Chrome ou o Edge atualizado.
    </p>
    <ul class="lista d-grid gap-sx">
      <li v-for="c in cenas" :key="c.chave" class="trecho d-grid gap-sx p-default radius-default">
        <div class="d-flex align-center gap-sx">
          <strong class="rotulo" :title="c.rotulo">{{ c.rotulo }}</strong>
          <label class="btn-secundario escolher flex-center" :class="{ desativado: desativado || lendo === c.chave }">
            {{ lendo === c.chave ? 'Lendo…' : modelValue[c.chave] ? 'Trocar' : 'Escolher áudio' }}
            <input class="arquivo" type="file" accept="audio/*,video/*" :disabled="desativado || lendo === c.chave" @change="escolher(c.chave, $event)" />
          </label>
        </div>
        <template v-if="modelValue[c.chave]">
          <small class="nome">{{ modelValue[c.chave].nome }} · {{ modelValue[c.chave].total }} s</small>
          <div class="d-flex flex-wrap align-center gap-sx">
            <label class="d-flex align-center gap-sx numero">
              <span>começa em</span>
              <input
                type="number" min="0" :max="Math.max(0, modelValue[c.chave].total - 0.5)" step="0.1" :value="modelValue[c.chave].inicio"
                :disabled="desativado" @change="mudarInicio(c.chave, $event.target.value)"
              />
              <span>s</span>
            </label>
            <label class="d-flex align-center gap-sx numero">
              <span>dura</span>
              <input
                type="number" min="0.5" :max="MAX_TRECHO" step="0.1" :value="modelValue[c.chave].duracao"
                :disabled="desativado" @change="mudarDuracao(c.chave, $event.target.value)"
              />
              <span>s</span>
            </label>
            <button class="btn-secundario" type="button" :disabled="desativado" @click="emit('ouvir', modelValue[c.chave])">Ouvir</button>
            <button class="btn-link" type="button" :disabled="desativado" @click="remover(c.chave)">tirar</button>
          </div>
        </template>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
/* colunas que encolhem: sem isto, um nome comprido esticava a grade para fora do cartão */
.trechos, .lista, .trecho { min-width: 0; grid-template-columns: minmax(0, 1fr); }
.lista { list-style: none; margin: 0; padding: 0; }
.trecho { background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08); }
/* o nome ocupa o que sobrar (cortado com reticências) e o botão fica sempre na mesma linha */
.rotulo { flex: 1 1 auto; min-width: 0; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.escolher { flex: 0 0 auto; }
.nome { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.escolher { position: relative; cursor: pointer; }
.escolher.desativado { opacity: 0.5; pointer-events: none; }
.arquivo { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.numero { color: var(--muted); font-size: 12px; }
.numero input {
  width: 72px; min-height: 40px; padding: 0 8px; border-radius: 12px; border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font: inherit; font-size: 13px; text-align: center;
}
.aviso-audio { margin: 0; border: 1px dashed rgba(var(--erro-rgb), 0.6); color: var(--erro); font-size: 12px; }
.btn-link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 12px; text-decoration: underline; cursor: pointer; }
</style>
