/*
 * O cartão de compartilhar: a imagem que a pessoa posta depois de ver um episódio, um filme,
 * uma temporada ou de fechar uma série.
 *
 * Aqui mora só o que NÃO depende de navegador — o que entra no cartão e como o texto cabe —,
 * para dar para testar sem canvas. O desenho em si fica em services/cartaoImagem.js.
 *
 * O cartão é feito do que a PESSOA fez: a nota que ela deu, as palavras que ela escreveu, a
 * cor que ela escolheu no app. Pôster sozinho ninguém posta. E ele carrega a carta que só o
 * Must Watch tem na mão — o dublador do personagem —, que é o motivo de a imagem valer a pena
 * em vez de ser mais um card de série.
 *
 * Nada aqui consulta nada: a cena, a nota, as tags e a dublagem já estão na tela quando o
 * botão aparece.
 *
 * Testes em tests/cartao-compartilhar.test.mjs.
 */

/*
 * 1080×1350 (4:5). Começou em 9:16 de story e sobrava meia tela vazia embaixo: o conteúdo do
 * cartão — cena, nota, tags e dublador — ocupa pouco mais de 1200 px, e esticar para 1920 só
 * criava um vazio. O 4:5 é o maior formato que o feed aceita sem cortar e, no story, entra
 * centralizado com folga em cima e embaixo, que é onde a interface do app cobre mesmo.
 */
export const TAMANHOS = {
  cartao: { largura: 1080, altura: 1350 },
}

export const MAX_TAGS = 3

/* "T01 · E03" — com zero à esquerda, que é como as plataformas escrevem */
export function codigoDoEpisodio(temporada, numero) {
  const dois = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, '0')
  const t = Number(temporada)
  const e = Number(numero)
  if (!Number.isFinite(t) || !Number.isFinite(e) || t <= 0 || e <= 0) return ''
  return `T${dois(t)} · E${dois(e)}`
}

/* a nota da pessoa, só quando ela deu uma de verdade (0 é nota; null e undefined não são) */
export function notaDoCartao(avaliacao) {
  const nota = avaliacao?.nota
  return Number.isInteger(nota) && nota >= 0 && nota <= 10 ? nota : null
}

/* as palavras que ela escreveu, no máximo MAX_TAGS, sem repetir e sem vazio */
export function tagsDoCartao(tags, max = MAX_TAGS) {
  const vistas = new Set()
  return (Array.isArray(tags) ? tags : [])
    .map((t) => String(t || '').trim())
    .filter((t) => {
      if (!t) return false
      const k = t.toLocaleLowerCase('pt-BR')
      if (vistas.has(k)) return false
      vistas.add(k)
      return true
    })
    .slice(0, max)
}

/*
 * Quebra o texto em linhas que cabem em `largura`, usando a régua de quem chama (`medir`) —
 * é assim que isto fica testável: no navegador a régua é o canvas, no teste é uma função.
 * Passando de `maxLinhas`, a última termina em reticências. Palavra sozinha maior que a
 * largura é cortada no meio, senão ela estouraria o cartão sozinha.
 */
export function quebrarEmLinhas(texto, largura, medir, maxLinhas = 2) {
  const limpo = String(texto || '').replace(/\s+/g, ' ').trim()
  if (!limpo || !(largura > 0) || maxLinhas < 1) return []

  const linhas = []
  let atual = ''
  const empurrar = () => { if (atual) { linhas.push(atual); atual = '' } }

  for (const palavra of limpo.split(' ')) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra
    if (medir(tentativa) <= largura) { atual = tentativa; continue }
    empurrar()
    if (medir(palavra) <= largura) { atual = palavra; continue }
    // palavra única comprida demais: corta onde ainda cabe
    let pedaco = ''
    for (const letra of palavra) {
      if (medir(pedaco + letra) > largura) { linhas.push(pedaco); pedaco = letra } else pedaco += letra
    }
    atual = pedaco
  }
  empurrar()

  if (linhas.length <= maxLinhas) return linhas
  const cortadas = linhas.slice(0, maxLinhas)
  let ultima = cortadas[maxLinhas - 1]
  while (ultima && medir(`${ultima}…`) > largura) ultima = ultima.slice(0, -1).trimEnd()
  cortadas[maxLinhas - 1] = `${ultima}…`
  return cortadas
}

/* a média das notas que a PESSOA deu — é o que a temporada e a série têm no lugar de uma nota */
export function mediaDasNotas(notas) {
  const validas = (Array.isArray(notas) ? notas : []).filter((n) => Number.isInteger(n) && n >= 0 && n <= 10)
  if (!validas.length) return null
  const soma = validas.reduce((a, b) => a + b, 0)
  return { media: Math.round((soma / validas.length) * 10) / 10, quantos: validas.length }
}

