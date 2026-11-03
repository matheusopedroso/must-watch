<script setup>
/*
 * Admin → Sistema → Tema e integrações: o tema do app (no topo) e o que antes ocupava metade do Painel.
 *   Avisos          o que chega no SEU celular (relatos, pedidos de editores, lista de espera)
 *   Integrações     a grade do Pluto TV, a faixa "Em alta, com a voz de…", o "Saindo do streaming", os falecimentos pelo
 *                   Wikidata, os avisos de episódio
 *                   novo e o diagnóstico do Trakt
 *   Dados           a cópia de segurança do cadastro (rotina de domingo, só o admin baixa) e a
 *                   cópia das imagens da Dublagem Wiki (fotos e logos) para o Storage
 *   Desenvolvimento o modo de teste (cópia local das leituras, por aparelho)
 * Cada cartão só lê o banco quando a pessoa toca no botão dele.
 */
import AvisosAdmin from '@/components/AvisosAdmin.vue'
import AvisosParaAdmin from '@/components/admin/AvisosParaAdmin.vue'
import AtoresEmAltaAdmin from '@/components/admin/AtoresEmAltaAdmin.vue'
import CopiaSegurancaAdmin from '@/components/admin/CopiaSegurancaAdmin.vue'
import FalecimentosAdmin from '@/components/admin/FalecimentosAdmin.vue'
import TemaAdmin from '@/components/admin/TemaAdmin.vue'
import FotosDaWikiAdmin from '@/components/admin/FotosDaWikiAdmin.vue'
import ModoTesteAdmin from '@/components/ModoTesteAdmin.vue'
import PlutoAdmin from '@/components/PlutoAdmin.vue'
import SaindoDoStreamingAdmin from '@/components/admin/SaindoDoStreamingAdmin.vue'
import TraktAdmin from '@/components/TraktAdmin.vue'
</script>

<template>
  <div class="lote">
    <section class="d-grid gap-sx" aria-labelledby="sistema-aparencia">
      <h2 id="sistema-aparencia" class="grupo-titulo">Aparência do app</h2>
      <TemaAdmin />
    </section>
    <AvisosParaAdmin />
    <section class="d-grid gap-sx" aria-labelledby="sistema-integracoes">
      <h2 id="sistema-integracoes" class="grupo-titulo">Integrações</h2>
      <PlutoAdmin />
      <AtoresEmAltaAdmin />
      <SaindoDoStreamingAdmin />
      <FalecimentosAdmin />
      <AvisosAdmin />
      <TraktAdmin />
    </section>
    <section class="d-grid gap-sx" aria-labelledby="sistema-dados">
      <h2 id="sistema-dados" class="grupo-titulo">Dados</h2>
      <CopiaSegurancaAdmin />
      <FotosDaWikiAdmin />
    </section>
    <section class="d-grid gap-sx" aria-labelledby="sistema-dev">
      <h2 id="sistema-dev" class="grupo-titulo">Desenvolvimento</h2>
      <ModoTesteAdmin />
    </section>
  </div>
</template>
