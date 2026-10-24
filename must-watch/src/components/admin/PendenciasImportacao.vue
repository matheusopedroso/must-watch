<script setup>
/*
 * Admin → Auditoria → "Pendências da importação": as linhas da ficha (ou da wiki) cujo ator não
 * estava no elenco do TMDB quando você importou. A rotina confere o elenco todo dia às 5h45
 * (functions/pendencias.js): o que casar certo entra sozinho (e aparece em "Para conferir");
 * o personagem só parecido, ou o ator que já tinha voz, chega aqui como sugestão.
 * Lê só ao tocar em "Ver": 1 documento (indices/pendencias); confirmar lê a obra (1 ou 2).
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { plural } from '@/utils/midia'
import { linkElencoNoTmdb, rotuloDaSugestao } from '@/utils/pendenciasDublagem'

const ui = useUiStore()
const dublagens = useDublagensStore()
const indice = ref(null)
const carregando = ref(false)
const ocupado = ref('')          // "<chave>|<id>" do item em ação, ou "agora"

const obras = computed(() => Object.entries(indice.value || {})
  .map(([chave, e]) => ({ chave, ...e, sugestoes: e.itens.filter((i) => i.sugestao).length }))
  // sugestões primeiro (pedem você), depois as mais antigas
  .sort((a, b) => b.sugestoes - a.sugestoes || (a.desde || 0) - (b.desde || 0)))
const total = computed(() => obras.value.reduce((t, o) => t + o.itens.length, 0))

const servico = () => import('@/services/firebase/dublagens/pendencias')

async function ver() {
  if (carregando.value) return
  carregando.value = true
  try {
    indice.value = await (await servico()).lerIndicePendenciasFirebase()
  } catch (e) {
    ui.avisar(`Não deu para listar agora (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    carregando.value = false
  }
}

async function conferirAgora() {
  if (ocupado.value) return
  ocupado.value = 'agora'
  try {
    const r = await chamarFuncaoFirebase('pendenciasAgora', {})
    ui.avisar(`${plural(r.gravados || 0, 'ator gravado', 'atores gravados')} · ${plural(r.sugeridos || 0, 'sugestão nova', 'sugestões novas')} ✓`)
    await ver()
  } catch (e) {
    ui.avisar(e?.message || 'Não deu para conferir agora.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

/* tira o item da pendência (descartar, ou depois de gravar a sugestão) */
async function tirar(obra, item) {
  const { guardarPendenciasFirebase } = await servico()
  await guardarPendenciasFirebase({ chave: obra.chave, tipo: obra.tipo, id: obra.id, titulo: obra.titulo, ano: obra.ano }, [], [item.id])
  const itens = obra.itens.filter((i) => i.id !== item.id)
  const novo = { ...indice.value }
  if (itens.length) novo[obra.chave] = { ...indice.value[obra.chave], itens }
  else delete novo[obra.chave]
  indice.value = novo
}

