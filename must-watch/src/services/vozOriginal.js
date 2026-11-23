/*
 * Cadastrar uma voz original brasileira (utils/vozOriginal.js) na dublagem da obra: o papel entra
 * com a própria pessoa como a voz (o ator e o dublador são a mesma pessoa). Daí em diante ele está
 * na página da obra, nos índices (busca por personagem) e nos mosaicos, e leva o selo "Voz original".
 * Usado pelo "É voz original" do admin (Atuação da pessoa: o TMDB não marcou como voz) e pelo
 * "Trocar imagem" de um papel de voz original ainda sem cadastro (ModalImagemPersonagem.vue).
 * Custo: 1 leitura da dublagem da obra (se ainda não estava aberta) + as gravações da dublagem.
 *   obra: { chave, tipo, id, titulo, ano, poster } · pessoa: { id, nome } · imagem: a do personagem (opcional)
 *   → o resultado de dublagens.definir ({ ok, aviso }) ou { ok: true, jaTinha: true }
 */
import { limparPersonagem } from '@/utils/personagensDaObra'

export async function cadastrarVozOriginal(obra, pessoa, personagem, imagem = null) {
  if (!obra?.chave || pessoa?.id == null || !personagem) return { ok: false, aviso: 'Falta a obra, a pessoa ou o personagem.' }
  const { useDublagensStore } = await import('@/stores/dublagens')
  const dublagens = useDublagensStore()
  const atorId = String(pessoa.id)
  const atores = await dublagens.carregar(obra.chave, true)
  const atual = atores?.[atorId]?.lista
  if (Array.isArray(atual) && atual.length && !imagem) return { ok: true, jaTinha: true }
  const nome = String(pessoa.nome || '').trim()
  const voz = { id: /^\d+$/.test(atorId) ? Number(atorId) : atorId, nome, ...(imagem ? { imagem } : {}) }
  const lista = Array.isArray(atual) && atual.length ? atual.map((d) => (imagem ? { ...d, imagem } : d)) : [voz]
  return dublagens.definir(obra.chave, { id: atorId, nome, personagem, personagemBr: limparPersonagem(personagem) }, lista,
    { tipo: obra.tipo, id: obra.id, titulo: obra.titulo, ano: obra.ano, poster: obra.poster })
}
