/*
 * Repositório — o áudio das amostras de voz do dublador (o envio do arquivo).
 * A lista em si é gravada pelo servidor: repositorios/pessoas.js → salvarAmostrasVoz.
 * Hoje a implementação é o Firebase Storage (services/firebase/amostrasAudio.js). Ver src/repositorios/README.md.
 */
export { enviarAudioAmostraFirebase as enviarAudioAmostra } from '@/services/firebase/amostrasAudio.js'
