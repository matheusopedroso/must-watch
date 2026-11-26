/*
 * Quantas leituras e gravações do Firestore ESTE navegador fez hoje (no "dia" da franquia grátis,
 * utils/franquiaDiaria.js: 50 mil leituras e 20 mil gravações, renovam às 4h/5h em Brasília).
 * services/firebase/base.js envolve o firestore/lite com envolverComContagem: toda leitura e
 * gravação do app passa por aqui, sem cada ferramenta precisar anotar nada. As ferramentas
 * automáticas do admin mostram o uso (components/admin/UsoDoDia.vue).
 * Regras da contagem (as da cobrança): getDoc = 1; getDocs = 1 por documento (vazia = 1);
 * getCount = 1 a cada mil; set/update/delete/add = 1; lote e transação = 1 por operação.
 * Fica no localStorage: contar não lê nem grava nada no banco.
 */
import { ref } from 'vue'
import { diaDaFranquia } from '@/utils/franquiaDiaria'

const CHAVE = 'mustwatch:firestore-do-dia'

function ler() {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || 'null')
    if (v && v.dia === diaDaFranquia()) return { dia: v.dia, leituras: Number(v.leituras) || 0, gravacoes: Number(v.gravacoes) || 0 }
  } catch { /* sem localStorage: conta só nesta aba */ }
  return { dia: diaDaFranquia(), leituras: 0, gravacoes: 0 }
}

/* o uso de hoje, reativo (a tela atualiza sozinha) */
export const usoDoDia = ref(ler())

export function anotarUso({ leituras = 0, gravacoes = 0 } = {}) {
  if (!leituras && !gravacoes) return
  const base = usoDoDia.value.dia === diaDaFranquia() ? usoDoDia.value : ler()
  const novo = { dia: base.dia, leituras: base.leituras + leituras, gravacoes: base.gravacoes + gravacoes }
  usoDoDia.value = novo
  try { localStorage.setItem(CHAVE, JSON.stringify(novo)) } catch { /* só não guarda */ }
}

/* outra aba do mesmo navegador gravou: junta (as duas contam no mesmo dia) */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === CHAVE) usoDoDia.value = ler() })
}

/*
 * O portão antes de cada gravação (services/portaoDeGravacao.js, ligado só para o admin em stores/conta.js):
 * perto do limite grátis do dia, pergunta antes. Recusou: a gravação não sai (erro code 'mw/cota').
 */
let portao = null
export function definirPortaoDeGravacao(fn) { portao = typeof fn === 'function' ? fn : null }
const caminhoDe = (ref) => (ref && typeof ref.path === 'string' ? ref.path : '')
// caminhos: os documentos que vão ser gravados ([] = não se sabe ainda, como na transação)
async function passarPeloPortao(caminhos) {
  if (!portao) return
  if (!(await portao({ caminhos }))) {
    throw Object.assign(new Error('Gravação cancelada: perto do limite grátis do dia'), { code: 'mw/cota' })
  }
}

/* o lote / a transação com a contagem das operações */
function contarOperacoes(alvo, conta) {
  for (const m of ['set', 'update', 'delete']) {
    const original = alvo[m].bind(alvo)
    alvo[m] = (...a) => { conta.gravacoes++; conta.caminhos?.push(caminhoDe(a[0])); original(...a); return alvo }
  }
  return alvo
}

export function envolverComContagem(fs) {
  const c = { ...fs }
  const depois = (promessa, quanto) => promessa.then((r) => { anotarUso(quanto(r)); return r })
  c.getDoc = (...a) => depois(fs.getDoc(...a), () => ({ leituras: 1 }))
  c.getDocs = (...a) => depois(fs.getDocs(...a), (r) => ({ leituras: Math.max(1, r?.size || 0) }))
  if (fs.getCount) c.getCount = (...a) => depois(fs.getCount(...a), (r) => ({ leituras: Math.max(1, Math.ceil((r?.data?.()?.count || 0) / 1000)) }))
  for (const m of ['setDoc', 'updateDoc', 'deleteDoc', 'addDoc']) {
    if (fs[m]) c[m] = async (...a) => { await passarPeloPortao([caminhoDe(a[0])]); return depois(fs[m](...a), () => ({ gravacoes: 1 })) }
  }
  c.writeBatch = (...a) => {
    const lote = fs.writeBatch(...a)
    const conta = { gravacoes: 0, caminhos: [] }
    const commit = lote.commit.bind(lote)
    contarOperacoes(lote, conta)
    lote.commit = async () => {
      if (conta.gravacoes) await passarPeloPortao(conta.caminhos)
      return depois(commit(), () => ({ gravacoes: conta.gravacoes }))
    }
    return lote
  }
  c.runTransaction = async (db, fn, ...resto) => {
    await passarPeloPortao([])
    const conta = { leituras: 0, gravacoes: 0 }
    return depois(fs.runTransaction(db, (t) => {
      // tentou de novo (conflito): conta a última tentativa
      conta.leituras = 0
      conta.gravacoes = 0
      const get = t.get.bind(t)
      t.get = (...a) => { conta.leituras++; return get(...a) }
      return fn(contarOperacoes(t, conta))
    }, ...resto), () => conta)
  }
  return c
}
