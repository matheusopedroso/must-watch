/*
 * Corpus de importação: o que cada página real do corpus vira na prévia (só regra: ler + casar com o
 * elenco). O teste (tests/corpus-importacao.test.mjs) e o script que atualiza o esperado
 * (scripts/corpusImportacao.mjs --atualizar) chamam ESTA função — o mesmo cálculo dos dois lados.
 *
 * Arquivos de um caso (tests/corpus/):
 *   casos.json            [{ id, chave, origem: 'wiki'|'anilist'|'dublanet'|'ficha', pagina?, anilist?, descricao }]
 *   fontes/{id}.txt       o wikitexto ou a ficha; fontes/{id}.json: os personagens do AniList (compactos);
 *                         fontes/{id}.html: a página do tópico do DubLanet (a versão simplificada, como a borda guarda)
 *   elencos/{id}.json     { tipo, temporadas: [n], elenco: [{ id, nome, personagem }], outrosNomes: { id: [nomes] } }
 *   esperado/{id}.json    o resumo abaixo
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { lerECasar } from '@/utils/lerECasar'
import { fichaDosPersonagens } from '@/utils/fichaAnilist'
import { fichaDoArquivoDublanet } from '@/utils/fichaDublanet'

export const PASTA = import.meta.dirname
const ler = (...p) => readFileSync(join(PASTA, ...p), 'utf8')
export const lerJson = (...p) => JSON.parse(ler(...p))

export const casos = () => lerJson('casos.json')

/* os personagens do AniList guardados → o formato que fichaDosPersonagens recebe */
export const edgesDoCorpus = (lista) => lista.map((e) => ({
  role: e.r,
  node: { name: { full: e.c } },
  voiceActors: (e.pt || []).map((v) => ({ name: { full: v.n }, homeTown: v.h || null, description: v.d || null })),
  japones: e.jp ? { name: { full: e.jp } } : null,
}))

/* o texto que a importação lê, para a origem do caso */
export function textoDoCaso(caso) {
  if (caso.origem === 'anilist') return fichaDosPersonagens(edgesDoCorpus(lerJson('fontes', `${caso.id}.json`))).texto
  if (caso.origem === 'dublanet') return fichaDoArquivoDublanet(ler('fontes', `${caso.id}.html`)).ficha
  return ler('fontes', `${caso.id}.txt`)
}

// um dublador em uma linha legível no diff: "Nome [papel] (t1,2) {estúdio} <v2>"
const dublador = (d) => [
  d.nome,
  d.papel ? `[${d.papel}]` : '',
  d.temporadas?.length ? `(t${d.temporadas.join(',')})` : '',
  d.estudio ? `{${d.estudio}}` : '',
  d.versoes?.length ? `<${d.versoes.join(',')}>` : '',
].filter(Boolean).join(' ')

export async function resultadoDoCaso(caso) {
  const e = lerJson('elencos', `${caso.id}.json`)
  const midia = {
    tipo: e.tipo,
    temporadasDetalhes: (e.temporadas || []).map((numero) => ({ numero })),
    elenco: e.elenco.map((p) => ({ ...p })), // cópia: completarNomesDoElenco escreve outrosNomes
  }
  const buscarOutrosNomes = async (id) => e.outrosNomes?.[id] || []
  const r = await lerECasar(textoDoCaso(caso), midia, { origem: caso.origem === 'wiki' ? 'ficha' : caso.origem, buscarOutrosNomes })
  const porComo = {}
  const itens = r.lido.linhas.map((l, i) => {
    const c = r.casamentos[i]
    const como = c.ator ? (c.jeito ? `${c.como}/${c.jeito}` : c.como) : 'sem-ator'
    porComo[como] = (porComo[como] || 0) + 1
    return `${l.original}${l.personagem ? ` (${l.personagem})` : ''} → ${c.ator ? `${c.ator.nome} #${c.ator.id}` : '—'} · ${como} · ${l.dubladores.map(dublador).join(' / ')}`
  })
  return {
    origem: r.origem,
    linhas: r.lido.linhas.length,
    porComo: Object.fromEntries(Object.entries(porComo).sort()),
    estudios: r.lido.estudios || [],
    porIdentificar: (r.lido.porIdentificar || []).map((l) => l.original),
    adicionais: (r.lido.adicionais || []).length,
    itens,
  }
}
