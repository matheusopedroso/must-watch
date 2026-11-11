/*
 * A dublagem no topo da página do título, logo abaixo dos dados: o que o Must Watch tem de
 * exclusivo, à vista sem rolar ("Dublado na Delart · direção Manolo Rey · 11 vozes").
 *   versoes: as da ficha ({ estudio, direcao, … }) · estudiosDasVozes: os estúdios dos dubladores
 *   vozes: quantos dubladores a obra tem
 * → { estudios: [nome], direcao: 'Manolo Rey' | '', vozes, dublagens: n } | null (sem nada a dizer)
 */
import { nomeDoEstudio, pessoasFormatadas } from '@/utils/fichaDublagem'
import { nomesDoEstudio } from '@/utils/nomeEstudio'

export function linhaDaDublagem({ versoes = [], estudiosDasVozes = [], vozes = 0 } = {}) {
  const daFicha = (versoes || []).flatMap((v) => nomesDoEstudio(nomeDoEstudio(v?.estudio)))
  const estudios = [...new Set([...daFicha, ...estudiosDasVozes.flatMap(nomesDoEstudio)])]
  // a direção da primeira versão (a principal); mais de um diretor: o primeiro
  const direcao = (versoes || []).map((v) => pessoasFormatadas(v?.direcao)[0]).find(Boolean) || ''
  const dublagens = Math.max(1, (versoes || []).filter((v) => v?.estudio || v?.direcao).length)
  if (!vozes && !estudios.length && !direcao) return null
  return { estudios, direcao, vozes, dublagens }
}
