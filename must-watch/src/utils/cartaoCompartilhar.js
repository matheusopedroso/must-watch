/*
 * O cartão de compartilhar: a imagem que a pessoa posta depois de ver um episódio.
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

/*
 * O cartão tem a MESMA forma para episódio e para filme, e são só três textos em cima da cena:
 *
 *   selo    a etiqueta no alto: o nome da série, ou o gênero do filme
 *   linha   a linha pequena e colorida: "T01 · E03", ou "2014 · 2h 49min"
 *   titulo  o grande: o nome do episódio, ou o nome do filme
 *
 * Fazer os dois caberem na mesma forma é o que evita um segundo desenho inteiro só para
 * filmes — o desenho não precisa nem saber de qual dos dois se trata.
 *
 * Campo sem dado sai como null e o desenho não reserva espaço para ele: um cartão sem nota,
 * sem tags e sem dublador ainda é um cartão válido.
 */
function cartaoComum({ selo, linha, titulo, cena, avaliacao, dublagem, perfil, cor }) {
  const nomeDaPessoa = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return {
    selo: String(selo || '').trim() || null,
    linha: String(linha || '').trim() || null,
    titulo: String(titulo || '').trim() || null,
    cena: cena || null,
    nota: notaDoCartao(avaliacao),
    tags: tagsDoCartao(avaliacao?.tags),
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
    selo: serie?.nome || serie?.name,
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
