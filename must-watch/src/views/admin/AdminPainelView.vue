<script setup>
/*
 * Admin → Visão geral. Primeiro o que precisa de você (as filas com o número de pendentes, que o
 * AdminLayout já contou ao abrir: nenhuma leitura a mais), depois o andamento das tarefas em lote
 * (guardado neste navegador pelas próprias telas), a saúde do beta (resumo diário do servidor,
 * 1 leitura: components/admin/SaudeBeta.vue), o consumo do Firestore contra a cota grátis (as
 * métricas oficiais, sem ler o banco: components/admin/ConsumoFirestore.vue), os atalhos das ferramentas e o termômetro de
 * quem usa (satisfação e foco, que só leem o banco ao tocar no botão).
 * Integrações e modo de teste ficam em Sistema (views/admin/SistemaView.vue).
 */
import { computed, inject } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import FocoAdmin from '@/components/admin/FocoAdmin.vue'
import SatisfacaoAdmin from '@/components/admin/SatisfacaoAdmin.vue'
import SaudeBeta from '@/components/admin/SaudeBeta.vue'
import ConsumoFirestore from '@/components/admin/ConsumoFirestore.vue'
import LoteDublanetAdmin from '@/components/admin/LoteDublanetAdmin.vue'
import { FILAS_ADMIN, totalPendente } from '@/utils/adminMenu'
import { plural } from '@/utils/midia'

const pendentes = inject('pendentesAdmin', null)
const contagem = (fila) => pendentes?.value?.[fila.pendente]
const total = computed(() => totalPendente(pendentes?.value || {}))

const lerLocal = (chave) => {
  try { return JSON.parse(localStorage.getItem(chave) || 'null') } catch { return null }
}
function statusLote() {
  const e = lerLocal('mustwatch:importacao-lote')
  if (!e?.totais?.processadas && !e?.fila?.length) return 'Ainda não iniciada'
  const partes = [`Categoria ${e.categoria}`, plural(e.totais.importadas || 0, 'título importado', 'títulos importados')]
  if (e.terminou && !e.fila?.length) partes.push('concluída ✓')
  return partes.join(' · ')
}
function statusCompletar() {
  const e = lerLocal('mustwatch:completar-dubladores')
  if (!e?.totais?.processados && !e?.fila?.length) return 'Ainda não iniciada'
  return [plural(e.fila?.length || 0, 'na fila', 'na fila'), plural(e.totais.completados || 0, 'completado', 'completados')].join(' · ')
}

const LOTES = [
  { rota: 'importacao-lote', titulo: 'Importar dublagens', icone: 'importar', status: statusLote() },
  { rota: 'completar-dubladores', titulo: 'Completar dubladores', icone: 'microfone', status: statusCompletar() },
]

const ATALHOS = [
  { para: { name: 'auditoria' }, titulo: 'Auditoria', descricao: 'Erros da automação e dublagens para conferir', icone: 'visto-circulo' },
  { para: { name: 'fila-dublagem' }, titulo: 'Fila de dublagem', descricao: 'O que importar primeiro', icone: 'lista' },
  { para: { name: 'base-dados' }, titulo: 'Base de dados', descricao: 'Cobertura da dublagem e espaço ocupado', icone: 'banco' },
  { para: { name: 'divulgacao', query: { aba: 'cartoes' } }, titulo: 'Cartões', descricao: 'Imagens para postar, com QR', icone: 'imagem' },
  { para: { name: 'divulgacao', query: { aba: 'carrossel' } }, titulo: 'Carrossel', descricao: 'Post em slides, com a legenda', icone: 'carrossel' },
  { para: { name: 'divulgacao', query: { aba: 'convites' } }, titulo: 'Convites', descricao: 'Gerar códigos com canal', icone: 'envelope' },
  { para: { name: 'desempenho' }, titulo: 'Desempenho', descricao: 'Tempo de abrir nos aparelhos', icone: 'grafico' },
]
</script>

