/*
 * Obras estragadas pela importação que trocava a ficha (corrigida em 27/10): uma 2ª versão
 * importada (ficha colada, outro estúdio) substituía a da wiki, e os dubladores da wiki ficaram
 * apontando para a versão do estúdio novo.
 *
 * Sinal: o dublador tem um estúdio só, a ficha cita estúdios e o dele não está em nenhuma versão.
 * Conserto: o estúdio dele volta como versão própria (id novo; os gravados não mudam) e esses
 * dubladores passam a apontar para ela. Direção e tradução da versão voltam pelo "Puxar da wiki"
 * do editor da ficha, que soma por estúdio (utils/fichaDublagem.js → juntarFichas).
 *
 * Quem usa: a rotina de domingo (functions/estudiosVersoes.js, lista em indices/versoesPendentes,
 * sem leitura a mais) e o botão "Consertar" da Auditoria (stores/dublagens.js → consertarVersoes).
 * Testes em tests/versoes-trocadas.test.mjs.
 */
import { MAX_VERSOES, normalizarFicha } from '@/utils/fichaDublagem'
import { chaveEstudio } from '@/utils/versoesDublagem'

/* "MGE Studios / Rio Art (6ª Temporada)" → ['mge studios', 'rio art'] */
const estudiosDaVersao = (v) => String(v?.estudio || '').split(/\s*\/\s*|\s*,\s*|\s+e\s+/).map(chaveEstudio).filter(Boolean)

/* o estúdio do dublador quando é um só (dividido entre estúdios não entra na conta) */
function estudioDe(d) {
  if (Array.isArray(d?.estudios) && d.estudios.length > 1) return null
  const nome = String(d?.estudio || '').split(/\s+-\s+/)[0].trim()
  return chaveEstudio(nome) ? { chave: chaveEstudio(nome), nome } : null
}

/* "delart" e "delart rio", "herbert richers" e "herbert richers s a": o mesmo estúdio escrito diferente */
const temNaFicha = (naFicha, chave) => [...naFicha].some((k) => k === chave || k.startsWith(`${chave} `) || chave.startsWith(`${k} `))

const listas = (atores = {}) => Object.entries(atores || {})
  .map(([atorId, valor]) => [atorId, Array.isArray(valor?.lista) ? valor.lista : []])

/* → [{ estudio, vozes }] os estúdios dos dubladores que faltam na ficha (vazio = obra sã) */
export function versoesTrocadas(atores = {}, ficha = null) {
  const versoes = normalizarFicha(ficha).versoes
  const naFicha = new Set(versoes.flatMap(estudiosDaVersao))
  if (!naFicha.size) return [] // ficha sem estúdio: o dublador cai na versão pelo que tiver
  const faltando = new Map()
  for (const [, lista] of listas(atores)) {
    for (const d of lista) {
      const e = estudioDe(d)
      if (!e || temNaFicha(naFicha, e.chave)) continue
      const atual = faltando.get(e.chave) || { estudio: e.nome, vozes: 0 }
      atual.vozes++
      faltando.set(e.chave, atual)
    }
  }
  return [...faltando.values()]
}

/*
 * → { ficha, atores: { [atorId]: lista } (só os que mudaram), estudios: [nomes], vozes } ou null
 * Versões no limite (MAX_VERSOES): o estúdio que não cabe fica de fora.
 */
export function consertarVersoes(atores = {}, ficha = null) {
  const faltando = versoesTrocadas(atores, ficha)
  if (!faltando.length) return null
  const gravadas = normalizarFicha(ficha).versoes
  const espaco = Math.max(0, MAX_VERSOES - gravadas.length)
  const entram = faltando.slice(0, espaco)
  if (!entram.length) return null
  const final = normalizarFicha({ versoes: [...gravadas, ...entram.map((f) => ({ estudio: f.estudio }))] }).versoes
  const idDe = new Map(entram.map((f, i) => [chaveEstudio(f.estudio), final[gravadas.length + i].id]))
  const mudados = {}
  let vozes = 0
  for (const [atorId, lista] of listas(atores)) {
    let mudou = false
    const nova = lista.map((d) => {
      const id = idDe.get(estudioDe(d)?.chave)
      if (!id) return d
      mudou = true
      vozes++
      return { ...d, versoes: [id] }
    })
    if (mudou) mudados[atorId] = nova
  }
  return { ficha: { versoes: final }, atores: mudados, estudios: entram.map((f) => f.estudio), vozes }
}
