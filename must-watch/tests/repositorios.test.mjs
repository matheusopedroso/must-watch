/*
 * A camada de dados (src/repositorios/README.md): o app só fala com o banco por src/repositorios/.
 * Quem importar services/firebase/<área> direto (fora de services/firebase/ e de src/repositorios/)
 * quebra o teste — e a troca de banco daquela área deixaria de ser só um arquivo. Área nova também
 * entra por aqui: cria o repositório dela.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// todas as áreas já passam por src/repositorios/. A única exceção é services/firebase/base.js: o
// login (Firebase Auth, que fica em qualquer cenário) e a chamada das Cloud Functions
const EXCECOES = ['base']

function arquivos(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho)
    return /\.(js|vue)$/.test(nome) ? [caminho] : []
  })
}

test('o app só fala com o banco por src/repositorios/ (fora o login e as funções, em base.js)', () => {
  const fora = arquivos('src').filter((p) => !/^src[\\/](services[\\/]firebase|repositorios)[\\/]/.test(p))
  const quebras = []
  for (const p of fora) {
    const texto = readFileSync(p, 'utf8')
    for (const m of texto.matchAll(/['"](?:@\/|\.{1,2}\/)(?:services\/)?firebase\/([\w/]+?)(?:\.js)?['"]/g)) {
      const area = m[1].split('/')[0]
      if (!EXCECOES.includes(area)) quebras.push(`${p} → services/firebase/${m[1]}`)
    }
  }
  assert.deepEqual(quebras, [])
})

test('src/repositorios/ só reexporta: nada do Firestore dentro dele', () => {
  for (const p of arquivos('src/repositorios')) {
    const texto = readFileSync(p, 'utf8')
    assert.doesNotMatch(texto, /from 'firebase\/|import\('firebase\//, `${p} importa o SDK do Firebase`)
    assert.doesNotMatch(texto, /\b(doc|collection|getDoc|setDoc|Timestamp)\(/, `${p} usa o Firestore direto`)
  }
})
