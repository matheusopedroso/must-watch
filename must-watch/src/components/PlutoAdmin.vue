<script setup>
/*
 * Admin → painel: grade da Pluto TV (pluto/grade). O servidor atualiza sozinho a cada 3 horas
 * (e avisa aqui se parou: a API da Pluto não é oficial e pode mudar);
 * o botão busca na hora (função plutoAtualizar). A lista mostra o que está no ar em cada
 * canal, com busca, para conferir a grade (região, nomes dos títulos, número do canal).
 */
import { computed, onMounted, ref } from 'vue'
import { atualizarGradePlutoFirebase, carregarGradePlutoFirebase } from '@/services/firebase'
import { useUiStore } from '@/stores/ui'
import { linkCanalPluto, noAr, normalizarTituloPluto } from '@/utils/pluto'

const ui = useUiStore()
const grade = ref(null)
const ocupado = ref(false)

onMounted(async () => {
  // no admin, sempre a versão do banco (1 leitura): é aqui que se confere a grade
  try { grade.value = await carregarGradePlutoFirebase({ forcar: true }) } catch { grade.value = null }
})

async function atualizar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const r = await atualizarGradePlutoFirebase()
    grade.value = await carregarGradePlutoFirebase({ forcar: true })
    ui.avisar(`Grade da Pluto TV atualizada: ${r.canais} canais, ${r.programas} programas (${r.comPar ?? 0} ligados ao TMDB) ✓`)
  } catch (erro) {
    ui.avisar(`Não foi possível atualizar (${erro?.message || erro})`)
  } finally {
    ocupado.value = false
  }
}
/* o que está no ar agora, um por canal, em ordem de número do canal */
const busca = ref('')
const noArAgora = computed(() => {
  if (!grade.value) return []
  const agora = Date.now()
  const porCanal = new Map()
  for (const p of grade.value.programas) if (noAr(p, agora) && !porCanal.has(p.canal.id)) porCanal.set(p.canal.id, p)
  const termo = normalizarTituloPluto(busca.value)
  return [...porCanal.values()]
    .filter((p) => !termo || normalizarTituloPluto(`${p.titulo} ${p.serie || ''} ${p.canal.nome}`).includes(termo))
    .sort((a, b) => (a.canal.numero || 99999) - (b.canal.numero || 99999))
})
const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
// alerta: sem atualizar há mais de 4 h (roda a cada 3 h) ou a última tentativa falhou
const LIMITE_ATRASO_MS = 4 * 60 * 60 * 1000
const atrasada = computed(() => Boolean(grade.value?.atualizadoEm) && Date.now() - grade.value.atualizadoEm > LIMITE_ATRASO_MS)
const falha = computed(() => {
  const f = grade.value?.ultimaFalha
  return f && f.em > (grade.value?.atualizadoEm || 0) ? f : null
})
const horasAtraso = computed(() => Math.floor((Date.now() - (grade.value?.atualizadoEm || 0)) / 3_600_000))
const comPar = computed(() => grade.value?.programas.filter((p) => p.chave).length || 0)
const quando = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')
</script>

<template>
  <section class="cartao d-grid gap-sx">
    <h2 class="pluto-titulo">Pluto TV</h2>
    <p class="texto">
      Grade dos canais ao vivo, para o selo "Ver no Pluto TV" na página dos títulos e a faixa da Início.
      Atualiza sozinha a cada 3 horas, cobre as próximas 12 e liga cada título ao TMDB.
    </p>
    <p class="texto">
      <template v-if="grade">
        {{ grade.programas.length.toLocaleString('pt-BR') }} programas ({{ comPar.toLocaleString('pt-BR') }} ligados ao TMDB) ·
        atualizada em {{ quando(grade.atualizadoEm) }}.
      </template>
      <template v-else>Ainda sem grade.</template>
    </p>
    <p v-if="atrasada || falha" class="pluto-alerta p-sx radius-sx" role="alert">
      <strong v-if="atrasada">A grade não atualiza há {{ horasAtraso }} horas.</strong>
      <template v-if="falha"> Última tentativa ({{ quando(falha.em) }}): {{ falha.mensagem }}</template>
      A Pluto pode ter mudado a API: tente "Atualizar agora" e, se continuar, me mande a mensagem.
    </p>
    <details v-if="grade" class="pluto-lista">
      <summary>Ver o que está no ar agora ({{ noArAgora.length }} canais)</summary>
      <input v-model="busca" class="pluto-busca m-t-sx p-sx radius-sx" type="search" placeholder="Buscar título ou canal" aria-label="Buscar na grade" />
      <ul class="d-grid m-t-sx">
        <li v-for="p in noArAgora" :key="p.canal.id">
          <a class="d-flex gap-sx p-bl-sx" :href="linkCanalPluto(p.canal)" target="_blank" rel="noopener">
            <span class="pluto-num">{{ p.canal.numero || '–' }}</span>
            <span class="pluto-item d-grid">
              <strong>{{ p.serie && p.serie !== p.titulo ? `${p.serie} · ${p.titulo}` : p.titulo }}</strong>
              <small>{{ p.canal.nome }} · até {{ hora(p.fim) }}{{ p.filme ? ' · filme' : ' · série' }}</small>
            </span>
          </a>
        </li>
      </ul>
    </details>
    <div>
      <button class="btn-secundario" type="button" :disabled="ocupado" @click="atualizar">
        {{ ocupado ? 'Atualizando…' : 'Atualizar agora' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.pluto-titulo { margin: 0; }
.pluto-alerta { margin: 0; border: 1px solid rgba(229, 72, 77, 0.5); background: rgba(229, 72, 77, 0.1); color: #ffb3b5; font-size: 12.5px; line-height: 1.5; }
.pluto-lista summary { cursor: pointer; color: var(--gold); font-size: 13px; }
.pluto-busca { width: 100%; border: 1px solid rgba(244, 237, 224, 0.15); background: rgba(244, 237, 224, 0.04); color: var(--cream); font: inherit; }
.pluto-lista ul { max-height: 400px; overflow-y: auto; padding: 0; list-style: none; }
.pluto-lista li + li { border-top: 1px solid rgba(244, 237, 224, 0.06); }
.pluto-lista a { color: var(--cream); text-decoration: none; }
.pluto-num { width: 48px; flex: 0 0 auto; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.pluto-item { min-width: 0; font-size: 13px; }
.pluto-item small { color: var(--muted); font-size: 12px; }
</style>