async function descartar(obra, item) {
  if (ocupado.value) return
  ocupado.value = `${obra.chave}|${item.id}`
  try {
    await tirar(obra, item)
  } catch (e) {
    ui.avisar(`Não deu para descartar (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

/* grava a voz no ator sugerido (somando à que ele já tinha) e tira a pendência */
async function confirmar(obra, item) {
  if (ocupado.value || !item.sugestao) return
  ocupado.value = `${obra.chave}|${item.id}`
  try {
    const [{ lerPendenciasDaObraFirebase }, { mesmoDublador }] = await Promise.all([servico(), import('@/services/importarDublagem')])
    const doc = await lerPendenciasDaObraFirebase(obra.chave)
    const completo = doc?.itens?.find((i) => i.id === item.id)
    if (!completo?.lista?.length) throw new Error('a pendência mudou; atualize a lista')
    const s = item.sugestao
    await dublagens.carregar(obra.chave, true)
    const existentes = dublagens.dubladoresDe(obra.chave, s.atorId)
    const lista = [...existentes, ...completo.lista.filter((d) => !existentes.some((e) => mesmoDublador(e, d)))]
    const r = await dublagens.definirLote(obra.chave, [{ ator: { id: s.atorId, nome: s.nome, foto: s.foto, personagem: s.personagem }, lista }], doc.obra || obra)
    if (r === false || r?.ok === false) throw new Error(r?.aviso || 'a gravação foi recusada')
    await tirar(obra, item)
    ui.avisar(`${s.nome} ✓`)
  } catch (e) {
    ui.avisar(`Não deu para gravar (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}

const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '')
const nomeDoItem = (i) => [i.original, i.personagem && i.personagem !== i.original ? `(${i.personagem})` : ''].filter(Boolean).join(' ')
</script>

<template>
  <section class="cartao">
    <h2>Pendências da importação</h2>
    <p class="texto">
      Linhas da ficha cujo ator não estava no elenco do TMDB. Todo dia às 5h45 o elenco é conferido de novo: o que casar
      entra sozinho; o personagem só parecido, ou o ator que já tinha voz, aparece aqui para você decidir. Completar o
      elenco no TMDB resolve no dia seguinte.
    </p>

    <template v-if="indice">
      <p class="dica">{{ total ? `${plural(total, 'linha pendente', 'linhas pendentes')} em ${plural(obras.length, 'título', 'títulos')}` : 'Nada pendente ✓' }}</p>
      <ul v-if="obras.length" class="lista d-grid gap-sx">
        <li v-for="obra in obras" :key="obra.chave" class="obra d-grid gap-sx p-default radius-default">
          <div class="d-flex align-center justify-between gap-sx">
            <RouterLink class="d-grid link-obra" :to="{ name: 'detalhes', params: { tipo: obra.tipo, id: obra.id }, query: { aba: 'elenco' } }">
              <strong>{{ obra.titulo }}<template v-if="obra.ano"> ({{ obra.ano }})</template></strong>
              <small class="txt-color-muted">
                {{ plural(obra.itens.length, 'pendente', 'pendentes') }} · desde {{ data(obra.desde) }}<template v-if="obra.conferidoEm"> · conferido {{ data(obra.conferidoEm) }}</template>
              </small>
            </RouterLink>
            <a v-if="linkElencoNoTmdb(obra.chave)" class="link-tmdb" :href="linkElencoNoTmdb(obra.chave)" target="_blank" rel="noopener">Elenco no TMDB ↗</a>
          </div>
          <ul class="itens d-grid gap-sx p-0 m-0">
            <li v-for="item in obra.itens" :key="item.id" class="d-flex align-center justify-between gap-sx">
              <span class="d-grid">
                <span>{{ nomeDoItem(item) }}</span>
                <small v-if="item.sugestao" class="txt-color-primary txt-weight-bold">{{ rotuloDaSugestao(item.sugestao) }}</small>
              </span>
              <span class="d-flex gap-sx">
                <button
                  v-if="item.sugestao"
                  class="btn-secundario pequeno"
                  type="button"
                  :disabled="Boolean(ocupado)"
                  @click="confirmar(obra, item)"
                >
                  {{ ocupado === `${obra.chave}|${item.id}` ? '…' : 'Confirmar' }}
                </button>
                <button class="btn-secundario pequeno" type="button" :disabled="Boolean(ocupado)" @click="descartar(obra, item)">Descartar</button>
              </span>
            </li>
          </ul>
        </li>
      </ul>
    </template>

    <div class="acoes">
      <button class="btn-secundario" type="button" :disabled="carregando" @click="ver">
        {{ carregando ? 'Carregando…' : indice ? 'Atualizar' : 'Ver' }}
      </button>
      <button v-if="indice && total" class="btn-secundario" type="button" :disabled="Boolean(ocupado)" @click="conferirAgora">
        {{ ocupado === 'agora' ? 'Conferindo…' : 'Conferir agora' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.lista { margin: 16px 0 0; padding: 0; list-style: none; }
.obra { border: 1px solid rgba(244, 237, 224, 0.07); background: rgba(244, 237, 224, 0.03); font-size: 13px; }
.link-obra { color: var(--cream); text-decoration: none; }
.link-obra:hover strong { color: var(--gold); }
.link-tmdb { color: var(--gold); font-size: 12px; font-weight: 700; white-space: nowrap; text-decoration: none; }
.itens { list-style: none; }
</style>