/* "8,4" — vírgula, como o resto do app; inteiro não ganha decimal de enfeite */
export const textoDaMedia = (media) => (Number.isFinite(media)
  ? String(Number.isInteger(media) ? media : media.toFixed(1)).replace('.', ',')
  : '')

/*
 * As notas dos episódios de uma série (prefixo "serie:1399:s") ou de uma temporada
 * ("serie:1399:s2e"), lidas do que JÁ está no aparelho — as avaliações moram no
 * localStorage, então isto não custa nem uma leitura.
 */
export function notasDosEpisodios(avaliacoesPorChave, prefixo) {
  if (!prefixo) return []
  const notas = []
  for (const [chave, valor] of Object.entries(avaliacoesPorChave || {})) {
    if (!String(chave).startsWith(prefixo)) continue
    const nota = notaDoCartao(valor)
    if (nota !== null) notas.push(nota)
  }
  return notas
}

/* o progresso no que a pessoa está assistindo; sem nada lançado não há progresso a mostrar */
export function progressoDoCartao(progresso) {
  const lancados = Math.max(0, Math.trunc(Number(progresso?.lancados) || 0))
  if (!lancados) return null
  const vistos = Math.max(0, Math.min(Math.trunc(Number(progresso?.vistos) || 0), lancados))
  const pct = Math.round((vistos / lancados) * 100)
  return {
    vistos,
    lancados,
    pct,
    completo: vistos >= lancados,
    texto: `${vistos} de ${contagem(lancados, 'episódio', 'episódios')}`,
  }
}

const contagem = (n, um, muitos) => (n > 0 ? `${n} ${n === 1 ? um : muitos}` : '')
const nomeDaSerie = (serie) => serie?.titulo || serie?.nome || serie?.name || ''

/*
 * O cartão tem a MESMA forma para episódio, filme, temporada e série, e são só três textos
 * em cima da cena:
 *
 *   selo    a etiqueta no alto: o nome da série, ou o gênero
 *   linha   a linha pequena e colorida: "T01 · E03", "2014 · 2h 49min", "2015 · 10 episódios"
 *   titulo  o grande: o nome do episódio, do filme, da temporada ou da série
 *
 * Fazer todos caberem na mesma forma é o que evita um segundo desenho inteiro para cada
 * caso — o desenho não precisa nem saber de qual deles se trata.
 *
 * Abaixo da cena o cartão tem dois blocos, e cada um aceita uma de duas coisas:
 *   esquerda   a nota do episódio/filme, OU a média das notas dos episódios
 *   direita    as tags que a pessoa escreveu, OU o progresso na temporada/série
 *
 * Campo sem dado sai como null e o desenho não reserva espaço para ele: um cartão sem nota,
 * sem tags e sem dublador ainda é um cartão válido.
 */
function cartaoComum({ selo, linha, titulo, cena, avaliacao, notas, progresso, dublagem, perfil, cor }) {
  const nomeDaPessoa = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return {
    selo: String(selo || '').trim() || null,
    linha: String(linha || '').trim() || null,
    titulo: String(titulo || '').trim() || null,
    cena: cena || null,
    nota: notaDoCartao(avaliacao),
    tags: tagsDoCartao(avaliacao?.tags),
    media: mediaDasNotas(notas),
    progresso: progressoDoCartao(progresso),
    // a carta da casa: quem dublou o personagem principal
    dublador: dublagem?.dublador ? {
      nome: String(dublagem.dublador).trim(),
      foto: dublagem.foto || null,
      personagem: String(dublagem.personagem || '').trim() || null,
    } : null,
    pessoa: nomeDaPessoa || null,
    cor: cor || null,
  }
}

export function dadosDoEpisodio({
  serie = null, episodio = null, temporada = null, numero = null,
  avaliacao = null, dublagem = null, perfil = null, cor = null,
} = {}) {
  const numeroDoEpisodio = Number(numero)
  return cartaoComum({
    selo: nomeDaSerie(serie),
    linha: codigoDoEpisodio(temporada, numero),
    // episódio sem nome no TMDB acontece, e o cartão não pode ficar sem o texto grande
    titulo: episodio?.nome || (numeroDoEpisodio > 0 ? `Episódio ${numeroDoEpisodio}` : ''),
    cena: episodio?.imagem || serie?.fundo || serie?.backdrop_path || null,
    avaliacao, dublagem, perfil, cor,
  })
}

/*
 * O filme não tem temporada nem episódio, então a linha pequena vira ano e duração, e o selo
 * vira o gênero — o que o título do filme não diz sozinho.
 */
