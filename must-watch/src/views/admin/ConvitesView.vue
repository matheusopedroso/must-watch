<script setup>
/*
 * Convites do beta fechado (admin): gerar códigos, copiar o link e desativar.
 * Lê a coleção convites/ uma vez ao abrir (é pequena e só o admin acessa);
 * criar/desativar atualiza a lista local, sem ler de novo.
 */
import { onMounted, ref, computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { alterarAtivoConviteFirebase, criarConviteFirebase, listarConvitesFirebase } from '@/services/firebase/convites'
import { ehProducao } from '@/utils/dominio'
import { CANAIS, linkDoConvite, situacaoDoConvite } from '@/utils/listaEspera'
import ResumoPorCanal from '@/components/admin/ResumoPorCanal.vue'

const ui = useUiStore()

const VALIDADES = [
  { dias: 7, rotulo: '7 dias' },
  { dias: 30, rotulo: '30 dias' },
  { dias: 90, rotulo: '90 dias' },
  { dias: 0, rotulo: 'Sem validade' },
]

const convites = ref([])
const carregando = ref(false)
const criando = ref(false)
const novo = ref({ limite: 1, validadeDias: 30, nota: '', canal: '' })
// as sugestões do campo canal: os de sempre + os que já foram usados
const canaisSugeridos = computed(() => [...new Set([...CANAIS.map((c) => c.id), ...convites.value.map((c) => c.canal).filter(Boolean)])])
const recemCriado = ref(null)

async function carregar() {
  carregando.value = true
  try {
    convites.value = await listarConvitesFirebase()
  } catch (erro) {
    ui.avisar(`Não foi possível carregar os convites (${erro?.message || erro})`)
  } finally {
    carregando.value = false
  }
}
onMounted(carregar)

async function criar() {
  if (criando.value) return
  criando.value = true
  try {
    const convite = await criarConviteFirebase(novo.value)
    convites.value = [convite, ...convites.value]
    recemCriado.value = convite
    novo.value = { ...novo.value, nota: '' }
  } catch (erro) {
    ui.avisar(`Não foi possível criar o convite (${erro?.message || erro})`)
  } finally {
    criando.value = false
  }
}

async function alternarAtivo(convite) {
  const ativo = !convite.ativo
  try {
    await alterarAtivoConviteFirebase(convite.codigo, ativo)
    convites.value = convites.value.map((c) => (c.codigo === convite.codigo ? { ...c, ativo } : c))
  } catch (erro) {
    ui.avisar(`Não foi possível alterar o convite (${erro?.message || erro})`)
  }
}

/*
 * Link de convite. Com "Abrir na página" preenchido (link ou caminho do app, ex.: a página
 * de um dublador), depois de entrar a pessoa cai direto lá (?volta=…).
 */
const paginaDestino = ref('')
const caminhoDestino = computed(() => {
  const texto = paginaDestino.value.trim()
  if (!texto) return ''
  try {
    const url = new URL(texto, window.location.origin)
    // aceita link do endereço atual, do oficial ou do antigo
    if (url.origin !== window.location.origin && !ehProducao(url.hostname)) return ''
    return url.pathname + url.search
  } catch { return '' }
})
// o link vai para o endereço oficial, mesmo gerado no antigo (utils/dominio.js)
const linkDo = (codigo) => linkDoConvite(codigo, { volta: caminhoDestino.value })
async function copiar(texto, rotulo) {
  try {
    await navigator.clipboard.writeText(texto)
    ui.avisar(`${rotulo} copiado ✓`)
  } catch {
    ui.avisar('Não foi possível copiar. Selecione e copie manualmente.')
  }
}

const situacao = (c) => situacaoDoConvite(c)
const ROTULOS = { ativo: 'ativo', esgotado: 'esgotado', expirado: 'expirado', desativado: 'desativado' }
const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '')
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Novo convite</h2>
      <p class="texto">
        Quem usar o código na tela de entrada ganha acesso ao app. O código é validado no servidor;
        depois de esgotado, expirado ou desativado, não libera mais ninguém (quem já entrou continua).
      </p>
      <div class="campos">
        <label>
          <span>Pessoas</span>
          <input v-model.number="novo.limite" type="number" min="1" max="100" />
        </label>
        <label>
          <span>Validade</span>
          <select v-model.number="novo.validadeDias">
            <option v-for="v in VALIDADES" :key="v.dias" :value="v.dias">{{ v.rotulo }}</option>
          </select>
        </label>
        <label>
          <span>Canal</span>
          <input v-model="novo.canal" type="text" maxlength="40" list="canais-convite" placeholder="instagram" />
          <datalist id="canais-convite">
            <option v-for="c in canaisSugeridos" :key="c" :value="c" />
          </datalist>
        </label>
        <label class="nota">
          <span>Para quem (opcional)</span>
          <input v-model="novo.nota" type="text" maxlength="120" placeholder="Ex.: Ana, grupo de dublagem" />
        </label>
        <label class="nota pagina">
          <span>Abrir na página (opcional)</span>
          <input v-model="paginaDestino" type="text" placeholder="Cole o link da página (ex.: a do dublador)" />
          <small v-if="paginaDestino && !caminhoDestino" class="aviso-link">Use um link do próprio Must Watch.</small>
        </label>
      </div>
      <div class="acoes">
        <button class="btn-principal" type="button" :disabled="criando" @click="criar">
          {{ criando ? 'Gerando…' : 'Gerar código' }}
        </button>
      </div>

      <div v-if="recemCriado" class="recem">
        <strong>{{ recemCriado.codigo }}</strong>
        <div class="recem-acoes">
          <button class="btn-secundario" type="button" @click="copiar(recemCriado.codigo, 'Código')">Copiar código</button>
          <button class="btn-secundario" type="button" @click="copiar(linkDo(recemCriado.codigo), 'Link')">Copiar link</button>
          <RouterLink class="btn-secundario" :to="{ name: 'divulgacao', query: { modelo: 'convite', convite: recemCriado.codigo, para: recemCriado.nota } }">Cartão com QR</RouterLink>
        </div>
      </div>
    </section>

    <ResumoPorCanal :convites="convites" />

    <section class="cartao">
      <h2>Códigos</h2>
      <p v-if="carregando" class="texto">Carregando…</p>
      <p v-else-if="!convites.length" class="texto">Nenhum convite ainda.</p>
      <ul v-else class="registro">
        <li v-for="c in convites" :key="c.codigo" :class="situacao(c)">
          <span class="selo">{{ ROTULOS[situacao(c)] }}</span>
          <span class="pagina">
            <strong>{{ c.codigo }}</strong>
            <small> · {{ c.usos }}/{{ c.limite }} {{ c.limite === 1 ? 'uso' : 'usos' }}</small>
            <small v-if="c.expiraEm"> · até {{ data(c.expiraEm) }}</small>
            <small v-if="c.canal"> · {{ c.canal }}</small>
            <small v-if="c.nota"> · {{ c.nota }}</small>
          </span>
          <span class="linha-acoes">
            <button class="link" type="button" title="Copiar link de convite" @click="copiar(linkDo(c.codigo), 'Link')">link</button>
            <RouterLink v-if="situacao(c) === 'ativo'" class="link" title="Cartão de convite com QR (Divulgação)" :to="{ name: 'divulgacao', query: { modelo: 'convite', convite: c.codigo } }">cartão</RouterLink>
            <button class="link" type="button" @click="alternarAtivo(c)">{{ c.ativo ? 'desativar' : 'reativar' }}</button>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.campos { display: grid; grid-template-columns: 110px 150px 160px minmax(0, 1fr); gap: 8px; }
