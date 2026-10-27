/*
 * A ficha do DubLanet pelo link do tópico: pela Cloud Function fichaDublanet (functions/dublanet.js),
 * que busca a versão simplificada do tópico. → { tid, url, titulo, ficha, respostas }
 */
import { chamarFuncaoFirebase } from './base.js'

export const buscarFichaDublanetFirebase = (tid) => chamarFuncaoFirebase('fichaDublanet', { tid: Number(tid) })
