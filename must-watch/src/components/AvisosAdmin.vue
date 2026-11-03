<script setup>
/*
 * Admin → painel: testar o aviso de episódio novo antes de ele sair de verdade.
 *   "Conferir" (função avisosTeste)       mostra o que a rotina mandaria AGORA, sem enviar nada.
 *   "Enviar agora"                        manda de verdade para quem está na lista.
 * A rotina de verdade roda sozinha todo dia às 9h (functions/notificacoes.js).
 */
import { ref } from 'vue'
import { chamarFuncaoFirebase } from '@/services/firebase/base'
import { useUiStore } from '@/stores/ui'
import { dataHora } from '@/utils/datas'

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

/*
 * Manda um aviso de mentira só para os MEUS aparelhos. Testa servidor → FCM → aparelho sem
 * depender de alguma série ter episódio novo hoje.
 */
async function testarMeusAparelhos() {
  if (ocupado.value) return
  ocupado.value = 'meus'
  try {
    const r = await chamarFuncaoFirebase('avisosTesteMeusAparelhos')
    relatorio.value = { ...r, inscritos: null, series: null, episodios: null, avisos: [], series_conferidas: [] }
    if (r.semAparelhos) ui.avisar('Você não tem aparelho com os avisos ligados.', { icone: 'aviso' })
    else ui.avisar(`${r.enviados} de ${r.dispositivos.length} aparelho(s) receberam ✓`)
  } catch (erro) {
    ui.avisar(erro?.message || 'Não deu para enviar o teste.', { icone: 'aviso' })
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
      <button class="btn-secundario" type="button" :disabled="Boolean(ocupado)" @click="testarMeusAparelhos">
        {{ ocupado === 'meus' ? 'Enviando…' : 'Testar nos meus aparelhos' }}
      </button>
    </div>

    <label class="repetir d-flex align-center gap-sx">
      <input v-model="repetir" type="checkbox" />
      <span>Reenviar mesmo o que já foi avisado (só para testar — a rotina de todo dia nunca repete)</span>
    </label>

    <template v-if="relatorio">
      <p v-if="relatorio.inscritos !== null" class="resumo">
        {{ relatorio.inscritos }} pessoa(s) com avisos ligados ·
        {{ relatorio.series }} série(s) conferida(s) no TMDB ·
        {{ relatorio.episodios }} episódio(s) para avisar
        <template v-if="relatorio.enviados"> · {{ relatorio.enviados }} aparelho(s) avisado(s)</template>
        <template v-if="relatorio.removidos"> · {{ relatorio.removidos }} token(s) recusado(s) e apagado(s)</template>
      </p>

      <p v-else class="resumo">
        Teste enviado para os seus aparelhos: {{ relatorio.enviados }} de {{ relatorio.dispositivos?.length || 0 }} receberam.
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
      <p v-else-if="relatorio.inscritos !== null" class="vazio">
        Nada para avisar agora. Só entra episódio que foi ao ar hoje ou ontem, de série que
        alguém acompanha, e que ainda não tenha sido avisado.
      </p>

      <template v-if="relatorio.series_conferidas?.length">
        <p class="rotulo-lista">Séries acompanhadas</p>
        <ul class="lista">
          <li v-for="c in relatorio.series_conferidas" :key="c.id" class="item d-flex align-center justify-between gap-default p-sx radius-sx">
            <span class="d-grid">
              <strong>{{ c.serie }}</strong>
              <small v-if="c.motivo">{{ c.motivo }}</small>
            </span>
            <span class="estado" :class="{ recebeu: !c.motivo }">{{ c.motivo ? 'sem aviso' : 'tem aviso' }}</span>
          </li>
        </ul>
      </template>

      <template v-if="relatorio.dispositivos?.length">
        <p class="rotulo-lista">{{ relatorio.inscritos === null ? 'Seus aparelhos' : 'Aparelhos com os avisos ligados' }}</p>
        <ul class="lista">
          <li v-for="(d, i) in relatorio.dispositivos" :key="d.token + i" class="item d-flex align-center justify-between gap-default p-sx radius-sx">
            <span class="d-grid">
              <strong>{{ d.aparelho }}</strong>
              <small>{{ d.token }}<template v-if="d.criadoEm"> · ligado {{ dataHora(d.criadoEm) }}</template></small>
            </span>
            <span class="estado" :class="{ falhou: d.ok === false, recebeu: d.ok === true }">
              {{ d.ok === null ? 'registrado' : d.ok ? 'recebeu' : (d.erro || 'falhou') }}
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
.rotulo-lista { margin: 16px 0 8px; color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
.resumo { margin: 16px 0 8px; color: var(--muted); font-size: 12px; line-height: 1.6; }
.lista { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.item { border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); }
.item strong { font-family: var(--ui); font-size: 13px; }
.item small { color: var(--muted); font-size: var(--texto-min); }
.destino { opacity: 0.7; }
.estado { flex: 0 0 auto; color: var(--muted); font-size: var(--texto-min); font-weight: 700; text-align: right; }
.estado.recebeu { color: var(--teal); }
.estado.falhou { color: var(--erro); }
.pessoas { flex: 0 0 auto; color: var(--gold); font-size: var(--texto-min); font-weight: 700; white-space: nowrap; }
.vazio { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.55; }
</style>