@media (max-width: 760px) { .campos { grid-template-columns: 1fr 1fr; } .campos .nota { grid-column: 1 / -1; } }
.campos label { display: grid; gap: 8px; min-width: 0; }
.campos .pagina { grid-column: 1 / -1; }
.campos span { color: var(--muted); font-family: var(--ui); font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.campos input, .campos select {
  width: 100%; min-width: 0; min-height: 40px; padding: 0 16px; border-radius: 12px; border: 1px solid rgba(244, 237, 224, 0.14);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.campos select option { background: var(--ink-2); }
.campos input:focus, .campos select:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.recem {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
  margin-top: 16px; padding: 16px; border-radius: 14px; border: 1px dashed rgba(var(--gold-rgb), 0.5); background: rgba(var(--gold-rgb), 0.06);
}
.recem strong { font-family: var(--ui); font-size: 20px; letter-spacing: 0.12em; color: var(--gold); }
.recem-acoes { display: flex; gap: 8px; flex-wrap: wrap; }
.ativo .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
.desativado, .expirado, .esgotado { opacity: 0.7; }
.pagina strong { font-family: var(--ui); letter-spacing: 0.08em; }
.linha-acoes { display: flex; gap: 8px; }
.btn-secundario { display: inline-flex; align-items: center; text-decoration: none; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 11.5px; text-decoration: underline; cursor: pointer; }
.aviso-link { color: #d98a78; font-size: 11px; }
</style>
