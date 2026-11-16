/*
 * Trava: toda foto de pessoa (<FotoPessoa>) passa o id da pessoa (`pessoa-id`). Sem ele, a foto do
 * cadastro — a enviada pelo admin ou a da wiki, a única de quem não tem foto no TMDB — nunca aparece,
 * e a tela mostra só as iniciais. Isso aconteceu em vários lugares, um de cada vez; este teste
 * barra o próximo. A imagem que não é de um cadastro de pessoa (o rosto de um personagem, o espaço
 * vazio) declara isso com `sem-cadastro`. Regra: components/FotoPessoa.vue.
 *
 * Os desenhos em canvas (Divulgação: cartões, mosaicos, vídeos) não usam <FotoPessoa>: passam por
 * services/fotosDasVozes.js (comFotosFinais / fotoFinalDaVoz) ou por pessoas.fotoFinal com o
 * cadastro carregado antes (carregarVarios).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const RAIZ = join(import.meta.dirname, '..', 'src')
function arquivosVue(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivosVue(caminho)
    return nome.endsWith('.vue') ? [caminho] : []
  })
}

test('toda <FotoPessoa> passa pessoa-id (ou declara sem-cadastro)', () => {
  const faltando = []
  for (const arquivo of arquivosVue(RAIZ)) {
    const texto = readFileSync(arquivo, 'utf8')
    const modelo = texto.slice(texto.indexOf('<template>'))
    for (const m of modelo.matchAll(/<FotoPessoa\b[\s\S]*?\/?>/g)) {
      const tag = m[0]
      if (/pessoa-id|pessoaId|sem-cadastro/.test(tag)) continue
      const linha = texto.slice(0, texto.indexOf(tag)).split('\n').length
      faltando.push(`${relative(RAIZ, arquivo)}:${linha}  ${tag.replace(/\s+/g, ' ').slice(0, 100)}`)
    }
  }
  assert.deepEqual(faltando, [], `Foto de pessoa sem pessoa-id (a foto do cadastro não aparece):\n${faltando.join('\n')}`)
})

test('o CartaoPessoa repassa o id para a foto', () => {
  const cartao = readFileSync(join(RAIZ, 'components', 'CartaoPessoa.vue'), 'utf8')
  assert.match(cartao, /<FotoPessoa[^>]*:pessoa-id=/)
})