export function dadosDoFilme({ filme = null, avaliacao = null, dublagem = null, perfil = null, cor = null } = {}) {
  return cartaoComum({
    selo: filme?.generos?.[0] || (filme?.titulo ? 'Filme' : ''),
    linha: [filme?.ano, duracaoDoCartao(filme?.duracao)].filter(Boolean).join(' · '),
    titulo: filme?.titulo,
    cena: filme?.fundo || null,
    avaliacao, dublagem, perfil, cor,
  })
}

/*
 * A temporada e a série não se "assistem" num ponto: elas se percorrem. Então o cartão delas
 * não é sobre um veredito e sim sobre o caminho — no lugar da nota vai a MÉDIA das notas que a
 * pessoa deu aos episódios, e no lugar das tags vai o PROGRESSO.
 *
 * Quem olha o cartão vê "4ª temporada, 10 de 10, minha média 8,4" — que é uma coisa que só
 * quem acompanha de verdade tem para mostrar, e nenhum pôster diz.
 */
export function dadosDaTemporada({
  serie = null, temporada = null, numero = null, episodios = 0,
  progresso = null, notas = null, dublagem = null, perfil = null, cor = null,
} = {}) {
  const n = Number(numero)
  return cartaoComum({
    selo: nomeDaSerie(serie),
    linha: [temporada?.estreia?.slice(0, 4), contagem(Number(episodios) || 0, 'episódio', 'episódios')]
      .filter(Boolean).join(' · '),
    // temporada sem nome no TMDB acontece, e o cartão não pode ficar sem o texto grande
    titulo: temporada?.nome || (n > 0 ? `Temporada ${n}` : ''),
    cena: serie?.fundo || serie?.backdrop_path || null,
    notas, progresso, dublagem, perfil, cor,
  })
}

export function dadosDaSerie({
  serie = null, progresso = null, notas = null, dublagem = null, perfil = null, cor = null,
} = {}) {
  const titulo = nomeDaSerie(serie)
  return cartaoComum({
    selo: serie?.generos?.[0] || (titulo ? 'Série' : ''),
    linha: [serie?.ano, contagem(Number(serie?.temporadas) || 0, 'temporada', 'temporadas')]
      .filter(Boolean).join(' · '),
    titulo,
    cena: serie?.fundo || serie?.backdrop_path || null,
    notas, progresso, dublagem, perfil, cor,
  })
}

/* "2h 49min" / "48min" — a mesma forma da ficha do título */
export function duracaoDoCartao(minutos) {
  const total = Number(minutos || 0)
  if (!Number.isFinite(total) || total <= 0) return ''
  const horas = Math.floor(total / 60)
  const resto = total % 60
  if (!horas) return `${resto}min`
  return resto ? `${horas}h ${resto}min` : `${horas}h`
}

/* vale a pena oferecer o cartão? sem o texto grande não há o que postar */
export const temCartao = (dados) => Boolean(dados?.titulo && (dados?.selo || dados?.linha))

/* ─── as partes que as três telas do cartão repetiam (título, temporada, episódio) ─── */

/*
 * O nome do arquivo da imagem: "breaking-bad-t2e5", sem acento. As partes vazias somem; sem
 * nada, o nome do app.
 */
export function nomeDeArquivo(...partes) {
  const nome = partes.filter(Boolean).join(' ')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '') // "Dragão" → "dragao", "2ª" → "2a" (antes a letra sumia)
    .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return nome || 'must-watch'
}

/*
 * Os dubladores de um ator NESTA temporada: o dublador com temporadas marcadas só vale nelas.
 * Sem nenhum marcado para a temporada, ficam todos (melhor um nome do que nenhum).
 */
export function dubladoresDaTemporada(todos, numero) {
  const daTemporada = (todos || []).filter((d) => !d.temporadas?.length || d.temporadas.includes(numero))
  return daTemporada.length ? daTemporada : (todos || [])
}

/*
 * Quem aparece no cartão como dublador: o primeiro dublador conhecido entre os primeiros do
 * elenco — o protagonista, quase sempre.
 *   dubladoresDe(pessoa) → [{ nome, foto, … }]    fotoDe(dublador) → a foto a usar
 */
export function dublagemDoCartao(elenco, dubladoresDe, fotoDe = (d) => d.foto, max = 3) {
  for (const pessoa of (elenco || []).slice(0, max)) {
    const dub = dubladoresDe(pessoa)?.[0]
    if (dub?.nome) return { dublador: dub.nome, foto: fotoDe(dub), personagem: pessoa.personagem }
  }
  return null
}
