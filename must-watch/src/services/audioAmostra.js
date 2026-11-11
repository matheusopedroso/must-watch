/*
 * O áudio das amostras de voz, todo no navegador de quem envia (admin/editor): lê o arquivo
 * (áudio ou vídeo: mp3, m4a, wav, mp4, mov, webm), corta o trecho escolhido e codifica só o som em
 * mp3 mono (toca em qualquer aparelho). Nada vai para servidor nenhum antes do envio final.
 *   lerAudio(arquivo ou Blob)           → AudioBuffer
 *   ouvirTrecho(buffer, inicio, fim)    → parar()   (prévia antes de enviar)
 *   trechoEmMp3(buffer, inicio, fim)    → Blob audio/mpeg (48 kbps: 30 s ≈ 180 KB)
 * O codificador (lamejs, ~150 KB) só é baixado na hora de enviar.
 * As regras de tempo ficam em utils/amostrasVoz.js.
 */
const MAX_ARQUIVO = 80 * 1024 * 1024
const TAXA = 32000 // voz: 32 kHz mono basta, e o arquivo fica pequeno
const KBPS = 48 // voz mono: 48 kbps soa igual e ocupa 25% menos (20 s ≈ 120 KB)
const RAMPA = 0.05 // s de entrada e de saída do volume (sem estalo no corte)

export async function lerAudio(arquivo) {
  if (!arquivo) throw new Error('nenhum arquivo')
  if (arquivo.size > MAX_ARQUIVO) throw new Error('arquivo grande demais (até 80 MB): corte antes')
  const Contexto = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext
  if (!Contexto) throw new Error('este navegador não lê áudio')
  try {
    return await new Contexto(1, 1, TAXA).decodeAudioData(await arquivo.arrayBuffer())
  } catch {
    throw new Error('não deu para ler o som desse arquivo (tente mp3, m4a ou mp4)')
  }
}

/* o trecho, em mono a 32 kHz, com entrada e saída suaves → Float32Array */
async function trechoMono(buffer, inicio, fim) {
  const duracao = Math.max(0, Math.min(fim, buffer.duration) - inicio)
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(duracao * TAXA)), TAXA)
  const fonte = ctx.createBufferSource()
  fonte.buffer = buffer
  const volume = ctx.createGain()
  volume.gain.setValueAtTime(0, 0)
  volume.gain.linearRampToValueAtTime(1, Math.min(RAMPA, duracao / 2))
  volume.gain.setValueAtTime(1, Math.max(duracao - RAMPA, duracao / 2))
  volume.gain.linearRampToValueAtTime(0, duracao)
  fonte.connect(volume).connect(ctx.destination)
  fonte.start(0, inicio, duracao)
  return (await ctx.startRendering()).getChannelData(0)
}

export async function trechoEmMp3(buffer, inicio, fim) {
  const [{ Mp3Encoder }, amostras] = await Promise.all([import('@breezystack/lamejs'), trechoMono(buffer, inicio, fim)])
  const pcm = new Int16Array(amostras.length)
  for (let i = 0; i < amostras.length; i++) pcm[i] = Math.max(-1, Math.min(1, amostras[i])) * 0x7fff
  const codificador = new Mp3Encoder(1, TAXA, KBPS)
  const partes = []
  for (let i = 0; i < pcm.length; i += 1152) {
    const parte = codificador.encodeBuffer(pcm.subarray(i, i + 1152))
    if (parte.length) partes.push(parte)
  }
  partes.push(codificador.flush())
  return new Blob(partes, { type: 'audio/mpeg' })
}

/* prévia do trecho (um AudioContext só, criado no primeiro toque) → parar() */
let contexto = null
export function ouvirTrecho(buffer, inicio, fim, aoTerminar = () => {}) {
  const Contexto = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!Contexto) return () => {}
  contexto ||= new Contexto()
  if (contexto.state === 'suspended') contexto.resume().catch(() => {})
  const fonte = contexto.createBufferSource()
  fonte.buffer = buffer
  fonte.connect(contexto.destination)
  fonte.onended = aoTerminar
  fonte.start(0, inicio, Math.max(0, fim - inicio))
  return () => { try { fonte.stop() } catch { /* já parou */ } }
}
