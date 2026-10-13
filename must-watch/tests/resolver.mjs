/* Hook de resolução do Node para os testes (ver registrar.mjs) */
import { existsSync, statSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SRC = new URL('../src/', import.meta.url)
const STUBS = new URL('./stubs/', import.meta.url)

// "@/services/firebase" (os testes) e "@/services/firebase/<módulo>" (o app) viram o stub;
// o "./base.js" dos módulos do Firebase, o stub da base
const STUB = {
  '@/services/firebase': 'firebase.js',
  '@/utils/armazenamento': 'armazenamento.js', // puxa o cliente do TMDB, que precisa do Vite
}

// stores que puxam o app inteiro (conta → Trakt, acompanhamento…): nos testes, só o que as outras leem
const STUB_STORE = {
  'stores/conta.js': 'conta.js',
  'stores/config.js': 'config.js',
}
const trocarStore = (url) => {
  const rel = url.startsWith(SRC.href) ? url.slice(SRC.href.length) : ''
  return STUB_STORE[rel] ? new URL(STUB_STORE[rel], STUBS).href : url
}

function comExtensao(url) {
  const caminho = fileURLToPath(url)
  // só arquivos: "@/x" é o x.js, não uma pasta x/ ao lado dele
  for (const c of [caminho, `${caminho}.js`, `${caminho}/index.js`]) {
    if (existsSync(c) && statSync(c).isFile()) return pathToFileURL(c).href
  }
  return url.href
}

export async function resolve(especificador, contexto, proximo) {
  if (STUB[especificador]) return { url: new URL(STUB[especificador], STUBS).href, shortCircuit: true }
  // o app importa cada módulo do Firebase direto (sem barril); um teste ainda pode testar o módulo de verdade
  if (especificador.startsWith('@/services/firebase/') && contexto.parentURL?.startsWith(SRC.href)) {
    return { url: new URL(STUB['@/services/firebase'], STUBS).href, shortCircuit: true }
  }
  // ./base.js (firebase/*.js) e ../base.js (firebase/dublagens/*.js) viram o stub
  if ((especificador === './base.js' || especificador === '../base.js') && contexto.parentURL?.includes('/services/firebase/')) {
    return { url: new URL('firebase-base.js', STUBS).href, shortCircuit: true }
  }
  if (especificador.startsWith('@/')) {
    return { url: trocarStore(comExtensao(new URL(especificador.slice(2), SRC))), shortCircuit: true }
  }
  // "./config" dentro de src/ (as stores se importam assim, sem a extensão)
  if (especificador.startsWith('.') && contexto.parentURL?.startsWith(SRC.href) && !/\.\w+$/.test(especificador)) {
    return { url: trocarStore(comExtensao(new URL(especificador, contexto.parentURL))), shortCircuit: true }
  }
  return proximo(especificador, contexto)
}
