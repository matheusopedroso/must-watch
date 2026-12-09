/*
 * As fontes de dublagem do fluxo único de importação. Cada uma é um adaptador com o mesmo formato:
 *
 *   id, nome, origem      quem é ('wiki'), o nome do crédito ('Dublagem Wiki') e a origem gravada em cada
 *                         vínculo (utils/origemDublagem.js)
 *   procurar(midia, op)   o que a tela de importação mostra para escolher
 *   candidatasDaObra(m)   (opcional) as candidatas para a escolha automática, sem ler nenhuma
 *   ler(alvo)             → { texto, fonte }: o texto que a importação lê (wikitexto ou ficha) e o crédito
 *
 * Depois do texto, tudo é igual para qualquer fonte: ler + casar com o elenco (utils/lerECasar.js,
 * conferido pelo corpus em tests/corpus/), a prévia e a gravação.
 * Etapa 1 (12/2026): a wiki; etapa 2: o DubLanet (também lerDaObra: os tópicos lidos de uma vez, com o site
 * fora do ar); etapa 3: o AniList (sem candidatasDaObra: não entra na importação automática).
 */
import { fonteDaWiki } from '@/services/fontes/wiki'
import { fonteDoDublanet } from '@/services/fontes/dublanet'
import { fonteDoAnilist } from '@/services/fontes/anilist'

export const FONTES = { wiki: fonteDaWiki, dublanet: fonteDoDublanet, anilist: fonteDoAnilist }

export const fonte = (id) => FONTES[id] || null
