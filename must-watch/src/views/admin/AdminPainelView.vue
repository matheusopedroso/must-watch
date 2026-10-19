<script setup>
/*
 * Painel da administração: atalhos para cada ferramenta, agrupados por assunto,
 * com o andamento das tarefas em lote. O andamento vem do que as próprias telas
 * guardam neste navegador — não há leitura no banco para montar o painel.
 * No fim, o modo de teste (cópia local das leituras, por aparelho).
 */
import IconeApp from '@/components/IconeApp.vue'
import { RouterLink } from 'vue-router'
import ModoTesteAdmin from '@/components/ModoTesteAdmin.vue'
import PlutoAdmin from '@/components/PlutoAdmin.vue'
import AvisosAdmin from '@/components/AvisosAdmin.vue'
import TraktAdmin from '@/components/TraktAdmin.vue'
import FocoAdmin from '@/components/admin/FocoAdmin.vue'
import SatisfacaoAdmin from '@/components/admin/SatisfacaoAdmin.vue'
import { plural } from '@/utils/midia'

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

const GRUPOS = [
  {
    titulo: 'Conteúdo',
    itens: [
      {
        rota: 'importacao-lote', titulo: 'Importar dublagens',
        descricao: 'Percorre uma categoria da Dublagem Wiki e importa as dublagens, com pausa e retomada.',
        status: statusLote,
        icone: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2',
      },
      {
        rota: 'completar-dubladores', titulo: 'Completar dubladores',
        descricao: 'Preenche foto, biografia e datas de quem está incompleto, pela página da wiki.',
        status: statusCompletar,
        icone: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0',
      },
    ],
  },
  {
    titulo: 'Qualidade',
    itens: [
      {
        rota: 'auditoria', titulo: 'Auditoria das dublagens',
        descricao: 'Erros da automação, dublagens para conferir, vínculos e páginas da wiki que mudaram, e os índices de leitura.',
        status: null,
        icone: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
      },
      {
        rota: 'fila-dublagem', titulo: 'Fila de dublagem',
        descricao: 'O que importar primeiro: os populares sem dublagem e o que os testadores mais querem.',
        status: null,
        icone: 'M4 6h16M4 12h16M4 18h10',
      },
    ],
  },
  {
    // a Divulgação reúne cartões, convites, lista de espera e canais (abas internas)
    titulo: 'Divulgação e acesso',
    itens: [
      {
        rota: 'divulgacao', aba: 'cartoes', titulo: 'Cartões de divulgação',
        descricao: 'O app, os números, as dublagens de um título, uma voz e o convite com QR, em feed, story e quadrado.',
        status: null,
        icone: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01',
      },
      {
        rota: 'divulgacao', aba: 'carrossel', titulo: 'Carrossel do Instagram',
        descricao: 'Um post em vários slides numerados (o app, os números, uma voz, o pedido de convite), com a legenda.',
        status: null,
        icone: 'M3 6h12v12H3zM18 8v8M21 10v4',
      },
      {
        rota: 'divulgacao', aba: 'convites', titulo: 'Convites e lista de espera',
        descricao: 'Gere códigos com canal, convide quem pediu e veja de onde vem quem entra.',
        status: null,
        icone: 'M3 7h18v12H3zM3 11h18M8 7V5h8v2',
      },
    ],
  },
  {
    titulo: 'Uso',
    itens: [
      {
        rota: 'desempenho', titulo: 'Desempenho real',
        descricao: 'Quanto o app demora para abrir e responder no aparelho de cada testador.',
        status: null,
        icone: 'M3 3v18h18M7 15l4-4 3 3 5-6',
      },
    ],
  },
]
</script>

<template>
  <div class="lote">
    <section v-for="g in GRUPOS" :key="g.titulo" class="grupo">
      <h2 class="grupo-titulo">{{ g.titulo }}</h2>
      <div class="grade">
        <RouterLink
          v-for="item in g.itens"
          :key="`${item.rota}-${item.aba || ''}`"
          :to="{ name: item.rota, query: item.aba ? { aba: item.aba } : {} }"
          class="cartao atalho"
        >
          <span class="icone" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path :d="item.icone" /></svg>
          </span>
          <span class="textos">
            <strong>{{ item.titulo }}</strong>
            <span class="descricao">{{ item.descricao }}</span>
            <span v-if="item.status" class="status">{{ item.status() }}</span>
          </span>
          <IconeApp nome="seta-direita" class="seta" />
        </RouterLink>
      </div>
      <!-- Uso: a satisfação e o foco de quem usa (só leem o banco ao tocar no botão) -->
      <template v-if="g.titulo === 'Uso'">
        <SatisfacaoAdmin />
        <FocoAdmin />
      </template>
    </section>

    <section class="grupo">
      <h2 class="grupo-titulo">Integrações</h2>
      <PlutoAdmin />
      <AvisosAdmin />
      <TraktAdmin />
    </section>

    <section class="grupo">
      <h2 class="grupo-titulo">Desenvolvimento</h2>
      <ModoTesteAdmin />
    </section>
  </div>
</template>

<style scoped>
.grupo { display: grid; gap: 8px; }
.grupo-titulo {
  margin: 0; color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700;
  letter-spacing: 0.14em; text-transform: uppercase;
}
.grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 8px; }
.atalho {
  display: flex; align-items: center; gap: 16px; color: var(--cream); text-decoration: none;
  transition: border-color 0.15s, background 0.15s;
}
.atalho:hover, .atalho:focus-visible { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); outline: none; }
.icone {
  display: grid; place-items: center; width: 42px; height: 42px; flex: 0 0 auto;
  border-radius: 12px; background: rgba(var(--gold-rgb), 0.1);
}
svg { fill: none; stroke: var(--gold); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.icone svg { width: 20px; height: 20px; }
.textos { display: grid; gap: 4px; min-width: 0; flex: 1; }
.textos strong { font-family: var(--ui); font-size: 14px; }
.descricao { color: var(--muted); font-size: 12px; line-height: 1.5; }
.status { color: var(--gold); font-size: 11.5px; }
.seta { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--muted); }
</style>
