<script setup>
import { ref } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import TraktIntegracao from '@/components/TraktIntegracao.vue'
import ContaGoogle from '@/components/ContaGoogle.vue'
import InstalarApp from '@/components/InstalarApp.vue'
import { useConfigStore } from '@/stores/config'
import { useContaStore } from '@/stores/conta'
import { computed } from 'vue'

const config = useConfigStore()
const conta = useContaStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const confirmarConteudoAdulto = ref(false)

function solicitarConteudoAdulto() {
  if (config.mostrarConteudoAdulto) {
    config.mostrarConteudoAdulto = false
    return
  }
  confirmarConteudoAdulto.value = true
}

function cancelarConteudoAdulto() {
  confirmarConteudoAdulto.value = false
}

function confirmarPermissaoConteudoAdulto() {
  config.mostrarConteudoAdulto = true
  confirmarConteudoAdulto.value = false
}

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
      <h2 class="aj-grupo-titulo">Conteúdo</h2>
      <div class="aj-card">
        <div class="aj-topo">
          <div class="aj-icone" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M12 3 4 6v5c0 5 3.4 8.8 8 10 4.6-1.2 8-5 8-10V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>
          </div>
          <div class="aj-textos">
            <div class="aj-titulo-linha">
              <h3 class="aj-titulo">Conteúdo adulto</h3>
              <span class="aj-selo" :class="{ ligado: config.mostrarConteudoAdulto }">{{ config.mostrarConteudoAdulto ? 'Permitido' : 'Oculto' }}</span>
            </div>
            <p class="aj-desc">Permitir títulos marcados como conteúdo adulto na filmografia de atores. Eles ficam ocultos por padrão.</p>
          </div>
        </div>
        <div class="aj-acoes">
          <button class="btn btn-contorno-claro" type="button" @click="solicitarConteudoAdulto">
            {{ config.mostrarConteudoAdulto ? 'Ocultar conteúdo adulto' : 'Permitir conteúdo adulto' }}
          </button>
        </div>
      </div>
    </section>

    <section v-if="ehAdmin" class="aj-grupo">
      <h2 class="aj-grupo-titulo">Administração</h2>
      <div class="aj-card">
        <div class="aj-topo">
          <div class="aj-icone" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
          </div>
          <div class="aj-textos">
            <div class="aj-titulo-linha">
              <h3 class="aj-titulo">Importar dublagens em lote</h3>
            </div>
            <p class="aj-desc">Percorre uma categoria da Dublagem Wiki e importa as dublagens de todos os títulos, com pausa e retomada.</p>
          </div>
        </div>
        <div class="aj-acoes">
          <RouterLink class="btn btn-contorno-claro" :to="{ name: 'importacao-lote' }">Abrir</RouterLink>
        </div>
      </div>
      <div class="aj-card">
        <div class="aj-topo">
          <div class="aj-icone" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
          </div>
          <div class="aj-textos">
            <div class="aj-titulo-linha">
              <h3 class="aj-titulo">Completar dubladores</h3>
            </div>
            <p class="aj-desc">Encontra dubladores sem foto, biografia ou datas e preenche pela Dublagem Wiki, com pausa e retomada.</p>
          </div>
        </div>
        <div class="aj-acoes">
          <RouterLink class="btn btn-contorno-claro" :to="{ name: 'completar-dubladores' }">Abrir</RouterLink>
        </div>
      </div>
      <div class="aj-card">
        <div class="aj-topo">
          <div class="aj-icone" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="12" rx="2"/><path d="M3 11h18M8 7V5h8v2"/></svg>
          </div>
          <div class="aj-textos">
            <div class="aj-titulo-linha">
              <h3 class="aj-titulo">Convites</h3>
            </div>
            <p class="aj-desc">Gere códigos de acesso ao beta fechado para quem vai testar o app.</p>
          </div>
        </div>
        <div class="aj-acoes">
          <RouterLink class="btn btn-contorno-claro" :to="{ name: 'convites' }">Abrir</RouterLink>
        </div>
      </div>
    </section>

    <section class="aj-grupo">
      <h2 class="aj-grupo-titulo">Aplicativo</h2>
      <InstalarApp />
      <p class="aj-rodape">Dados de filmes e séries: TMDB · Dublagem: <a href="https://dublagem.fandom.com" target="_blank" rel="noopener">Dublagem Wiki</a> (CC BY-SA, pode conter erros) · Histórico: Trakt</p>
    </section>
  </div>

  <div v-if="confirmarConteudoAdulto" class="modal-conteudo-adulto" role="dialog" aria-modal="true" aria-labelledby="titulo-confirmar-conteudo-adulto">
    <section class="modal-conteudo-adulto-card">
      <div class="modal-conteudo-adulto-icone" aria-hidden="true">!</div>
      <span class="aj-grupo-titulo">Conteúdo adulto</span>
      <h2 id="titulo-confirmar-conteudo-adulto">Você tem certeza?</h2>
      <p>Ao ativar esta opção, conteúdos explícitos poderão aparecer na filmografia dos atores. As imagens desses títulos continuarão com um filtro de blur.</p>
      <div class="modal-conteudo-adulto-acoes">
        <button class="btn btn-contorno-claro" type="button" @click="cancelarConteudoAdulto">Cancelar</button>
        <button class="btn btn-principal" type="button" @click="confirmarPermissaoConteudoAdulto">Sim, permitir</button>
      </div>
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
gap: 16px;
}
.aj-grupo-titulo {
margin: 0 4px 4px;
  font-family: var(--ui);
font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}
.aj-card {
padding: 16px;
border-radius: 16px;
  border: 1px solid rgba(244, 237, 224, 0.08);
  background: linear-gradient(180deg, rgba(244, 237, 224, 0.05), rgba(244, 237, 224, 0.02));
}
.aj-topo {
  display: flex;
  align-items: flex-start;
gap: 16px;
}
.aj-icone {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
border-radius: 8px;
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
margin: 4px 0 4px;
  font-family: var(--display);
font-size: 16px;
  line-height: 1.2;
}
.aj-desc {
margin: 0;
font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
/* selo de status com bolinha */
.aj-selo {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
gap: 8px;
padding: 8px 8px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.06);
  color: var(--muted);
font-size: 12px;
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
gap: 16px;
margin-top: 16px;
}
.aj-acoes {
  display: flex;
  flex-wrap: wrap;
gap: 8px;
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
gap: 16px;
padding: 16px 16px;
border-radius: 8px;
  background: rgba(244, 237, 224, 0.04);
font-size: 12px;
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
padding: 8px 16px;
border-radius: 8px;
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
padding: 8px 4px;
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
gap: 8px;
margin-bottom: 4px;
}
.aj-titulo-linha .aj-titulo {
margin: 0;
}
</style>

<style>
.modal-conteudo-adulto {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(10, 8, 5, 0.78);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.modal-conteudo-adulto-card {
  width: min(480px, 100%);
  padding: 32px;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(33, 27, 19, 0.98), rgba(20, 16, 10, 0.98));
  box-shadow: 0 30px 90px rgba(0,0,0,0.58);
}
.modal-conteudo-adulto-icone {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  margin-bottom: 16px;
  border: 1px solid rgba(244, 237, 224, 0.16);
  border-radius: 50%;
  color: var(--gold);
  font-weight: 800;
}
.modal-conteudo-adulto-card h2 {
  margin: 8px 0 16px;
  font-family: var(--display);
  font-size: 32px;
  line-height: 1;
}
.modal-conteudo-adulto-card p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.7;
}
.modal-conteudo-adulto-acoes {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 24px;
}
@media (max-width: 560px) {
  .modal-conteudo-adulto-card { padding: 24px; }
  .modal-conteudo-adulto-acoes { flex-direction: column-reverse; }
  .modal-conteudo-adulto-acoes .btn { width: 100%; justify-content: center; }
}
</style>
