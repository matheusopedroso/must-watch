<script setup>
/*
 * Admin → painel: testar o aviso de episódio novo antes de ele sair de verdade.
 *   "Conferir" (função avisosTeste)       mostra o que a rotina mandaria AGORA, sem enviar nada.
 *   "Enviar agora"                        manda de verdade para quem está na lista.
 * A rotina de verdade roda sozinha todo dia às 9h (functions/notificacoes.js).
 */
import { ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const ocupado = ref('')
const relatorio = ref(null)
// o mesmo episódio só avisa uma vez; para testar de novo, é preciso ignorar esse registro
const repetir = ref(false)

async function rodar(enviar) {
  if (ocupado.value) return
  if (enviar) {
    const ok = await ui.confirmar({
      grupo: 'Avisos',
      titulo: 'Enviar os avisos agora?',
      mensagem: 'As notificações vão para o celular de todo mundo que ligou os avisos e acompanha uma dessas séries. Não dá para voltar atrás.',
      confirmar: 'Enviar',
    })
    if (!ok) return
  }
  ocupado.value = enviar ? 'enviar' : 'conferir'
  try {
    const dados = { ...(enviar ? { enviar: true } : {}), ...(repetir.value ? { repetir: true } : {}) }
    relatorio.value = await chamarFuncaoFirebase('avisosTeste', dados)
    if (enviar) ui.avisar(`${relatorio.value.enviados} aparelho(s) avisado(s) ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para rodar os avisos.', { icone: 'aviso' })
  } finally {
    ocupado.value = ''
  }
}
</script>

<template>
  <section class="cartao">
    <h2>Avisos de episódio novo</h2>
    <p class="explica">
      A rotina roda sozinha todo dia às 9h. Aqui dá para conferir o que ela mandaria agora —
      e, se estiver certo, enviar na hora.
    </p>

    <div class="acoes d-flex flex-wrap gap-sx">
      <button class="btn-secundario" type="button" :disabled="Boolean(ocupado)" @click="rodar(false)">
        {{ ocupado === 'conferir' ? 'Conferindo…' : 'Conferir (não envia)' }}
      </button>
      <button
        class="btn-secundario"
        type="button"
        :disabled="Boolean(ocupado) || !relatorio?.episodios"
        @click="rodar(true)"
      >
        {{ ocupado === 'enviar' ? 'Enviando…' : 'Enviar agora' }}
      </button>
    </div>

    <label class="repetir d-flex align-center gap-sx">
      <input v-model="repetir" type="checkbox" />
      <span>Reenviar mesmo o que já foi avisado (só para testar — a rotina de todo dia nunca repete)</span>
    </label>

    <template v-if="relatorio">
      <p class="resumo">
        {{ relatorio.inscritos }} pessoa(s) com avisos ligados ·
        {{ relatorio.series }} série(s) conferida(s) no TMDB ·
        {{ relatorio.episodios }} episódio(s) para avisar
        <template v-if="relatorio.enviados"> · {{ relatorio.enviados }} aparelho(s) avisado(s)</template>
        <template v-if="relatorio.removidos"> · {{ relatorio.removidos }} token(s) recusado(s) e apagado(s)</template>
      </p>

      <ul v-if="relatorio.avisos?.length" class="lista">
        <li v-for="a in relatorio.avisos" :key="a.link" class="item d-flex align-center justify-between gap-default p-sx radius-sx">
          <span class="d-grid">
            <strong>{{ a.titulo }}</strong>
            <small>{{ a.corpo }}</small>
            <small class="destino">{{ a.link }}</small>
          </span>
          <span class="pessoas">{{ a.pessoas }} pessoa(s)</span>
        </li>
      </ul>
      <p v-else class="vazio">
        Nada para avisar agora. Só entra episódio que foi ao ar hoje ou ontem, de série que
        alguém acompanha, e que ainda não tenha sido avisado.
      </p>

      <template v-if="relatorio.dispositivos?.length">
        <p class="rotulo-lista">Aparelhos que receberiam este aviso</p>
        <ul class="lista">
          <li v-for="(d, i) in relatorio.dispositivos" :key="d.token + i" class="item d-flex align-center justify-between gap-default p-sx radius-sx">
            <span class="d-grid">
              <strong>{{ d.aparelho }}</strong>
              <small>{{ d.token }}<template v-if="d.criadoEm"> · ligado {{ new Date(d.criadoEm).toLocaleString('pt-BR') }}</template></small>
            </span>
            <span class="estado" :class="{ falhou: d.ok === false, recebeu: d.ok === true }">
              {{ d.ok === null ? 'receberia' : d.ok ? 'recebeu' : (d.erro || 'falhou') }}
            </span>
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<style scoped>
.repetir { margin-top: 16px; color: var(--muted); font-size: 12px; line-height: 1.5; cursor: pointer; }
.repetir input { flex: 0 0 auto; accent-color: var(--gold); cursor: pointer; }
.explica { margin: 0 0 16px; color: var(--muted); font-size: 12px; line-height: 1.55; }
.rotulo-lista { margin: 16px 0 8px; color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
.resumo { margin: 16px 0 8px; color: var(--muted); font-size: 12px; line-height: 1.6; }
.lista { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.item { border: 1px solid rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.03); }
.item strong { font-family: var(--ui); font-size: 13px; }
.item small { color: var(--muted); font-size: 11px; }
.destino { opacity: 0.7; }
.estado { flex: 0 0 auto; color: var(--muted); font-size: 11px; font-weight: 700; text-align: right; }
.estado.recebeu { color: var(--teal); }
.estado.falhou { color: #d98a78; }
.pessoas { flex: 0 0 auto; color: var(--gold); font-size: 11px; font-weight: 700; white-space: nowrap; }
.vazio { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.55; }
</style>
