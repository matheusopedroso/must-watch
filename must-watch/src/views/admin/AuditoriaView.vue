<script setup>
/*
 * Auditoria das dublagens (admin), em abas (como a Importação em lote). A aba fica na URL (?aba=): o aviso
 * do lote do DubLanet no celular abre direto em "Para conferir" com a fonte do lote (?fonte=dublanet).
 * Cada aba só monta (e só lê) quando é aberta: antes, a página montava as sete conferências de uma vez.
 */
import Abas from '@/components/Abas.vue'
import NaoImportadas from '@/components/admin/NaoImportadas.vue'
import ParaConferir from '@/components/admin/ParaConferir.vue'
import DublagensIncompletas from '@/components/admin/DublagensIncompletas.vue'
import PendenciasImportacao from '@/components/admin/PendenciasImportacao.vue'
import ConferirVinculosWiki from '@/components/admin/ConferirVinculosWiki.vue'
import VersoesTrocadas from '@/components/admin/VersoesTrocadas.vue'
import PaginasAlteradasWiki from '@/components/admin/PaginasAlteradasWiki.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

const ABAS = [
  { id: 'nao-importadas', rotulo: 'Não importadas' },
  { id: 'conferir', rotulo: 'Para conferir' },
  { id: 'incompletas', rotulo: 'Incompletas' },
  { id: 'pendencias', rotulo: 'Pendências' },
  { id: 'vinculos', rotulo: 'Vínculos da wiki' },
  { id: 'versoes', rotulo: 'Versões trocadas' },
  { id: 'paginas', rotulo: 'Páginas alteradas' },
]
const aba = useAbaNaUrl({ validas: ABAS.map((a) => a.id), padrao: 'nao-importadas' })
</script>

<template>
  <div class="lote">
    <details class="ajuda-tela">
      <summary>Como funciona</summary>
      <p>
        Cada aba é uma conferência. "Não importadas": o que a automação não conseguiu importar (some sozinho quando o
        título é importado depois). "Para conferir": o que entrou sozinho — a wiki, o lote do DubLanet — e ainda não foi
        conferido. As outras: cobertura, pendências da importação, vínculos e versões da wiki.
      </p>
    </details>

    <Abas v-model="aba" :abas="ABAS" esquerda rotulo="Conferências da auditoria" />

    <NaoImportadas v-if="aba === 'nao-importadas'" />
    <!-- importadas sozinhas, ainda não conferidas (o selo "Conferida" depende disso) -->
    <ParaConferir v-else-if="aba === 'conferir'" />
    <DublagensIncompletas v-else-if="aba === 'incompletas'" />
    <!-- linhas da ficha sem ator no elenco do TMDB: a rotina grava quando o ator aparecer -->
    <PendenciasImportacao v-else-if="aba === 'pendencias'" />
    <!-- dublagem que veio da página de outra versão (remake de mesmo nome): ano da página ≠ ano da obra -->
    <ConferirVinculosWiki v-else-if="aba === 'vinculos'" />
    <!-- 2ª dublagem que substituiu a da wiki (importação antiga): o estúdio volta como versão -->
    <VersoesTrocadas v-else-if="aba === 'versoes'" />
    <PaginasAlteradasWiki v-else-if="aba === 'paginas'" />
  </div>
</template>