<template>
  <div class="lote">
    <section class="d-grid gap-sx" aria-labelledby="painel-pendencias">
      <div class="d-flex align-center gap-sx">
        <h2 id="painel-pendencias" class="grupo-titulo">Precisa de você</h2>
        <span v-if="total === 0" class="em-dia">tudo em dia ✓</span>
      </div>
      <div class="grade-filas d-grid gap-sx">
        <RouterLink
          v-for="f in FILAS_ADMIN"
          :key="f.id"
          :to="f.para"
          class="cartao fila d-grid gap-sx"
          :class="{ pendente: contagem(f) > 0 }"
        >
          <span class="d-flex align-center gap-sx">
            <IconeApp :nome="f.icone" class="icone" />
            <span class="nome">{{ f.rotulo }}</span>
          </span>
          <strong class="numero">{{ contagem(f) ?? '–' }}</strong>
          <span class="legenda">{{ contagem(f) ? f.fila : 'nada pendente' }}</span>
        </RouterLink>
      </div>
    </section>

    <SaudeBeta />

    <ConsumoFirestore />

    <!-- o lote automático do DubLanet: o andamento e o botão de pausar (1 leitura) -->
    <LoteDublanetAdmin />

    <section class="d-grid gap-sx" aria-labelledby="painel-lotes">
      <h2 id="painel-lotes" class="grupo-titulo">Tarefas em lote</h2>
      <div class="grade-dupla d-grid gap-sx">
        <RouterLink v-for="l in LOTES" :key="l.rota" :to="{ name: l.rota }" class="cartao atalho d-flex align-center gap-default">
          <span class="caixa-icone d-flex flex-center radius-sx"><IconeApp :nome="l.icone" class="icone" /></span>
          <span class="d-grid textos">
            <strong>{{ l.titulo }}</strong>
            <span class="status">{{ l.status }}</span>
          </span>
          <IconeApp nome="seta-direita" class="seta" />
        </RouterLink>
      </div>
    </section>

    <section class="d-grid gap-sx" aria-labelledby="painel-atalhos">
      <h2 id="painel-atalhos" class="grupo-titulo">Atalhos</h2>
      <div class="grade-atalhos d-grid gap-sx">
        <RouterLink v-for="a in ATALHOS" :key="a.titulo" :to="a.para" class="cartao atalho d-flex align-center gap-default">
          <span class="caixa-icone d-flex flex-center radius-sx"><IconeApp :nome="a.icone" class="icone" /></span>
          <span class="d-grid textos">
            <strong>{{ a.titulo }}</strong>
            <span class="descricao">{{ a.descricao }}</span>
          </span>
        </RouterLink>
      </div>
    </section>

    <section class="d-grid gap-sx" aria-labelledby="painel-uso">
      <h2 id="painel-uso" class="grupo-titulo">Quem usa</h2>
      <div class="grade-dupla d-grid gap-sx">
        <SatisfacaoAdmin />
        <FocoAdmin />
      </div>
    </section>
  </div>
</template>

<style scoped>
.grade-filas { grid-template-columns: repeat(auto-fit, minmax(148px, 1fr)); }
.grade-dupla { grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); align-items: start; }
.grade-atalhos { grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); }
.em-dia { color: var(--teal); font-size: 0.75rem; font-weight: 700; }

.fila, .atalho { color: var(--cream); text-decoration: none; transition: border-color 0.15s, background 0.15s; }
.fila:hover, .atalho:hover, .fila:focus-visible, .atalho:focus-visible {
  border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); outline: none;
}
.fila.pendente { border-color: rgba(var(--gold-rgb), 0.4); background: rgba(var(--gold-rgb), 0.06); }
.nome { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; font-weight: 700; }
.numero { font-family: var(--display); font-size: 2rem; line-height: 1; color: var(--muted); }
.fila.pendente .numero { color: var(--gold); }
.legenda { color: var(--muted); font-size: var(--texto-min); }

.icone { width: 18px; height: 18px; flex: 0 0 auto; stroke: var(--gold); stroke-width: 1.8; }
.fila .icone { width: 16px; height: 16px; stroke: var(--muted); }
.caixa-icone { width: 40px; height: 40px; flex: 0 0 auto; background: rgba(var(--gold-rgb), 0.1); }
.textos { gap: 4px; min-width: 0; flex: 1; }
.textos strong { font-family: var(--ui); font-size: 0.875rem; }
.descricao { color: var(--muted); font-size: 0.75rem; line-height: 1.4; }
.status { color: var(--gold); font-size: 0.75rem; }
.seta { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--muted); }
</style>
