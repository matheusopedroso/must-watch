/*
 * "Consertar estúdios" (22/12/2026, components/admin/ModalConsertarEstudios.vue): os nomes da lista de estúdios que não
 * são estúdio (utils/estudioFalso.js), com o conserto sugerido:
 *   colado  → corrigir: passa para o estúdio certo ("Herbert RichersSabor da Paixão…" → Herbert Richers), marcado
 *   rotulo  → midia: o nome vai para a mídia da versão ("Temporada 7"), marcado
 *   canal   → midia ("Netflix", "Globo"), marcado
 *   suspeito → tirar: cara de título de filme, 1 obra ("Um Novato na Máfia"), DESMARCADO — o admin confere
 * Quem tem logo foi cadastrado de verdade: fica de fora. Só regra; testes em tests/estudio-falso.test.mjs.
 *   estudios: stores/estudios → ordenados ([{ id, nome, logo, obras, desativado }])
 */
import { classeDoEstudio, pareceTitulo } from '@/utils/estudioFalso'
import { slugEstudio } from '@/utils/nomeEstudio'

export const ACOES = { corrigir: 'Passar para o estúdio certo', midia: 'Vai para a mídia da versão', tirar: 'Não é estúdio: sai da versão', manter: 'É estúdio: fica' }

export function sugestoesDeConserto(estudios = []) {
  const ativos = estudios.filter((e) => e && !e.desativado)
  const porSlug = new Map(ativos.map((e) => [slugEstudio(e.nome), e]))
  const saida = []
  for (const e of ativos) {
    if (e.logo) continue
    const c = classeDoEstudio(e.nome)
    if (c.tipo === 'colado') {
      const certo = porSlug.get(slugEstudio(c.corrigido))
      saida.push({ estudio: e, tipo: 'colado', acao: 'corrigir', para: certo?.nome || c.corrigido, marcado: true })
    } else if (c.tipo === 'rotulo' || c.tipo === 'canal') {
      saida.push({ estudio: e, tipo: c.tipo, acao: 'midia', para: '', marcado: true })
    } else if (pareceTitulo(e.nome, e.obras)) {
      saida.push({ estudio: e, tipo: 'suspeito', acao: 'tirar', para: '', marcado: false })
    }
  }
  return saida
}
