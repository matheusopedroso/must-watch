<script setup>
/*
 * Admin → Conteúdo → Base de dados: os números da base, sem nada para conferir (isso fica na Auditoria).
 *   Cobertura    obras, vínculos, estúdio e origem (indices/cobertura, 1 leitura)
 *   Espaço       tamanho dos documentos que crescem com o cadastro (indices/saude, 1 leitura)
 *   Índices      gera na hora os índices da Busca e da Retrospectiva (só ao tocar no botão)
 *   Restaurar    devolve aos dubladores as obras que sumiram do índice (refeitas pelas obras) e as fotos dos atores
 */
import CoberturaDublagem from '@/components/CoberturaDublagem.vue'
import IndiceBuscaDubladores from '@/components/IndiceBuscaDubladores.vue'
import RestaurarIndiceDubladores from '@/components/admin/RestaurarIndiceDubladores.vue'
import FotosNasObras from '@/components/admin/FotosNasObras.vue'
import RestaurarFotosAtores from '@/components/admin/RestaurarFotosAtores.vue'
import SaudeDocumentos from '@/components/SaudeDocumentos.vue'
</script>

<template>
  <div class="lote">
    <section class="d-grid gap-sx" aria-labelledby="base-numeros">
      <h2 id="base-numeros" class="grupo-titulo">Números</h2>
      <CoberturaDublagem />
    </section>
    <section class="d-grid gap-sx" aria-labelledby="base-espaco">
      <h2 id="base-espaco" class="grupo-titulo">Espaço ocupado</h2>
      <SaudeDocumentos />
      <IndiceBuscaDubladores />
      <FotosNasObras />
      <RestaurarIndiceDubladores />
      <RestaurarFotosAtores />
    </section>
  </div>
</template>
