/*
 * Firebase — convites do beta fechado (convites/{codigo}).
 * O admin cria, lista e desativa pelo app (regras: só admin).
 * O resgate passa pela Cloud Function resgatarConvite, que valida o código
 * e grava a Custom Claim `testador` na conta.
 * `canal` (instagram, grupo…) é de onde o convite veio: o resumo por canal fica em Admin → Convites
 * (utils/listaEspera.js) e quem continua usando vem da função resumoDosConvites.
 */
import { chamarFuncaoFirebase, firebaseConfigurado, obterContextoFirestore } from './base.js'
import { slugCanal } from '@/utils/listaEspera'

// Sem letras/números que se confundem (0/O, 1/I/L)
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function gerarCodigoConvite() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const letras = [...bytes].map((b) => ALFABETO[b % ALFABETO.length]).join('')
  return `MW-${letras.slice(0, 4)}-${letras.slice(4)}`
}

const lerConvite = (id, dados = {}) => ({
  codigo: id,
  limite: Number(dados.limite || 1),
  usos: Number(dados.usos || 0),
  expiraEm: dados.expiraEm ? Number(dados.expiraEm) : null,
  ativo: dados.ativo !== false,
  nota: typeof dados.nota === 'string' ? dados.nota : '',
  canal: typeof dados.canal === 'string' ? dados.canal : '',
  criadoEm: Number(dados.criadoEm || 0),
})

export async function listarConvitesFirebase() {
  if (!firebaseConfigurado) return []
  const contexto = await obterContextoFirestore()
  if (!contexto) return []
  const { collection, getDocs } = contexto.firestore
  const snap = await getDocs(collection(contexto.db, 'convites'))
  return snap.docs.map((d) => lerConvite(d.id, d.data())).sort((a, b) => b.criadoEm - a.criadoEm)
}

// { limite, validadeDias (0 = sem validade), nota, canal } -> convite criado
export async function criarConviteFirebase({ limite = 1, validadeDias = 30, nota = '', canal = '' } = {}) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Sem conexão com o Firebase')
  const { doc, setDoc } = contexto.firestore
  const agora = Date.now()
  const dados = {
    limite: Math.min(Math.max(1, Math.round(Number(limite) || 1)), 100),
    usos: 0,
    usadoPor: {},
    expiraEm: Number(validadeDias) > 0 ? agora + Number(validadeDias) * 24 * 60 * 60 * 1000 : null,
    ativo: true,
    nota: String(nota || '').trim().slice(0, 120),
    canal: slugCanal(canal),
    criadoEm: agora,
  }
  const codigo = gerarCodigoConvite()
  await setDoc(doc(contexto.db, 'convites', codigo), dados)
  return lerConvite(codigo, dados)
}

/* Admin: um convite pelo código (null se não existir; undefined se não deu para conferir) */
export async function lerConviteFirebase(codigo) {
  if (!firebaseConfigurado || !codigo) return undefined
  const contexto = await obterContextoFirestore()
  if (!contexto) return undefined
  const { doc, getDoc } = contexto.firestore
  const snap = await getDoc(doc(contexto.db, 'convites', String(codigo)))
  return snap.exists() ? lerConvite(snap.id, snap.data()) : null
}

export async function alterarAtivoConviteFirebase(codigo, ativo) {
  const contexto = await obterContextoFirestore()
  if (!contexto) throw new Error('Sem conexão com o Firebase')
  const { doc, updateDoc } = contexto.firestore
  await updateDoc(doc(contexto.db, 'convites', String(codigo)), { ativo: Boolean(ativo) })
}

export async function resgatarConviteFirebase(codigo) {
  return chamarFuncaoFirebase('resgatarConvite', { codigo: String(codigo || '').trim() })
}

/* Admin: quem continua usando, por canal → { porCanal: { [canal]: { resgates, ativos7, voltaram } }, contas } */
export async function resumoDosConvitesFirebase() {
  return chamarFuncaoFirebase('resumoDosConvites', {})
}
