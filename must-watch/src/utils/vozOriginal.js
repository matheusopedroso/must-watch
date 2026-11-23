/*
 * A voz original brasileira: em obra brasileira, quem faz a voz de um boneco, animatrônico ou
 * animação (Quindim no Sítio do Picapau Amarelo, Rei Caxi em Abá e Sua Banda) não é dublador —
 * é a voz ORIGINAL. Esses papéis não estão nas dublagens cadastradas; vêm dos créditos do TMDB que a
 * página da pessoa já busca (nenhuma leitura a mais no banco).
 *   obra brasileira   idioma original português, e não de Portugal (sem pt-PT no app)
 *   papel de voz      "(voz)"/"(voice)" no crédito, ou qualquer papel numa animação (gênero 16)
 * Entram na página do dublador como personagens (selo "Voz original") e a página do personagem os
 * mostra com a própria pessoa como a voz. "Trocar imagem" grava o papel na dublagem da obra
 * (components/pessoa/ModalImagemPersonagem.vue): daí em diante ele é um papel cadastrado.
 * Testes em tests/voz-original.test.mjs.
 */
const ANIMACAO = 16
const MARCA_VOZ = /\((?:voz|voice)\)/i

/* a obra é brasileira? (idioma e países do TMDB: utils formato.js → normalizar) */
export function ehObraBrasileira(obra = {}) {
  if (obra?.idioma !== 'pt') return false
  const paises = Array.isArray(obra?.paises) ? obra.paises : []
  return !paises.length || paises.includes('BR')
}

/* o papel é de voz? ("Quindim (voz)", ou qualquer papel numa animação) */
export const ehPapelDeVoz = (personagem, obra = {}) => MARCA_VOZ.test(String(personagem || ''))
  || (obra?.generoIds || []).map(Number).includes(ANIMACAO)

/* o nome com a marca de voz (os cartões tratam como voz: sem o rosto da pessoa no lugar do personagem) */
const comMarcaDeVoz = (nome) => (MARCA_VOZ.test(nome) ? nome : `${nome} (voz)`)

/*
 * Os papéis de voz original da pessoa, no formato dos títulos dublados (utils/personagensDaObra.js →
 * personagensDoDublador): [{ chave, tipo, id, titulo, ano, poster, original: true, atores: [...] }].
 * jaTem: as chaves das obras que já estão nas dublagens (o cadastro vale mais: não repete).
 */
export function titulosDaVozOriginal(pessoa, jaTem = new Set()) {
  if (!pessoa?.id) return []
  const saida = []
  for (const o of pessoa?.creditos?.atuacao || []) {
    if (!o?.chave || jaTem.has(o.chave) || !ehObraBrasileira(o)) continue
    const papeis = String(o.personagem || '').split(' / ').map((p) => p.trim()).filter(Boolean)
      .filter((p) => ehPapelDeVoz(p, o))
    if (!papeis.length) continue
    saida.push({
      chave: o.chave, tipo: o.tipo, id: o.id, titulo: o.titulo, ano: o.ano, poster: o.poster || null, original: true,
      atores: papeis.map((p) => ({
        id: pessoa.id, nome: pessoa.nome || '', foto: pessoa.foto || null,
        personagem: comMarcaDeVoz(p), personagemImagem: null, vozOriginal: true,
      })),
    })
  }
  return saida
}

/*
 * Os títulos dublados + os de voz original (os que ainda não estão cadastrados). No cadastrado, o papel
 * em que o ator é a própria pessoa (a voz original gravada pelo "Trocar imagem") também leva o selo.
 */
export function comVozOriginal(titulos = [], pessoa = null) {
  const jaTem = new Set((titulos || []).map((t) => t?.chave).filter(Boolean))
  const eu = pessoa?.id != null ? String(pessoa.id) : null
  const marcados = (titulos || []).map((t) => (eu && (t?.atores || []).some((a) => String(a?.id) === eu)
    ? { ...t, atores: t.atores.map((a) => (String(a?.id) === eu ? { ...a, vozOriginal: true } : a)) }
    : t))
  return [...marcados, ...titulosDaVozOriginal(pessoa, jaTem)]
}

/* na página do personagem: a própria pessoa como a voz, quando a obra é brasileira e o papel é de voz */
export const vozOriginalDoAtor = (ator, obra) => (ator?.id && ehObraBrasileira(obra) && ehPapelDeVoz(ator.personagem, obra)
  ? [{ id: ator.id, nome: ator.nome, foto: ator.foto || null, original: true }]
  : [])
