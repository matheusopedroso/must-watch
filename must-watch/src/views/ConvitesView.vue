<script setup>
/*
 * Convites do beta fechado (admin): gerar códigos, copiar o link e desativar.
 * Lê a coleção convites/ uma vez ao abrir (é pequena e só o admin acessa);
 * criar/desativar atualiza a lista local, sem ler de novo.
 */
import { computed, onMounted, ref } from 'vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { alterarAtivoConviteFirebase, criarConviteFirebase, listarConvitesFirebase } from '@/services/firebase'

const conta = useContaStore()
const ui = useUiStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

const VALIDADES = [
  { dias: 7, rotulo: '7 dias' },
  { dias: 30, rotulo: '30 dias' },
  { dias: 90, rotulo: '90 dias' },
  { dias: 0, rotulo: 'Sem validade' },
]

const convites = ref([])
const carregando = ref(false)
const criando = ref(false)
const novo = ref({ limite: 1, validadeDias: 30, nota: '' })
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
onMounted(() => { if (ehAdmin.value) void carregar() })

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

const linkDo = (codigo) => `${window.location.origin}/entrar?convite=${codigo}`
async function copiar(texto, rotulo) {
  try {
    await navigator.clipboard.writeText(texto)
    ui.avisar(`${rotulo} copiado ✓`)
  } catch {
    ui.avisar('Não foi possível copiar. Selecione e copie manualmente.')
  }
}

// ativo | esgotado | expirado | desativado
function situacao(c) {
  if (!c.ativo) return 'desativado'
  if (c.expiraEm && Date.now() > c.expiraEm) return 'expirado'
  if (c.usos >= c.limite) return 'esgotado'
  return 'ativo'
}
const ROTULOS = { ativo: 'ativo', esgotado: 'esgotado', expirado: 'expirado', desativado: 'desativado' }
const data = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '')
</script>

<template>
  <CabecalhoTela titulo="Convites" subtitulo="acesso ao beta fechado" />

  <div class="lote">
    <p v-if="!ehAdmin" class="aviso-admin">Esta ferramenta é só para administradores.</p>

    <template v-else>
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
          <label class="nota">
            <span>Para quem (opcional)</span>
            <input v-model="novo.nota" type="text" maxlength="120" placeholder="Ex.: Ana, grupo de dublagem" />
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
          </div>
        </div>
      </section>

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
              <small v-if="c.nota"> · {{ c.nota }}</small>
            </span>
            <span class="linha-acoes">
              <button class="link" type="button" title="Copiar link de convite" @click="copiar(linkDo(c.codigo), 'Link')">link</button>
              <button class="link" type="button" @click="alternarAtivo(c)">{{ c.ativo ? 'desativar' : 'reativar' }}</button>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.lote { width: min(900px, calc(100% - 32px)); margin: 0 auto 40px; display: grid; gap: 16px; }
.aviso-admin { color: var(--muted); text-align: center; margin-top: 40px; }
.cartao { padding: 18px; border-radius: 18px; background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08); }
.cartao h2 { margin: 0 0 8px; font-family: var(--display); font-size: 1.3rem; }
.texto { margin: 0 0 14px; color: var(--muted); font-size: 12.5px; line-height: 1.6; }
.campos { display: grid; grid-template-columns: 110px 150px minmax(0, 1fr); gap: 10px; }
@media (max-width: 560px) { .campos { grid-template-columns: 1fr 1fr; } .campos .nota { grid-column: 1 / -1; } }
.campos label { display: grid; gap: 6px; }
.campos span { color: var(--muted); font-family: var(--ui); font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.campos input, .campos select {
  min-height: 40px; padding: 0 12px; border-radius: 12px; border: 1px solid rgba(244, 237, 224, 0.14);
  background: rgba(244, 237, 224, 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.campos select option { background: var(--ink-2); }
.campos input:focus, .campos select:focus { border-color: rgba(232, 184, 75, 0.5); }
.acoes { display: flex; gap: 8px; margin-top: 14px; }
.btn-principal, .btn-secundario {
  min-height: 40px; padding: 0 18px; border-radius: 999px; cursor: pointer;
  font-family: var(--ui); font-weight: 700; font-size: 11.5px; letter-spacing: 0.08em; text-transform: uppercase;
}
.btn-principal { border: 0; background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803; }
.btn-secundario { border: 1px solid rgba(244, 237, 224, 0.2); background: none; color: var(--cream); }
button:disabled { opacity: 0.5; }
.recem {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 14px; padding: 14px; border-radius: 14px; border: 1px dashed rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.06);
}
.recem strong { font-family: var(--ui); font-size: 20px; letter-spacing: 0.12em; color: var(--gold); }
.recem-acoes { display: flex; gap: 8px; flex-wrap: wrap; }
.registro { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.registro li {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding: 8px 10px; border-radius: 10px; background: rgba(244, 237, 224, 0.03); font-size: 12.5px;
}
.selo {
  padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  color: var(--muted); font-size: 10px; font-weight: 700; white-space: nowrap;
}
.ativo .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
.desativado, .expirado, .esgotado { opacity: 0.7; }
.pagina { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pagina strong { font-family: var(--ui); letter-spacing: 0.08em; }
.pagina small { color: var(--muted); }
.linha-acoes { display: flex; gap: 10px; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 11.5px; text-decoration: underline; cursor: pointer; }
</style>
