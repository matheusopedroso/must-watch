/*
 * Jogo da voz (/jogo-da-voz, views/JogoVozView.vue): o pôster e o personagem aparecem, e a pessoa
 * adivinha quem dubla, entre 4 vozes. As vozes vêm das que ela segue e dos destaques da semana
 * (composables/useVozesDoJogo.js); as erradas são outras vozes do mesmo grupo.
 *
 * Rodada de 10 perguntas, cada uma com uma obra diferente, revezando as vozes para não repetir a
 * mesma em seguida. No fim, os acertos, a maior sequência e um cartão para compartilhar (no
 * desenho dos cartões de divulgação, services/cartaoDivulgacao.js).
 * O sorteio recebe a função de acaso (testável). Testes em tests/jogo-voz.test.mjs.
 */
import { DOMINIO } from '@/utils/dominio'

export const PERGUNTAS_POR_RODADA = 10
export const OPCOES = 4
export const CHAVE_RECORDE = 'mustwatch:jogo-voz-recorde'

/* embaralha (Fisher–Yates) sem mexer na lista original */
export function embaralhar(lista, acaso = Math.random) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(acaso() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

/*
 * As vozes que servem para o jogo: com nome e com obras que têm pôster e personagem, sem repetir
 * a mesma voz (seguida e destaque ao mesmo tempo) nem a mesma obra dentro de uma voz.
 *   [{ id, nome, foto, obras: [{ chave, titulo, poster, personagem }] }]
 */
export function vozesDoJogo(...grupos) {
  const porId = new Map()
  for (const v of grupos.flat()) {
    const id = String(v?.id ?? '')
    if (!id || !String(v?.nome || '').trim()) continue
    const atual = porId.get(id) || { id, nome: String(v.nome).trim(), foto: v.foto || null, obras: [] }
    const vistas = new Set(atual.obras.map((o) => o.chave))
    for (const o of v.obras || []) {
      const personagem = String(o?.personagem || '').trim()
      if (!o?.chave || !o.poster || !personagem || vistas.has(o.chave)) continue
      vistas.add(o.chave)
      atual.obras.push({ chave: String(o.chave), titulo: String(o.titulo || ''), poster: o.poster, personagem })
    }
    if (!atual.foto && v.foto) atual.foto = v.foto
    porId.set(id, atual)
  }
  return [...porId.values()].filter((v) => v.obras.length)
}

export const podeJogar = (vozes) => (vozes || []).length >= OPCOES

/*
 * A rodada: [{ obra, certa: { id, nome, foto }, opcoes: [{ id, nome }] }]. Reveza as vozes
 * (embaralhadas) e, em cada uma, uma obra que ainda não saiu. Menos perguntas se não houver obras.
 */
export function montarRodada(vozes, { total = PERGUNTAS_POR_RODADA, acaso = Math.random } = {}) {
  if (!podeJogar(vozes)) return []
  const fila = embaralhar(vozes, acaso).map((v) => ({ voz: v, obras: embaralhar(v.obras, acaso) }))
  const usadas = new Set()
  const rodada = []
  let semObra = 0
  for (let i = 0; rodada.length < total && semObra < fila.length; i++) {
    const vez = fila[i % fila.length]
    const obra = vez.obras.find((o) => !usadas.has(o.chave))
    if (!obra) { semObra++; continue }
    semObra = 0
    usadas.add(obra.chave)
    vez.obras = vez.obras.filter((o) => o !== obra)
    const outras = embaralhar(vozes.filter((v) => v.id !== vez.voz.id), acaso).slice(0, OPCOES - 1)
    rodada.push({
      obra,
      certa: { id: vez.voz.id, nome: vez.voz.nome, foto: vez.voz.foto },
      opcoes: embaralhar([vez.voz, ...outras], acaso).map((v) => ({ id: v.id, nome: v.nome })),
    })
  }
  return rodada
}

/* respostas: [true, false, …] → { acertos, total, sequencia } */
export function resultadoDaRodada(respostas = []) {
  let sequencia = 0
  let atual = 0
  for (const certa of respostas) {
    atual = certa ? atual + 1 : 0
    sequencia = Math.max(sequencia, atual)
  }
  return { acertos: respostas.filter(Boolean).length, total: respostas.length, sequencia }
}

/* uma frase para o resultado */
export function fraseDoResultado(acertos, total) {
  const p = total ? acertos / total : 0
  if (p === 1) return 'Ouvido de ouro: acertou todas!'
  if (p >= 0.8) return 'Quase perfeito. Você conhece as vozes.'
  if (p >= 0.5) return 'Bom ouvido! Dá para chegar lá.'
  if (p > 0) return 'Tem voz que engana, né? Tente de novo.'
  return 'Hoje não foi o dia. Que tal outra rodada?'
}

/*
 * O cartão do resultado, no formato que o desenho dos cartões de divulgação entende
 * (services/cartaoDivulgacao.js → desenharDivulgacao): o mosaico com os pôsteres da rodada e
 * os números (acertos e maior sequência).
 */
export function dadosDoCartaoDoJogo({ acertos = 0, total = 0, sequencia = 0, posteres = [], cor = '#e9b649' } = {}) {
  return {
    modelo: 'jogo',
    formato: 'feed',
    tamanho: { largura: 1080, altura: 1350 },
    cor,
    titulo: `Acertei ${acertos} de ${total} no Jogo da voz`,
    subtitulo: 'Quem dubla quem?',
    texto: fraseDoResultado(acertos, total),
    chamada: 'Jogue no Must Watch',
    dominio: DOMINIO,
    posteres: [...new Set(posteres.filter(Boolean))].slice(0, 20),
    recursos: [],
    numeros: [
      { valor: `${acertos}/${total}`, rotulo: 'ACERTOS' },
      { valor: String(sequencia), rotulo: 'MAIOR SEQUÊNCIA' },
    ],
    voz: null,
    obra: null,
    convite: null,
    lista: null,
    pagina: null,
  }
}
