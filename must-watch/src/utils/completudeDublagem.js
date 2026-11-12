/*
 * O quanto a dublagem de um título está completa — o "dublado" não diz se falta gente. Conta o
 * elenco principal (os primeiros do TMDB com personagem, sem participações como "ele mesmo") e
 * quantos têm voz brasileira. Mostrado ao admin no topo do título (components/titulo/
 * CompletudeDublagem.vue), guardado na obra (dublagens/{obra}.completude) e listado na Auditoria
 * → "Dublagens incompletas" (components/admin/DublagensIncompletas.vue).
 * Testes: tests/completude-dublagem.test.mjs.
 */
export const MAX_PRINCIPAIS = 12
export const MINIMO_COMPLETA = 0.75 // abaixo disso (ou faltando um dos 3 primeiros), "Incompleta"
const PROTAGONISTAS = 3

// participações que não são papel ("Self", "Himself", "Ele mesmo", "(archive footage)", "(uncredited)")
const NAO_E_PAPEL = /\b(self|himself|herself|themselves|ele mesm[oa]|ela mesma|eles mesmos|si mesm[oa]|archive footage|imagens de arquivo|uncredited|não creditad[oa])\b/i

/* os principais do elenco, na ordem do TMDB: [{ id, nome, personagem }] */
export function principaisDoElenco(elenco = [], max = MAX_PRINCIPAIS) {
  return (Array.isArray(elenco) ? elenco : [])
    .filter((a) => a?.id && String(a.personagem || '').trim() && !NAO_E_PAPEL.test(String(a.personagem)))
    .slice(0, max)
}

/*
 * elenco: o do TMDB (midia.elenco); temVoz(atorId) → true se o ator tem dublador.
 * → { com, total, faltam: [{ id, nome, personagem }], incompleta } (total 0: sem como medir)
 */
export function completudeDaDublagem(elenco, temVoz) {
  const principais = principaisDoElenco(elenco)
  const faltam = principais.filter((a) => !temVoz(a.id))
  const total = principais.length
  const com = total - faltam.length
  const protagonistaSemVoz = principais.slice(0, PROTAGONISTAS).some((a) => faltam.includes(a))
  const incompleta = total > 0 && (com / total < MINIMO_COMPLETA || protagonistaSemVoz)
  return { com, total, faltam: faltam.map(({ id, nome, personagem }) => ({ id, nome, personagem })), incompleta }
}

/* o que vai para o banco (dublagens/{obra}.completude): curto, com o título para a lista da Auditoria */
export const completudeParaGravar = ({ com, total, incompleta }, titulo = '', agora = Date.now()) =>
  ({ c: com, t: total, i: Boolean(incompleta), titulo: String(titulo || '').slice(0, 120), em: agora })

/* muda o que a lista usa? (não regrava só porque o tempo passou) */
export const completudeMudou = (salva, nova) =>
  !salva || salva.c !== nova.c || salva.t !== nova.t || Boolean(salva.i) !== Boolean(nova.i) || (nova.titulo && salva.titulo !== nova.titulo)
