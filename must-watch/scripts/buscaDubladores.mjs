/*
 * A lista enxuta da busca de dubladores da API (/api/v1/search/voice_actor, utils/buscaDaApi.js).
 *
 *   npm run busca-dubladores    (depois do build: grava dist/dados/busca-dubladores.json)
 *
 * Roda na publicação (.github/workflows/ci.yml). Lê indices/dubladoresBusca (e as partes) direto da REST
 * do Firestore (índice aberto nas regras; 1 leitura por parte, ~2 por publicação). Pela borda não dá: o
 * Cloudflare recusa (403) os pedidos dos servidores do GitHub. Sem rede ou sem o índice, não grava nada:
 * a busca da API responde 503 e o resto do site segue igual.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { listaDeBusca } from '../src/utils/buscaDaApi.js'
import { camposDoFirestore, enderecoFirestore } from '../src/utils/dadosPublicos.js'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const DESTINO = join(RAIZ, 'dist', 'dados', 'busca-dubladores.json')
async function indice(id) {
  const r = await fetch(enderecoFirestore('indices', id), { headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`)
  return camposDoFirestore((await r.json())?.fields)
}

try {
  const primeira = await indice('dubladoresBusca')
  const outras = await Promise.all(Array.from({ length: Math.max(0, (Number(primeira.partes) || 1) - 1) }, (_, i) => indice(`dubladoresBusca-${i + 1}`)))
  const pessoas = listaDeBusca([primeira, ...outras])
  if (pessoas.length < 100) throw new Error(`só ${pessoas.length} pessoas: índice incompleto`)
  mkdirSync(join(RAIZ, 'dist', 'dados'), { recursive: true })
  const texto = JSON.stringify({ versao: 1, em: Date.now(), pessoas })
  writeFileSync(DESTINO, texto)
  console.log(`busca-dubladores.json: ${pessoas.length} pessoas, ${Math.round(texto.length / 1024)} KB`)
} catch (erro) {
  console.warn(`[busca-dubladores] não gerado (${erro?.message || erro}); a busca da API fica indisponível até a próxima publicação.`)
}
