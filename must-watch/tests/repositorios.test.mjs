/*
 * A camada de dados (src/repositorios/README.md): as áreas já migradas só falam com o banco por
 * src/repositorios/. Quem importar services/firebase/<área> direto (fora de services/firebase/ e de
 * src/repositorios/) quebra o teste — e a troca de banco daquela área deixaria de ser só um arquivo.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const MIGRADAS = ['dublagens', 'pessoas', 'estudios', 'indices', 'usuario', 'avaliacoes', 'listasPublicas',
  'convites', 'listaEspera', 'sugestoes', 'relatos', 'remocoes', 'registroAdmin', 'auditoria', 'editores',
  'contatosDivulgacao', 'testadores', 'resumoAdmin', 'copiaSeguranca'] // services/firebase/<nome>(/…)

function arquivos(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho)
    return /\.(js|vue)$/.test(nome) ? [caminho] : []
  })
}

test('áreas migradas: o app usa src/repositorios/, não o Firestore direto', () => {
  const fora = arquivos('src').filter((p) => !/^src[\\/](services[\\/]firebase|repositorios)[\\/]/.test(p))
  const quebras = []
  for (const p of fora) {
    const texto = readFileSync(p, 'utf8')
    for (const area of MIGRADAS) {
      const uso = new RegExp(`['"](?:@/|\\.{1,2}/)(?:services/)?firebase/${area}(?:[/.'"])`)
      if (uso.test(texto)) quebras.push(`${p} → services/firebase/${area}`)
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
