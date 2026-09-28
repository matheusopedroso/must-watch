<script setup>
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import InstalarApp from '@/components/InstalarApp.vue'

</script>

<template>
  <CabecalhoTela titulo="Ajustes" subtitulo="conta, sincronização e preferências" />

  <div class="aj">
    <section class="aj-grupo">
      <h2 class="aj-grupo-titulo">Conta e sincronização</h2>
      <ContaGoogle />
      <TraktIntegracao />
    </section>

    <section class="aj-grupo">
      <h2 class="aj-grupo-titulo">Aplicativo</h2>
      <InstalarApp />
      <p class="aj-rodape">Dados de filmes e séries: TMDB · Histórico: Trakt</p>
    </section>
  </div>
</template>



<!--
  Estilos compartilhados pelos cartões de Ajustes (Conta, Trakt, Instalar...).
  Não são "scoped" para valerem dentro dos componentes filhos; o prefixo aj-
  evita conflito com o resto do app.
-->
<style>
.aj {
  display: flex;
  flex-direction: column;
  gap: 32px;
  max-width: 640px;
  margin: 0 auto;
  padding: 4px 16px 0;
}
.aj-grupo {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.aj-grupo-titulo {
  margin: 0 4px 2px;
  font-family: var(--ui);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}
.aj-card {
  padding: 20px;
  border-radius: 18px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: linear-gradient(180deg, rgba(244, 237, 224, 0.05), rgba(244, 237, 224, 0.02));
}
.aj-topo {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}
.aj-icone {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: rgba(232, 184, 75, 0.12);
  color: var(--gold);
}
.aj-icone svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.aj-textos {
  flex: 1;
  min-width: 0;
}
.aj-titulo {
  margin: 1px 0 4px;
  font-family: var(--display);
  font-size: 1.15rem;
  line-height: 1.2;
}
.aj-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--muted);
}
/* selo de status com bolinha */
.aj-selo {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.06);
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}
.aj-selo::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}
.aj-selo.ligado {
  background: rgba(111, 168, 160, 0.12);
  color: var(--teal);
}
.aj-corpo {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 18px;
}
.aj-acoes {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.aj-acoes .btn {
  flex: 1 1 180px;
  text-align: center;
}
.aj-acoes .btn:disabled {
  opacity: 0.55;
  pointer-events: none;
}
.aj-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(244, 237, 224, 0.04);
  font-size: 13px;
}
.aj-info span {
  color: var(--muted);
}
.aj-nota {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
.aj-erro {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(200, 90, 70, 0.3);
  background: rgba(200, 90, 70, 0.08);
  color: #eaa594;
  font-size: 12px;
  line-height: 1.5;
}
/* ação discreta (Restaurar, Sair, Desconectar) */
.aj-link {
  flex: 0 0 auto;
  background: none;
  border: 0;
  padding: 6px 4px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.aj-link:hover {
  color: var(--cream);
}
.aj-link-perigo {
  color: #d98a78;
}
.aj-link-perigo:hover {
  color: #f0a995;
}
.aj-link-centro {
  align-self: center;
}
.aj-link:disabled {
  opacity: 0.5;
  pointer-events: none;
}
/* título e selo na mesma linha; a descrição ocupa a largura toda embaixo */
.aj-titulo-linha {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 4px;
}
.aj-titulo-linha .aj-titulo {
  margin: 0;
}
</style>
