/*
 * O PAPEL de um dublador na obra: o personagem que ELE fez, quando é outro que não o do ator
 * original da linha. Ex.: em One Piece, a seiyū do Zoro (Kazuya Nakai) também faz o Saldeath —
 * o Ricardo Teles entra no ator Kazuya Nakai com papel "Saldeath"; o Glauco Marques (o Zoro) não
 * tem papel (vale o personagem do ator).
 *
 * Gravado em cada dublador: atores[atorId].lista[i].papel (utils/gravacoesDublagem.js). Antes
 * disso a importação anotava "como Saldeath" na observação; os dois formatos são lidos, e a próxima
 * gravação da obra passa o antigo para o campo (separarPapel).
 * O papel vale no cartão da obra, na aba "Por dublador", no modal de dubladores e no índice do
 * dublador (a página dele mostra "Saldeath em One Piece", não "Roronoa Zoro").
 * Testes em tests/papel-dublador.test.mjs.
 */

const COMO = /(?:^|;\s*)como\s+([^;]+)/i

/* "como Saldeath" (formato antigo, na observação) → 'Saldeath'; sem → '' */
export const papelDaObservacao = (observacao) => (String(observacao || '').match(COMO)?.[1] || '').trim()

/* o papel do dublador: o campo, ou o "como X" antigo da observação → '' quando faz o personagem do ator */
export const papelDe = (d) => String(d?.papel || '').trim() || papelDaObservacao(d?.observacao)

/*
 * Papel e observação arrumados para gravar: o "como X" sai da observação e vira o papel; a
 * observação que só repetia o papel ("Saldeath", de importações antigas) some.
 * → { papel: string | null, observacao: string | null }
 */
export function separarPapel({ papel, observacao } = {}) {
  const notas = String(observacao || '').split(/;\s*/).map((n) => n.trim()).filter(Boolean)
  const doTexto = notas.map((n) => (n.match(/^como\s+(.+)$/i) || [])[1]).find(Boolean) || ''
  const final = (String(papel || '').trim() || doTexto.trim()).slice(0, 80) || null
  const resto = notas.filter((n) => !/^como\s/i.test(n) && n !== final)
  return { papel: final, observacao: resto.join('; ').slice(0, 80) || null }
}

/*
 * A foto do personagem que o dublador fez (coluna "Imagens" da tabela da wiki): o endereço da
 * própria wiki (static.wikia.nocookie.net) ou a nossa cópia dela no Storage (personagens/…, feita
 * por scripts/copiarFotosWiki.cjs — o navegador bloqueia a imagem direto da wiki), em https, até
 * 300 caracteres. → url ou null
 */
const IMAGEM_PERSONAGEM = /^https:\/\/(?:static\.wikia\.nocookie\.net\/|firebasestorage\.googleapis\.com\/v0\/b\/[a-z0-9.-]{1,80}\/o\/personagens%2F)[^\s]{1,200}$/
export function imagemDoPapel(url) {
  const texto = String(url || '').trim()
  return texto.length <= 300 && IMAGEM_PERSONAGEM.test(texto) ? texto : null
}

/* o personagem que este dublador fez: o papel dele ou, sem, o do ator original */
export const personagemDoDublador = (d, personagemDoAtor = '') => papelDe(d) || personagemDoAtor || ''
