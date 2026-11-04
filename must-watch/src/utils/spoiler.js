/*
 * Escudo de spoiler: nos episódios que você ainda não viu de uma série que está vendo, a imagem
 * fica borrada e a sinopse escondida, até um toque revelar (composables/useSpoiler.js).
 *
 * Quando esconde:
 *   - o escudo está ligado (Perfil → Aparência → "Esconder spoilers", ligado por padrão);
 *   - você começou a série (marcou algum episódio) — quem ainda não começou está escolhendo se
 *     vai ver, e a sinopse ajuda;
 *   - e não marcou a série inteira como vista à mão (já viu tudo: nada a esconder);
 *   - o episódio não está marcado como visto, e você não revelou ele agora.
 */
export function escondeSpoiler({ ligado = true, comecou = false, serieVista = false, visto = false, revelado = false } = {}) {
  return Boolean(ligado && comecou && !serieVista && !visto && !revelado)
}

/* a chave de um episódio para o "revelei" (a mesma forma das chaves de episódio do histórico) */
export const chaveDoSpoiler = (serieChave, temporada, episodio) => `${serieChave}:s${temporada}e${episodio}`
