Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
// src/utils/texto.js
var DIACRITICOS = /[̀-ͯ]/g;
var tirarAcentos = (texto) => String(texto || "").normalize("NFD").replace(DIACRITICOS, "");
var semAcentoMinusculo = (texto) => tirarAcentos(texto).toLowerCase();
var paraComparar = (texto) => semAcentoMinusculo(texto).replace(/[^a-z0-9]+/g, " ").trim();
var paraSlug = (texto) => semAcentoMinusculo(texto).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
var soLetrasENumeros = (texto) => semAcentoMinusculo(texto).replace(/[^a-z0-9]/g, "");
// src/utils/papelDublador.js
var COMO = /(?:^|;\s*)como\s+([^;]+)/i;
var papelDaObservacao = (observacao) => (String(observacao || "").match(COMO)?.[1] || "").trim();
var papelDe = (d) => String(d?.papel || "").trim() || papelDaObservacao(d?.observacao);
function separarPapel({ papel, observacao } = {}) {
	const notas = String(observacao || "").split(/;\s*/).map((n) => n.trim()).filter(Boolean);
	const doTexto = notas.map((n) => (n.match(/^como\s+(.+)$/i) || [])[1]).find(Boolean) || "";
	const final = (String(papel || "").trim() || doTexto.trim()).slice(0, 80) || null;
	return {
		papel: final,
		observacao: notas.filter((n) => !/^como\s/i.test(n) && n !== final).join("; ").slice(0, 80) || null
	};
}
var IMAGEM_PERSONAGEM = /^https:\/\/(?:static\.wikia\.nocookie\.net\/|firebasestorage\.googleapis\.com\/v0\/b\/[a-z0-9.-]{1,80}\/o\/personagens%2F)[^\s]{1,200}$/;
function imagemDoPapel(url) {
	const texto = String(url || "").trim();
	return texto.length <= 300 && IMAGEM_PERSONAGEM.test(texto) ? texto : null;
}
function imagensPorPapelValidas(mapa) {
	if (!mapa || typeof mapa !== "object" || Array.isArray(mapa)) return null;
	const saida = {};
	for (const [slug, url] of Object.entries(mapa)) {
		const img = imagemDoPapel(url);
		if (img && /^[a-z0-9-]{1,80}$/.test(slug) && Object.keys(saida).length < 8) saida[slug] = img;
	}
	return Object.keys(saida).length ? saida : null;
}
var slugDoPapel = (papel) => paraSlug(String(papel || "").replace(/\s*\((?:voz|voice|vozes|voices|uncredited|não creditad[oa])\)\s*/gi, " ").replace(/\s+/g, " ").trim()).slice(0, 80);
function imagemDoPapelNoCredito(ator, papel, indice = 0, total = 1) {
	const propria = ator?.imagensPorPapel?.[slugDoPapel(papel)];
	if (propria) return propria;
	const doCredito = ator?.personagemImagem ?? ator?.imagem ?? null;
	return total <= 1 || indice === 0 ? doCredito : null;
}
var semVoz = (texto) => String(texto || "").replace(/\s*\((?:voz|voice|vozes|voices|uncredited|não creditad[oa])\)\s*/gi, " ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
function ehOPersonagemDoAtor(papel, ator) {
	const p = semVoz(papel);
	if (!p) return true;
	return [ator?.personagem, ator?.personagemOriginal].flatMap((n) => String(n || "").split(/\s*\/\s*/)).some((n) => semVoz(n) === p);
}
function gruposPorPapel(lista = [], ator = null) {
	const principal = [];
	const outros = /* @__PURE__ */ new Map();
	for (const d of lista || []) {
		const papel = papelDe(d);
		if (ehOPersonagemDoAtor(papel, ator)) {
			principal.push(d);
			continue;
		}
		const chave = semVoz(papel);
		if (!outros.has(chave)) outros.set(chave, {
			papel,
			dubladores: []
		});
		outros.get(chave).dubladores.push(d);
	}
	return {
		principal,
		outros: [...outros.values()]
	};
}
var slugPessoa = (nome) => paraSlug(nome).slice(0, 80);
function resumoDoNome(texto) {
	let h = 0x811c9dc5;
	for (const c of texto) {
		h ^= c.codePointAt(0);
		h = Math.imul(h, 16777619) >>> 0;
	}
	return h.toString(36);
}
var idLocalDe = (nome) => {
	const slug = slugPessoa(nome);
	if (slug) return `mw-${slug}`;
	const limpo = String(nome || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
	return /[\p{L}\p{N}]/u.test(limpo) ? `mw-u-${resumoDoNome(limpo)}` : null;
};
var ehIdLocal = (valor) => typeof valor === "string" && valor.startsWith("mw-");
var idDaPessoa = (d) => d?.id ? Number(d.id) : d?.local || (d?.nome ? idLocalDe(d.nome) : null);
function atorLocalDaLinha(linha) {
	const nome = String(linha?.original || "").trim();
	const id = nome ? idLocalDe(nome) : null;
	return id ? {
		id,
		nome,
		personagem: linha?.personagem || "",
		foto: null,
		soNoApp: true
	} : null;
}
var PREFIXO_PERSONAGEM = `mw-personagem-`;
var ehIdDePersonagem = (valor) => typeof valor === "string" && valor.startsWith("mw-personagem-");
function idDePersonagem(nome) {
	const slug = slugPessoa(nome);
	if (slug) return `${PREFIXO_PERSONAGEM}${slug}`.slice(0, 90);
	const limpo = String(nome || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
	return /[\p{L}\p{N}]/u.test(limpo) ? `${PREFIXO_PERSONAGEM}u-${resumoDoNome(limpo)}` : null;
}
function personagemDaLinha(linha) {
	const personagem = String(linha?.personagem || "").trim() || String(linha?.original || "").trim();
	const id = personagem ? idDePersonagem(personagem) : null;
	return id ? {
		id,
		nome: "",
		personagem,
		foto: null,
		soNoApp: true,
		soPersonagem: true
	} : null;
}
var CREDITOS = /* @__PURE__ */ new Set([
	"locucao",
	"locucoes",
	"locutor",
	"narracao",
	"titulo",
	"titulos",
	"letreiro",
	"letreiros",
	"placa",
	"placas",
	"insert",
	"inserts",
	"inserto",
	"insertos",
	"vinheta",
	"vinhetas",
	"trailer",
	"coro",
	"cancao",
	"cancoes",
	"musica",
	"musicas",
	"adicionais",
	"adicional",
	"diversos",
	"diversas",
	"figurantes",
	"efeitos",
	"gritos",
	"creditos"
]);
function ehLinhaSoDePersonagem(linha) {
	const personagem = paraComparar(String(linha?.personagem || "").trim());
	const original = paraComparar(String(linha?.original || "").trim());
	if (!personagem || original && personagem !== original) return false;
	return !personagem.split(" ").some((p) => CREDITOS.has(p));
}
// src/utils/origemDublagem.js
var ORIGENS_DUBLAGEM = [
	"manual",
	"ficha",
	"sugestao",
	"wiki",
	"dublanet",
	"anilist"
];
var origemValida = (origem) => ORIGENS_DUBLAGEM.includes(origem) ? origem : null;
// src/utils/temporadas.js
function limparTemporadas(valor) {
	if (!Array.isArray(valor)) return [];
	return [...new Set(valor.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 200))].sort((a, b) => a - b);
}
// src/utils/nomeEstudio.js
function semLixoDeModelo(nome) {
	return String(nome || "").replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, "$1").split(/\||\}\}|\{\{/)[0].replace(/\?(?=\s*(?:[-–]|$))/g, "").replace(/\s+/g, " ").trim() || null;
}
function limparNomeEstudio(nome) {
	const limpo = String(semLixoDeModelo(nome) || "").replace(/[[\]{}]/g, "").replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, "").replace(/\s+/g, " ").trim().replace(/\s*\((?=[^)]*(?:\d+\s*[ªº°]|temporad|em diante))[^)]*\)\s*$/i, "").replace(/\s*\(\s*T?\d+(?:\s*(?:[-–]|a|e)\s*\d+)*\s*\)\s*$|\s+T?\d+\s*[-–]\s*\d+\s*$/i, "").replace(/\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i, "").slice(0, 120);
	if (!limpo || limpo.startsWith("?") || soLetrasENumeros(limpo).length < 2) return null;
	if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null;
	return limpo;
}
var slugDe = (texto) => paraSlug(texto).slice(0, 80);
var slugEstudio = (nome) => slugDe(limparNomeEstudio(nome) || nome);
function nomesDoEstudio(nome) {
	const pedacos = [];
	let atual = "";
	let fundo = 0;
	for (const c of String(nome || "")) {
		if (c === "(") fundo++;
		if (c === ")") fundo = Math.max(0, fundo - 1);
		if (c === "/" && !fundo) {
			pedacos.push(atual);
			atual = "";
			continue;
		}
		atual += c;
	}
	pedacos.push(atual);
	const nomes = [];
	const vistos = /* @__PURE__ */ new Set();
	for (const p of pedacos) {
		const limpo = limparNomeEstudio(p);
		const id = limpo && slugDe(limpo);
		if (id && !vistos.has(id)) {
			vistos.add(id);
			nomes.push(limpo);
		}
	}
	return nomes;
}
var PERIODO = /^(.*?)\s*\(([^()]*\d{4}[^()]*)\)\s*$/;
function lerNomeAntigo(texto) {
	const bruto = String(texto || "").trim();
	const casou = bruto.match(PERIODO);
	const nome = limparNomeEstudio(casou ? casou[1] : bruto);
	if (!nome) return null;
	const periodo = casou ? casou[2].replace(/\s*[-—]\s*/g, "–").replace(/\s+/g, " ").trim().slice(0, 30) : "";
	return {
		nome,
		periodo,
		texto: periodo ? `${nome} (${periodo})` : nome
	};
}
// src/utils/estudiosDublagem.js
var nomeLimpo = (v) => String(v || "").replace(/\s+/g, " ").trim().slice(0, 120);
function limparEstudiosPorTemporada(lista) {
	const vistos = /* @__PURE__ */ new Set();
	const saida = [];
	for (const e of Array.isArray(lista) ? lista : []) {
		const nome = nomeLimpo(e?.nome);
		const chave = nome.toLowerCase();
		if (!nome || vistos.has(chave)) continue;
		vistos.add(chave);
		saida.push({
			nome,
			temporadas: limparTemporadas(e?.temporadas)
		});
		if (saida.length === 6) break;
	}
	return saida.length > 1 ? saida : [];
}
var TRECHO_TEMPORADA = /\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i;
function estudioUnicoDaVersao(valor) {
	const nomes = String(valor || "").split(/\s+\/\s+/).map((parte) => nomeLimpo(parte.replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, "$1").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim().replace(TRECHO_TEMPORADA, ""))).filter(Boolean);
	return nomes.length === 1 ? nomes[0] : null;
}
function estudiosDasVersoes(d, versoes = []) {
	const ids = new Set(Array.isArray(d?.versoes) ? d.versoes : []);
	if (!ids.size) return [];
	const saida = [];
	for (const v of versoes) {
		if (!ids.has(v?.id)) continue;
		const nome = estudioUnicoDaVersao(v.estudio);
		if (nome && !saida.some((e) => e.nome.toLowerCase() === nome.toLowerCase())) saida.push({
			nome,
			ano: v.ano ? String(v.ano) : ""
		});
	}
	return saida;
}
function nomesDosEstudios(d, versoes = []) {
	const proprios = d?.estudios?.length ? d.estudios.map((e) => typeof e === "string" ? e : e?.nome) : [d?.estudio];
	const nomes = [];
	for (const nome of [...proprios, ...estudiosDasVersoes(d, versoes).map((e) => e.nome)].map((n) => limparNomeEstudio(n))) if (nome && !nomes.some((n) => n.toLowerCase() === nome.toLowerCase())) nomes.push(nome);
	return nomes;
}
// src/dados/correcoesDeNomes.js
var CORRECOES_DE_NOMES = {
	"Leonardo \"Léo\" Rabelo": "Léo Rabelo",
	"Sylvia Salusti": "Sylvia Salustti",
	"Tatiane Kelpmair": "Tatiane Keplmair",
	"Tai Keplmair": "Tatiane Keplmair",
	"Júlio Cezar Barreiros": "Julio Cesar",
	"Luis Manuel": "Luís Manuel"
};
// src/utils/corrigirNome.js
var chaveDoNome = paraComparar;
var MAPA = new Map(Object.entries(CORRECOES_DE_NOMES).map(([errado, certo]) => [chaveDoNome(errado), certo]));
function corrigirNome(nome) {
	const limpo = String(nome || "").trim();
	return MAPA.get(chaveDoNome(limpo)) || limpo;
}
// src/utils/pessoasDaFicha.js
var chave = paraComparar;
function pedacos(valor) {
	const texto = String(valor || "");
	const saida = [];
	let atual = "";
	let nivel = 0;
	for (let i = 0; i < texto.length; i++) {
		const c = texto[i];
		if (c === "(") nivel++;
		if (c === ")") nivel = Math.max(0, nivel - 1);
		if (nivel === 0) {
			if ("/,;&".includes(c)) {
				saida.push(atual);
				atual = "";
				continue;
			}
			if (/\s/.test(c) && /^\s+e\s+/i.test(texto.slice(i)) && atual.trim()) {
				saida.push(atual);
				atual = "";
				i += texto.slice(i).match(/^\s+e\s+/i)[0].length - 1;
				continue;
			}
		}
		atual += c;
	}
	saida.push(atual);
	return saida;
}
function pessoasDaFicha(valor) {
	const vistos = /* @__PURE__ */ new Set();
	return pedacos(valor).map((p) => p.trim()).filter((p) => p && !/^\(.*\)$/.test(p)).map((p) => corrigirNome(p.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim())).filter((n) => n.length > 1 && !vistos.has(chave(n)) && vistos.add(chave(n)));
}
var ID_VALIDO$1 = /^v\d{1,2}$/;
var chaveEstudio = (nome) => paraComparar(String(nome || "").split(/\s+-\s+|\s*\(|\s*\//)[0]);
function comIds(versoes = []) {
	const usados = /* @__PURE__ */ new Set();
	const livre = () => {
		let n = 1;
		while (usados.has(`v${n}`)) n++;
		return `v${n}`;
	};
	return versoes.map((v) => {
		let id = ID_VALIDO$1.test(v?.id) && !usados.has(v.id) ? v.id : null;
		if (!id && Number(v?.numero) > 0 && !usados.has(`v${Number(v.numero)}`)) id = `v${Number(v.numero)}`;
		id ||= livre();
		usados.add(id);
		return {
			...v,
			id
		};
	});
}
var trocarIdsDasVersoes = (lista, mapa = {}) => limparVersoesDoDublador((Array.isArray(lista) ? lista : []).map((id) => mapa[id]));
var limparVersoesDoDublador = (lista) => [...new Set((Array.isArray(lista) ? lista : []).filter((id) => ID_VALIDO$1.test(id)))].slice(0, 6);
var primeiroAno = (texto) => (String(texto || "").match(/\b(1[89]\d{2}|20\d{2})\b/) || [])[1] || null;
function anoDaDublagem(ids = [], versoes = [], anoObra = null) {
	const anos = limparVersoesDoDublador(ids).map((id) => primeiroAno(versoes.find((v) => v?.id === id)?.ano)).filter(Boolean);
	if (!anos.length) return null;
	const maior = anos.sort().at(-1);
	const lancamento = primeiroAno(anoObra);
	return !lancamento || maior > lancamento ? maior : null;
}
function versoesParaOAno(gravadas = [], importadas = []) {
	const porId = /* @__PURE__ */ new Map();
	for (const v of [...gravadas, ...importadas]) {
		if (!v?.id) continue;
		const ja = porId.get(v.id);
		if (!ja) porId.set(v.id, {
			id: v.id,
			ano: v.ano || null
		});
		else if (!ja.ano && v.ano) ja.ano = v.ano;
	}
	return [...porId.values()];
}
function versoesDoDublador(d, versoes = []) {
	const ids = versoes.map((v) => v.id);
	const proprias = limparVersoesDoDublador(d?.versoes).filter((id) => ids.includes(id));
	if (proprias.length) return proprias;
	if (versoes.length <= 1) return ids;
	const estudios = new Set(nomesDosEstudios(d).map(chaveEstudio).filter(Boolean));
	return versoes.filter((v) => estudios.has(chaveEstudio(v.estudio))).map((v) => v.id);
}
function versaoDaColuna({ indice = 0, total = 1, estudio = "", cabecalho = "" } = {}, versoes = []) {
	if (versoes.length < 2) return null;
	let candidatas = versoes;
	const doEstudio = estudio ? versoes.filter((v) => chaveEstudio(v.estudio) === chaveEstudio(estudio)) : [];
	if (doEstudio.length === 1) return doEstudio[0].id;
	if (doEstudio.length > 1) candidatas = doEstudio;
	const ano = (String(cabecalho).match(/\b(19|20)\d{2}\b/) || [])[0];
	const doAno = ano ? candidatas.filter((v) => String(v.ano || "").includes(ano)) : [];
	if (doAno.length === 1) return doAno[0].id;
	const porNome = versaoPelaOrdem(cabecalho, versoes);
	if (porNome) return porNome;
	if (total === versoes.length) return versoes[indice]?.id || null;
	return null;
}
function versaoPelaOrdem(texto, versoes) {
	const t = semAcento$4(texto);
	const ordinal = Number((t.match(/(\d+)\s*[ªa°º]?\s*(?:dublagem|versao)/) || [])[1] || 0);
	if (ordinal > 0 && versoes[ordinal - 1]) return versoes[ordinal - 1].id;
	if (/redublag/.test(t) && versoes.length === 2) return versoes[1].id;
	if (/(?:dublagem|versao) original|primeira dublagem/.test(t)) return versoes[0].id;
	return null;
}
var semAcento$4 = semAcentoMinusculo;
var palavras$1 = (t) => semAcento$4(t).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
var VAZIAS = /* @__PURE__ */ new Set([
	"a",
	"o",
	"as",
	"os",
	"da",
	"de",
	"do",
	"das",
	"dos",
	"e",
	"em",
	"na",
	"no",
	"versao",
	"dublagem",
	"cenas",
	"so",
	"apenas"
]);
function versaoDaAnotacao(nota, versoes = []) {
	if (versoes.length < 2 || !String(nota || "").trim()) return null;
	const texto = ` ${palavras$1(nota).join(" ")} `;
	let resto = texto;
	const tirar = (trecho) => {
		resto = resto.replace(` ${trecho} `, " ");
	};
	let id = null;
	const doEstudio = versoes.filter((v) => {
		const c = chaveEstudio(v.estudio);
		return c && texto.includes(` ${c} `);
	});
	doEstudio.forEach((v) => tirar(chaveEstudio(v.estudio)));
	const candidatas = doEstudio.length ? doEstudio : versoes;
	const ano = (texto.match(/ ((?:19|20)\d{2}) /) || [])[1];
	if (ano) tirar(ano);
	const doAno = ano ? candidatas.filter((v) => String(v.ano || "").includes(ano)) : [];
	if (doEstudio.length === 1) id = doEstudio[0].id;
	else if (doAno.length === 1) id = doAno[0].id;
	else id = versaoPelaOrdem(nota, versoes);
	if (id) resto = resto.replace(/ \d+ (?:a )?(?:dublagem|versao) | redublagem | (?:dublagem|versao) original | primeira dublagem /g, " ");
	else {
		const chaves = palavras$1(nota).filter((p) => !VAZIAS.has(p));
		const daMidia = chaves.length ? versoes.filter((v) => {
			const m = new Set(palavras$1(v.midia));
			return chaves.every((p) => m.has(p));
		}) : [];
		if (daMidia.length !== 1) return null;
		return {
			id: daMidia[0].id,
			so: false
		};
	}
	const sobra = resto.trim().split(" ").filter((p) => p && !VAZIAS.has(p) && p !== "redublagem");
	return {
		id,
		so: !sobra.length
	};
}
// src/utils/estudioFalso.js
var semAcento$3 = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
var ROTULO = [
	/^\d+\s*[aªº°](\s.*)?$/,
	/^temporadas?\b.*$/,
	/^\d*\s*[aªº°]?\s*fase\b.*$/,
	/^fase\b.*$/,
	/^trailer\b.*$/,
	/^ep\.?\s*piloto$/,
	/^piloto$/,
	/^\d+\s*[aªº°]?\s*dub$/,
	/^por adicionar$/,
	/^vozes originais$/,
	/^dubladores? brasileiros?$/,
	/^final da$/,
	/^distribuido pel[oa]\b.*$/
];
var CANAIS = /* @__PURE__ */ new Set([
	"netflix",
	"globo",
	"rede globo",
	"tv globo",
	"sbt",
	"record",
	"rede record",
	"band",
	"rede bandeirantes",
	"disney",
	"disney+",
	"disney channel",
	"hbo",
	"hbo max",
	"max",
	"sony",
	"sony channel",
	"axn",
	"crunchyroll",
	"funimation",
	"fox",
	"fox kids",
	"paramount",
	"paramount+",
	"paramount pictures",
	"amazon",
	"amazon prime",
	"prime video",
	"amazon prime video",
	"amazon prime televisao",
	"telemundo",
	"telemundo africa",
	"usa network",
	"cartoon network",
	"nickelodeon",
	"warner channel",
	"discovery kids",
	"gloob",
	"tnt",
	"universal channel",
	"star+",
	"apple tv+",
	"tv cultura",
	"dvd",
	"vhs",
	"blu-ray"
]);
var COLADO = /^(.+?[a-zà-ÿ])([A-ZÀ-Þ].*\s(?:é|e) uma?\s.*)$/;
function classeDoEstudio(nome) {
	const original = String(nome || "").trim();
	if (!original) return { tipo: null };
	const n = semAcento$3(original);
	if (ROTULO.some((r) => r.test(n))) return { tipo: "rotulo" };
	if (CANAIS.has(n)) return { tipo: "canal" };
	const colado = original.match(COLADO);
	if (colado) return {
		tipo: "colado",
		corrigido: colado[1].trim()
	};
	return { tipo: null };
}
function versaoSemEstudioFalso(v = {}) {
	const c = classeDoEstudio(v.estudio);
	if (c.tipo === "colado") return {
		...v,
		estudio: c.corrigido
	};
	return c.tipo === "rotulo" || c.tipo === "canal" ? moverParaMidia(v) : v;
}
function moverParaMidia(v = {}) {
	const nome = String(v.estudio || "").trim();
	const midias = String(v.midia || "").split(/\s*·\s*/).filter(Boolean);
	if (nome && !midias.some((m) => semAcento$3(m) === semAcento$3(nome))) midias.push(nome);
	return {
		...v,
		estudio: "",
		midia: midias.join(" · ")
	};
}
// src/utils/fichaDublagem.js
var CAMPOS = [
	"estudio",
	"ano",
	"direcao",
	"traducao",
	"midia",
	"creditado"
];
var LIMITES = {
	estudio: 120,
	ano: 20,
	direcao: 300,
	traducao: 300,
	midia: 300,
	creditado: 120
};
var DE_CONTEUDO = CAMPOS.filter((c) => c !== "creditado");
var texto$3 = (v, max) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
function limparVersao(v) {
	const saida = {};
	for (const c of CAMPOS) {
		const valor = texto$3(c === "estudio" ? semLixoDeModelo(v?.[c]) : v?.[c], LIMITES[c]);
		if (valor) saida[c] = valor;
	}
	const certo = versaoSemEstudioFalso(saida);
	if (certo === saida) return saida;
	const limpa = {};
	for (const c of CAMPOS) if (texto$3(certo[c], LIMITES[c])) limpa[c] = texto$3(certo[c], LIMITES[c]);
	return limpa;
}
var temConteudo = (v) => DE_CONTEUDO.some((c) => v[c]);
function normalizarFicha(ficha) {
	if (!ficha || typeof ficha !== "object") return { versoes: [] };
	let versoes = Array.isArray(ficha.versoes) ? ficha.versoes : [];
	if (!versoes.length && (ficha.direcao || ficha.traducao || ficha.midia)) versoes = [{
		direcao: ficha.direcao,
		traducao: ficha.traducao,
		midia: ficha.midia
	}];
	const versoesLimpas = versoes.map((v) => ({
		...limparVersao({
			...v,
			midia: v?.midia || ficha.midia
		}),
		id: v?.id,
		numero: v?.numero
	})).filter(temConteudo).slice(0, 6);
	const semNumero = (v) => {
		const c = { ...v };
		delete c.numero;
		return c;
	};
	return { versoes: comIds(versoesLimpas).map(semNumero) };
}
function juntarFichas(atual, importada) {
	const versoes = normalizarFicha(atual).versoes.map((v) => ({ ...v }));
	const vindas = normalizarFicha(importada).versoes;
	const gravadas = versoes.length;
	const usadas = /* @__PURE__ */ new Set();
	const anoBate = (a, b) => !a.ano || !b.ano || a.ano === b.ano;
	const destinos = vindas.map((v) => {
		const chave = chaveEstudio(v.estudio);
		let i = versoes.findIndex((x, j) => j < gravadas && !usadas.has(j) && anoBate(x, v) && (chave ? chaveEstudio(x.estudio) === chave || chaveEstudio(x.creditado) === chave : !x.estudio));
		if (i < 0 && !chave && gravadas === 1 && vindas.length === 1) i = 0;
		if (i >= 0) {
			for (const c of CAMPOS) if (!versoes[i][c] && v[c]) versoes[i][c] = v[c];
		} else {
			if (versoes.length >= 6) return -1;
			i = versoes.push({
				...v,
				id: null
			}) - 1;
		}
		usadas.add(i);
		return i;
	});
	const final = comIds(versoes);
	const mapa = {};
	vindas.forEach((v, n) => {
		if (destinos[n] >= 0) mapa[v.id] = final[destinos[n]].id;
	});
	return {
		ficha: { versoes: final },
		mapa
	};
}
var texto$2 = (v, max) => typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
var idTmdb$1 = (v) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
var pessoaDaVoz = (v) => idTmdb$1(v?.id) ? `t${idTmdb$1(v.id)}` : `l${v?.local || idLocalDe(v?.nome) || ""}`;
function limparVoz(v = {}) {
	const nome = texto$2(v.nome, 120);
	if (!nome) return null;
	const id = idTmdb$1(v.id);
	return {
		id,
		local: id ? null : texto$2(v.local, 120) || idLocalDe(nome),
		nome,
		foto: texto$2(v.foto, 300),
		estudio: texto$2(v.estudio, 120),
		versoes: limparVersoesDoDublador(v.versoes),
		origem: origemValida(v.origem),
		nota: texto$2(v.nota, 80)
	};
}
var limparVozes = (lista) => (Array.isArray(lista) ? lista : []).map(limparVoz).filter(Boolean).slice(0, 80);
function juntarVozes(atuais = [], novas = [], { mapa = null, unica = null } = {}) {
	const versoesDaNova = (v) => {
		if (!mapa) return limparVersoesDoDublador(v.versoes);
		const ids = trocarIdsDasVersoes(v.versoes, mapa);
		return ids.length ? ids : unica ? [unica] : [];
	};
	const saida = limparVozes(atuais);
	const indice = new Map(saida.map((v, i) => [pessoaDaVoz(v), i]));
	for (const bruta of novas || []) {
		const v = limparVoz(bruta);
		if (!v) continue;
		const versoes = versoesDaNova({
			...bruta,
			versoes: v.versoes
		});
		const i = indice.get(pessoaDaVoz(v));
		if (i === void 0) {
			if (saida.length >= 80) continue;
			indice.set(pessoaDaVoz(v), saida.push({
				...v,
				versoes
			}) - 1);
			continue;
		}
		const atual = saida[i];
		saida[i] = {
			...atual,
			foto: atual.foto || v.foto,
			estudio: atual.estudio || v.estudio,
			nota: v.nota || atual.nota || null,
			versoes: atual.versoes.length && versoes.length ? [.../* @__PURE__ */ new Set([...atual.versoes, ...versoes])].sort() : atual.versoes.length ? atual.versoes : []
		};
	}
	return saida;
}
// src/utils/indiceCompacto.js
var CAMPOS_OPCIONAIS = [
	"personagem",
	"personagemImagem",
	"imagensPorPapel",
	"atorFoto",
	"poster",
	"ano",
	"estudio",
	"estudios",
	"temporadas",
	"observacao",
	"origem",
	"anoDublagem"
];
var vazio = (v) => v === null || v === void 0 || v === "" || Array.isArray(v) && !v.length;
function entradaParaGravar(entrada = {}, apagar = () => null) {
	const saida = {};
	for (const [campo, valor] of Object.entries(entrada)) {
		if (campo === "dubladorFoto") continue;
		saida[campo] = CAMPOS_OPCIONAIS.includes(campo) && vazio(valor) ? apagar() : valor;
	}
	saida.dubladorFoto = apagar();
	return saida;
}
function fotoDoDublador(dados = {}) {
	if (dados.foto) return String(dados.foto);
	const contagem = /* @__PURE__ */ new Map();
	for (const e of Object.values(dados.obras || {})) if (e?.dubladorFoto) contagem.set(e.dubladorFoto, (contagem.get(e.dubladorFoto) || 0) + 1);
	return [...contagem].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
function compactarIndiceDublador(dados = {}, agora = Date.now()) {
	const foto = fotoDoDublador(dados);
	let mudou = Boolean(foto && !dados.foto);
	const obras = {};
	for (const [chave, entrada] of Object.entries(dados.obras && typeof dados.obras === "object" ? dados.obras : {})) {
		if (!entrada || typeof entrada !== "object") {
			obras[chave] = entrada;
			continue;
		}
		const limpa = {};
		for (const [campo, valor] of Object.entries(entrada)) {
			if (campo === "dubladorFoto" || CAMPOS_OPCIONAIS.includes(campo) && vazio(valor)) {
				mudou = true;
				continue;
			}
			limpa[campo] = valor;
		}
		const enxuta = entradaEnxuta(chave, limpa, agora);
		if (enxuta.mudou) mudou = true;
		obras[chave] = enxuta.saida;
	}
	return {
		obras,
		foto,
		mudou
	};
}
var PREFIXO_IMAGEM_PERSONAGEM = "https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2F";
var MEIO_IMAGEM = "?alt=media&token=";
var DIAS_ADICIONADO = 30;
function imagemCurta(url) {
	if (typeof url !== "string" || !url.startsWith("https://firebasestorage.googleapis.com/v0/b/filmtoday-1276.firebasestorage.app/o/personagens%2F")) return url;
	const resto = url.slice(95);
	const i = resto.indexOf(MEIO_IMAGEM);
	if (i <= 0) return url;
	const curta = `@${resto.slice(0, i)}~${resto.slice(i + 17)}`;
	return imagemCompleta$1(curta) === url ? curta : url;
}
function imagemCompleta$1(valor) {
	if (typeof valor !== "string" || !valor.startsWith("@")) return valor;
	const i = valor.indexOf("~");
	if (i < 0) return `${PREFIXO_IMAGEM_PERSONAGEM}${valor.slice(1)}?alt=media`;
	return `${PREFIXO_IMAGEM_PERSONAGEM}${valor.slice(1, i)}${MEIO_IMAGEM}${valor.slice(i + 1)}`;
}
function identidadeDaChave(chaveIndice) {
	const m = /^(filme|serie):(\d+)\|(.+)$/.exec(String(chaveIndice || ""));
	if (!m) return null;
	return {
		chave: `${m[1]}:${m[2]}`,
		tipo: m[1],
		id: Number(m[2]),
		atorId: /^\d+$/.test(m[3]) ? Number(m[3]) : m[3]
	};
}
function entradaExpandida(chaveIndice, entrada) {
	if (!entrada || typeof entrada !== "object") return entrada;
	const identidade = identidadeDaChave(chaveIndice);
	const saida = identidade ? {
		...identidade,
		...entrada
	} : { ...entrada };
	if (typeof saida.personagemImagem === "string" && saida.personagemImagem.startsWith("@")) saida.personagemImagem = imagemCompleta$1(saida.personagemImagem);
	return saida;
}
function dubladorExpandido(dados) {
	if (!dados || typeof dados !== "object" || !dados.obras || typeof dados.obras !== "object") return dados;
	const obras = {};
	for (const [chave, entrada] of Object.entries(dados.obras)) obras[chave] = entradaExpandida(chave, entrada);
	return {
		...dados,
		obras
	};
}
function entradaEnxuta(chaveIndice, entrada, agora) {
	const identidade = identidadeDaChave(chaveIndice);
	const saida = {};
	let mudou = false;
	for (const [campo, valor] of Object.entries(entrada)) {
		if (identidade && campo in identidade && identidade[campo] === valor) {
			mudou = true;
			continue;
		}
		if (campo === "adicionadoEm" && Number(valor) && agora - Number(valor) > DIAS_ADICIONADO * 864e5) {
			mudou = true;
			continue;
		}
		if (campo === "personagemImagem") {
			const curta = imagemCurta(valor);
			if (curta !== valor) mudou = true;
			saida[campo] = curta;
			continue;
		}
		saida[campo] = valor;
	}
	return {
		saida,
		mudou
	};
}
var OBRAS_POR_PARTE = 1200;
var partesDoIndice = (dados) => {
	const n = Math.floor(Number(dados?.partes) || 0);
	return n > 0 && n <= 50 ? n : 0;
};
function parteDaObra(chaveIndice, partes) {
	const n = Math.floor(Number(partes) || 0);
	if (n <= 1) return 0;
	let h = 0x811c9dc5;
	const texto = String(chaveIndice);
	for (let i = 0; i < texto.length; i++) {
		h ^= texto.charCodeAt(i);
		h = Math.imul(h, 16777619) >>> 0;
	}
	return h % n;
}
var partesPara = (totalObras) => Math.max(1, Math.ceil((Number(totalObras) || 0) * 1.25 / OBRAS_POR_PARTE));
function juntarPartes(principal, partes = []) {
	if (!principal || typeof principal !== "object" || !partesDoIndice(principal)) return principal;
	const obras = { ...principal.obras && typeof principal.obras === "object" ? principal.obras : {} };
	for (const p of partes || []) if (p?.obras && typeof p.obras === "object") Object.assign(obras, p.obras);
	return {
		...principal,
		obras
	};
}
var REGISTRO_DE_PARTES = "partesDosDubladores";
function partesDoRegistro(dados) {
	const mapa = dados?.dubladores && typeof dados.dubladores === "object" ? dados.dubladores : {};
	return (id) => partesDoIndice({ partes: mapa[String(id)] });
}
function partesDosDocs(docs = []) {
	const mapa = /* @__PURE__ */ new Map();
	for (const d of docs) {
		const n = partesDoIndice(typeof d?.data === "function" ? d.data() : d?.dados);
		if (n) mapa.set(String(d.id), n);
	}
	return (id) => mapa.get(String(id)) || 0;
}
function caminhoDaEntrada(id, chaveIndice, partes) {
	const n = partesDoIndice({ partes });
	return n ? `dubladores/${id}/partes/${parteDaObra(chaveIndice, n)}` : `dubladores/${id}`;
}
function rotearGravacoesDoDublador(gravacoes = [], partesDe = () => 0, agora = Date.now()) {
	const saida = [];
	for (const item of gravacoes) {
		const [caminho, valor, ...resto] = item;
		const m = /^dubladores\/([^/]+)$/.exec(String(caminho));
		const n = m ? partesDoIndice({ partes: partesDe(m[1]) }) : 0;
		const obras = valor && typeof valor === "object" ? valor.obras : null;
		if (!n || !obras || typeof obras !== "object" || !Object.keys(obras).length) {
			saida.push(item);
			continue;
		}
		const { obras: _obras, ...principal } = valor;
		if (Object.keys(principal).length) saida.push([
			caminho,
			principal,
			...resto
		]);
		const porParte = /* @__PURE__ */ new Map();
		for (const [chaveIndice, entrada] of Object.entries(obras)) {
			const p = parteDaObra(chaveIndice, n);
			if (!porParte.has(p)) porParte.set(p, {});
			porParte.get(p)[chaveIndice] = entrada;
		}
		for (const [p, daParte] of [...porParte].sort((a, b) => a[0] - b[0])) saida.push([
			`${caminho}/partes/${p}`,
			{
				obras: daParte,
				atualizadoEm: agora
			},
			...resto
		]);
	}
	return saida;
}
function agruparPorDocumento(id, itens = [], partes = 0, chaveDe = (x) => x.chaveIndice) {
	const grupos = /* @__PURE__ */ new Map();
	for (const item of itens) {
		const caminho = caminhoDaEntrada(id, chaveDe(item), partes);
		if (!grupos.has(caminho)) grupos.set(caminho, []);
		grupos.get(caminho).push(item);
	}
	return grupos;
}
// src/utils/nomeDePessoa.js
var semAcento$2 = semAcentoMinusculo;
var comparavel = (t) => semAcento$2(t).replace(/[\s.,;:!?'"()[\]{}*/\\–—-]+/g, " ").trim();
var MARCACAO_DE_FORUM = /\[\/?(?:b|i|u|s|center|left|right|color|size|font|url|quote)(?:=[^\]]*)?\]/gi;
var semMarcacaoDeForum = (texto) => String(texto || "").replace(MARCACAO_DE_FORUM, "");
var SOBRA_DE_MARCACAO = /\[\/?[a-z]{1,6}\]|\s\[\s*$|\[\s*$|\b(colspan|rowspan|style)\b|\{\{|\}\}/i;
var CREDITO_TECNICO = /* @__PURE__ */ new Set([
	"placa",
	"placas",
	"letreiro",
	"letreiros",
	"inserto",
	"insertos",
	"insert",
	"inserts",
	"cartela",
	"cartelas"
]);
var ehCreditoTecnico = (texto) => CREDITO_TECNICO.has(comparavel(texto));
var ehNaoCreditado = (texto) => /^(nao|sem) creditad[oa]s?$|^uncredited$/.test(comparavel(texto));
var MARCADORES = /* @__PURE__ */ new Set([
	"a identificar",
	"por identificar",
	"a ser identificado",
	"a ser identificada",
	"ainda nao identificado",
	"ainda nao identificada",
	"por definir",
	"a confirmar",
	"por confirmar",
	"nao confirmado",
	"nao confirmada",
	"nao encontrado",
	"nao encontrada",
	"nao identificado",
	"nao identificada",
	"nao identificados",
	"sem identificacao",
	"desconhecido",
	"desconhecida",
	"desconhecidos",
	"a definir",
	"indefinido",
	"nao informado",
	"nao creditado",
	"nao creditada",
	"sem credito",
	"nenhum",
	"ninguem",
	"n a",
	"na",
	"nd",
	"tba",
	"tbd",
	"unknown",
	"varios",
	"diversos",
	"elenco",
	"elenco adicional",
	"vozes adicionais",
	"outros",
	"sem dublagem",
	"nao dublado",
	"nao dublada",
	"mesmo ator",
	"o proprio",
	"a propria",
	"original",
	"varios dubladores",
	"varias dubladoras",
	"varios dubladoras",
	"diversos dubladores",
	"dublagem",
	"dubladores",
	"locucoes",
	"locucoes e letreiros",
	"creditos",
	"creditos amazon",
	"ausentes na"
]);
var PREFIXOS_COM_MAIUSCULA = /^(mc|mac|de|le|la|di|da|du|van|von|o)$/i;
var QUEBRADO = /Ã[\u0080-\u00BF]|Ã[©§£¡³ºª­]|â€|\uFFFD/;
function motivoDoNomeSuspeito(nome) {
	const t = String(nome || "").trim();
	if (naoEhNomeDePessoa(t)) return "não é nome de pessoa";
	if (QUEBRADO.test(t)) return "caractere quebrado";
	if (/[()[\]{}]/.test(t)) return "parêntese no nome";
	if (/\s[-–—]\s/.test(t)) return "papel junto do nome";
	if (/^[\s,;:.\-–—*/|]+|[,;:\-–—*/|]\s*$/.test(t)) return "pontuação nas pontas";
	if (/\d/.test(t.replace(/\bn[ºo°]\s*\d+/gi, ""))) return "número no nome";
	if (/[#@$%&+=<>_~^`\\]/.test(t)) return "caractere estranho";
	return nomeSuspeitoPorFormato(t) ? "parece mais de uma pessoa ou não termina certo" : null;
}
function limparNomeDePessoa(nome) {
	let t = String(nome || "");
	if (/Ã[\u0080-\u00BF©§£¡³ºª­]|â€/.test(t)) try {
		const bytes = Uint8Array.from([...t].map((c) => c.charCodeAt(0)));
		if ([...t].every((c) => c.charCodeAt(0) < 256)) t = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {}
	return t.split(/\s[-–—]\s/)[0].replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s*[([][^)\]]*$/, "").replace(/["“”*]+/g, " ").replace(/\s+/g, " ").trim().replace(/^[\s,;:.\-–—/|]+/, "").replace(/[\s,;:\-–—/|?!]+$/, "").replace(/(?<!\b(?:jr|sr|jr|filho))\.$/i, "").trim();
}
function nomeSuspeitoPorFormato(t) {
	if (t.includes("/")) return true;
	for (const m of t.matchAll(/(\p{L}+)(\p{Lu}\p{Ll}{2,})/gu)) {
		const antes = m[1].replace(/^\p{Lu}/u, "");
		if (/\p{Ll}{2,}$/u.test(m[1]) && !PREFIXOS_COM_MAIUSCULA.test(m[1]) && antes.length >= 3) return true;
	}
	const [esq, dir] = t.split(/\s+e\s+/);
	if (dir && esq.split(/\s+/).length >= 2 && dir.split(/\s+/).length >= 2 && /^\p{Lu}/u.test(dir)) return true;
	if (/[,;:?!]$/.test(t) || /\p{L}{3,}\.$/u.test(t) && !/\b(jr|sr)\.$/i.test(t)) return true;
	return t.split(/\s+/).length >= 6;
}
function naoEhNomeDePessoa(nome) {
	if (SOBRA_DE_MARCACAO.test(String(nome || ""))) return true;
	const cru = String(nome || "").trim();
	if (/^(categoria|category|[a-z]{2}(-[a-z]{2,4})?):/i.test(cru)) return true;
	if (/\d+\s*[ªº]/.test(cru) || (cru.match(/\(/g) || []).length !== (cru.match(/\)/g) || []).length) return true;
	const texto = comparavel(nome);
	if (!texto) return true;
	if (CREDITO_TECNICO.has(texto)) return true;
	if ((texto.match(/\p{L}/gu) || []).length < 2) return true;
	if (/^(s\d+\s*e\d+|ep\s*\d+|epis[oó]dio\s*\d+|\d+\s*x\s*\d+|temporada\s*\d+|\d+\s*temporada|parte\s*\d+)$/.test(texto)) return true;
	return MARCADORES.has(texto);
}
// src/utils/gravacoesDublagem.js
var REVISOES = ["automatica", "conferida"];
var chaveIndiceDublagem = (chave, atorId) => `${chave}|${atorId}`;
var numeroPositivo = (v) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
function limparFonte(fonte, agora) {
	return {
		nome: String(fonte.nome || "").slice(0, 80),
		url: String(fonte.url).slice(0, 500),
		titulo: fonte.titulo ? String(fonte.titulo).slice(0, 300) : null,
		pageid: numeroPositivo(fonte.pageid),
		revid: numeroPositivo(fonte.revid),
		anoPagina: anoValido(fonte.anoPagina),
		anoObra: anoValido(fonte.anoObra),
		importadoEm: agora
	};
}
var anoValido = (v) => (String(v || "").match(/\b(18|19|20)\d{2}\b/) || [])[0] || null;
var idValidoDublagem = (v) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
var idDoAtorDublagem = (v) => idValidoDublagem(v) ?? (ehIdLocal(v) && String(v).length <= 90 ? String(v) : null);
var textoDublagem = (v, max) => v ? String(v).trim().slice(0, max) : null;
function limparListaDublagem(lista, tipo) {
	const limpa = (Array.isArray(lista) ? lista : []).map((d) => {
		const id = idValidoDublagem(d?.id);
		const nome = textoDublagem(d?.nome, 120);
		const estudios = tipo === "serie" ? limparEstudiosPorTemporada(d?.estudios) : [];
		return {
			id,
			local: id ? null : typeof d?.local === "string" && /^mw-[a-z0-9-]{1,87}$/.test(d.local) ? d.local : idLocalDe(nome),
			nome,
			foto: textoDublagem(d?.foto, 300),
			estudio: estudios.length ? limparNomeEstudio(estudios[0].nome) : limparNomeEstudio(d?.estudio),
			estudios: estudios.length ? estudios.map((e) => ({
				...e,
				nome: limparNomeEstudio(e.nome)
			})) : null,
			temporadas: tipo === "serie" ? limparTemporadas(d?.temporadas) : [],
			...separarPapel(d),
			imagem: imagemDoPapel(d?.imagem),
			imagensPorPapel: imagensPorPapelValidas(d?.imagensPorPapel),
			versoes: limparVersoesDoDublador(d?.versoes),
			origem: origemValida(d?.origem)
		};
	}).filter((d) => d.nome && !naoEhNomeDePessoa(d.nome)).slice(0, 10);
	if (limpa.length === 1) limpa[0].temporadas = [];
	return limpa;
}
var chaveDaPessoa = (d) => idValidoDublagem(d?.id) ? `t${idValidoDublagem(d.id)}` : d?.local ? `l${d.local}` : d?.nome ? `n${idLocalDe(d.nome)}` : null;
function juntarEntradasDoMesmoAtor(entradas = []) {
	const porAtor = /* @__PURE__ */ new Map();
	const saida = [];
	for (const e of entradas) {
		const id = idDoAtorDublagem(e?.ator?.id);
		const ja = id ? porAtor.get(String(id)) : null;
		if (!ja) {
			const nova = {
				...e,
				lista: [...Array.isArray(e?.lista) ? e.lista : []],
				anteriores: [...e?.anteriores || []]
			};
			if (id) porAtor.set(String(id), nova);
			saida.push(nova);
			continue;
		}
		const vistas = new Set(ja.lista.map(chaveDaPessoa).filter(Boolean));
		for (const d of Array.isArray(e.lista) ? e.lista : []) {
			const k = chaveDaPessoa(d);
			if (k && vistas.has(k)) continue;
			if (k) vistas.add(k);
			ja.lista.push(d);
		}
		const antes = new Set(ja.anteriores.map(chaveDaPessoa).filter(Boolean));
		for (const d of e.anteriores || []) if (!antes.has(chaveDaPessoa(d))) ja.anteriores.push(d);
	}
	return saida;
}
function montarGravacoesDublagem(chave, entradas = [], obra = {}, extras = {}, { apagar = () => ({ __apagar: true }), agora = Date.now(), nomeDoAtor = (a) => a?.nome || "" } = {}) {
	const deleteField = apagar;
	const tipo = obra.tipo === "serie" ? "serie" : "filme";
	const dadosObra = {
		chave: String(chave),
		tipo,
		id: idValidoDublagem(obra.id),
		titulo: String(obra.titulo || "").slice(0, 200),
		poster: textoDublagem(obra.poster, 300),
		ano: obra.ano ? String(obra.ano).slice(0, 4) : null
	};
	const versoesGravadas = normalizarFicha({ versoes: extras.versoesDaObra }).versoes;
	const versoesImportadas = normalizarFicha(extras.ficha).versoes;
	const versoesObra = [...versoesGravadas.filter((v) => !versoesImportadas.some((x) => x.id === v.id)), ...versoesImportadas];
	const versoesComAno = versoesParaOAno(versoesGravadas, versoesImportadas);
	const estudiosNoIndice = (d) => {
		const nomes = nomesDosEstudios(d, versoesObra).map(limparNomeEstudio).filter(Boolean);
		const unicos = nomes.filter((n, i) => nomes.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i);
		return {
			estudio: d.estudio || unicos[0] || null,
			estudios: unicos.length > 1 ? unicos : null
		};
	};
	const atores = {};
	const porDublador = /* @__PURE__ */ new Map();
	const porAtor = /* @__PURE__ */ new Map();
	const noDublador = (id) => {
		if (!porDublador.has(id)) porDublador.set(id, { obras: {} });
		return porDublador.get(id);
	};
	for (const { ator, lista, anteriores = [] } of juntarEntradasDoMesmoAtor(entradas)) {
		const atorId = idDoAtorDublagem(ator?.id);
		if (!atorId) continue;
		const atorLocal = ehIdLocal(atorId);
		const limpa = limparListaDublagem(lista, tipo);
		if (!limpa.length && !anteriores.length) continue;
		const personagemBr = textoDublagem(ator.personagemBr, 200);
		const personagem = personagemBr || textoDublagem(ator.personagem, 200);
		const chaveIndice = chaveIndiceDublagem(chave, atorId);
		const soPersonagem = ehIdDePersonagem(atorId);
		const doAtorLocal = soPersonagem ? {
			local: true,
			soPersonagem: true,
			...personagem ? { personagem } : {}
		} : atorLocal ? {
			local: true,
			nome: textoDublagem(ator.nome, 120),
			...personagem ? { personagem } : {}
		} : ator.foraDoElenco ? {
			foraDoElenco: true,
			nome: textoDublagem(ator.nome, 120),
			...ator.foto ? { foto: textoDublagem(ator.foto, 200) } : {},
			...personagem ? { personagem } : {}
		} : {};
		atores[String(atorId)] = limpa.length ? {
			lista: limpa,
			...personagemBr ? { personagem: personagemBr } : {},
			...doAtorLocal,
			atualizadoEm: agora
		} : deleteField();
		const chaveDublador = (d) => idValidoDublagem(d?.id) ? String(idValidoDublagem(d.id)) : d?.local || (d?.nome ? idLocalDe(d.nome) : null);
		const idsNovos = new Set(limpa.map(chaveDublador).filter(Boolean));
		const idsAnteriores = new Set(anteriores.map(chaveDublador).filter(Boolean));
		for (const d of anteriores) {
			const idAnterior = chaveDublador(d);
			if (idAnterior && !idsNovos.has(idAnterior)) noDublador(idAnterior).obras[chaveIndice] = deleteField();
		}
		for (const d of limpa) {
			const idIndice = chaveDublador(d);
			if (!idIndice) continue;
			const alvo = noDublador(idIndice);
			alvo.nome = d.nome;
			if (d.foto) alvo.foto = d.foto;
			alvo.obras[chaveIndice] = entradaParaGravar({
				...dadosObra,
				atorId,
				atorNome: soPersonagem ? "" : String(nomeDoAtor(ator)).slice(0, 120),
				atorFoto: textoDublagem(ator.foto, 300),
				personagem: d.papel || personagem,
				personagemImagem: d.imagem,
				imagensPorPapel: d.imagensPorPapel,
				...estudiosNoIndice(d),
				temporadas: d.temporadas,
				observacao: d.observacao,
				origem: d.origem,
				anoDublagem: anoDaDublagem(d.versoes, versoesComAno, dadosObra.ano),
				atualizadoEm: agora,
				...idsAnteriores.has(idIndice) ? {} : { adicionadoEm: agora }
			}, deleteField);
		}
		if (atorLocal) continue;
		porAtor.set(atorId, {
			nome: String(ator.nome || "").slice(0, 120),
			obras: { [String(chave)]: limpa.length ? {
				...dadosObra,
				personagem,
				lista: limpa,
				atualizadoEm: agora
			} : deleteField() }
		});
	}
	const gravacoes = [];
	const comChaves = (mapa) => Boolean(mapa) && typeof mapa === "object" && Object.keys(mapa).length > 0;
	const docObra = { chave: String(chave) };
	if (comChaves(atores)) docObra.atores = atores;
	const marcas = {};
	for (const id of Array.isArray(extras.porIdentificar) ? extras.porIdentificar.slice(0, 200) : []) {
		const atorId = idDoAtorDublagem(id);
		if (atorId && !atores[String(atorId)]?.lista?.length) marcas[String(atorId)] = true;
	}
	for (const [id, v] of Object.entries(atores)) if (v?.lista?.length) marcas[id] = deleteField();
	if (comChaves(marcas)) docObra.porIdentificar = marcas;
	if (extras.fonte?.url) docObra.fonte = limparFonte({
		...extras.fonte,
		anoObra: extras.fonte.anoObra || obra?.ano
	}, agora);
	const fichaNova = normalizarFicha(extras.ficha);
	if (fichaNova.versoes.length) docObra.ficha = fichaNova;
	if (Array.isArray(extras.vozesAdicionais)) {
		const novas = limparVozes(extras.vozesAdicionais);
		docObra.vozesAdicionais = novas;
		const idDaVoz = (v) => v.id ? String(v.id) : v.local;
		const ficam = new Set(novas.map(pessoaDaVoz));
		const vozesDe = (id) => {
			const alvo = noDublador(id);
			alvo.vozes ||= {};
			return alvo;
		};
		for (const v of limparVozes(extras.vozesAntes)) if (!ficam.has(pessoaDaVoz(v))) vozesDe(idDaVoz(v)).vozes[String(chave)] = deleteField();
		for (const v of dadosObra.titulo ? novas : []) {
			const alvo = vozesDe(idDaVoz(v));
			alvo.nome ||= v.nome;
			if (v.foto && !alvo.foto) alvo.foto = v.foto;
			alvo.vozes[String(chave)] = Object.fromEntries(Object.entries({
				...dadosObra,
				estudio: v.estudio,
				atualizadoEm: agora
			}).filter(([, valor]) => valor !== null && valor !== void 0 && valor !== ""));
		}
	}
	if (REVISOES.includes(extras.revisao)) docObra.revisao = {
		status: extras.revisao,
		em: agora
	};
	if (extras.autoImport?.status) docObra.autoImport = {
		status: String(extras.autoImport.status),
		pagina: textoDublagem(extras.autoImport.pagina, 300),
		em: agora
	};
	if (typeof extras.faltaDublanet === "boolean") docObra.faltaDublanet = extras.faltaDublanet ? true : deleteField();
	if (docObra.atores || docObra.vozesAdicionais) docObra.alteradaEm = agora;
	gravacoes.push([`dublagens/${chave}`, docObra]);
	for (const [id, dados] of porDublador) {
		const valor = {};
		if (comChaves(dados.obras)) valor.obras = dados.obras;
		if (comChaves(dados.vozes)) valor.vozesAdicionais = dados.vozes;
		if (dados.nome) Object.assign(valor, {
			id: /^\d+$/.test(String(id)) ? Number(id) : id,
			nome: dados.nome
		});
		if (dados.foto) valor.foto = dados.foto;
		if (comChaves(valor)) gravacoes.push([`dubladores/${id}`, valor]);
	}
	for (const [id, dados] of porAtor) if (comChaves(dados.obras)) gravacoes.push([`atoresDublados/${id}`, {
		id,
		nome: dados.nome,
		obras: dados.obras
	}]);
	const locais = {};
	for (const [id, dados] of porDublador) if (String(id).startsWith("mw-") && dados.nome) locais[id] = { n: String(dados.nome).slice(0, 120) };
	if (Object.keys(locais).length) gravacoes.push(["indices/pessoasLocais", {
		pessoas: locais,
		atualizadoEm: agora
	}]);
	return {
		gravacoes,
		locais
	};
}
// src/utils/fichaDublanet.js
var DUBLANET_NOME = "DubLanet";
var BASE = "https://www.dublanet.com.br/comunidade";
var MAX_TEXTO = 2e4;
var MAX_RESPOSTAS = 10;
function idDoTopicoDublanet(texto) {
	const m = String(texto || "").match(/dublanet\.com\.br\/\S*?(?:[?&]tid=(\d{1,9})|thread-(\d{1,9}))/i);
	return m ? Number(m[1] || m[2]) : null;
}
var urlDoTopicoDublanet = (tid) => `${BASE}/showthread.php?tid=${Number(tid)}`;
var urlArquivoDublanet = (tid) => `${BASE}/archive/index.php?thread-${Number(tid)}.html`;
var fonteDublanet = (tid, titulo = "") => ({
	nome: DUBLANET_NOME,
	url: urlDoTopicoDublanet(tid),
	titulo: titulo || null
});
var ENTIDADES = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: "\"",
	apos: "'",
	nbsp: " "
};
var desescapar = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
function textoDoPost(html) {
	return desescapar(String(html).replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/\[attachment=\d+\]/gi, "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXTO);
}
function fichaDoArquivoDublanet(html) {
	const t = String(html || "");
	const titulo = desescapar((t.match(/<div id="fullversion">[\s\S]*?<a [^>]*>([^<]+)<\/a>/i) || [])[1] || "").trim();
	const posts = [...t.matchAll(/<div class="post">([\s\S]*?)<div class="message">([\s\S]*?)<\/div>\s*<\/div>/gi)].map((m) => ({
		autor: desescapar((m[1].match(/<div class="author">[\s\S]*?<a [^>]*>([^<]+)<\/a>/i) || [])[1] || "").trim(),
		texto: textoDoPost(m[2])
	})).filter((p) => p.texto);
	if (!posts.length) return null;
	const [primeiro, ...resto] = posts;
	return {
		titulo: titulo.slice(0, 300),
		ficha: primeiro.texto,
		respostas: resto.slice(0, MAX_RESPOSTAS).map((p) => ({
			autor: p.autor.slice(0, 80),
			texto: p.texto.slice(0, 2e3)
		}))
	};
}
// src/utils/versoesTrocadas.js
var estudiosDaVersao = (v) => String(v?.estudio || "").split(/\s*\/\s*|\s*,\s*|\s+e\s+/).map(chaveEstudio).filter(Boolean);
function estudioDe(d) {
	if (Array.isArray(d?.estudios) && d.estudios.length > 1) return null;
	const nome = String(d?.estudio || "").split(/\s+-\s+/)[0].trim();
	return chaveEstudio(nome) ? {
		chave: chaveEstudio(nome),
		nome
	} : null;
}
var temNaFicha = (naFicha, chave) => [...naFicha].some((k) => k === chave || k.startsWith(`${chave} `) || chave.startsWith(`${k} `));
var listas = (atores = {}) => Object.entries(atores || {}).map(([atorId, valor]) => [atorId, Array.isArray(valor?.lista) ? valor.lista : []]);
function versoesTrocadas(atores = {}, ficha = null) {
	const versoes = normalizarFicha(ficha).versoes;
	const naFicha = new Set(versoes.flatMap(estudiosDaVersao));
	if (!naFicha.size) return [];
	const faltando = /* @__PURE__ */ new Map();
	for (const [, lista] of listas(atores)) for (const d of lista) {
		const e = estudioDe(d);
		if (!e || temNaFicha(naFicha, e.chave)) continue;
		const atual = faltando.get(e.chave) || {
			estudio: e.nome,
			vozes: 0
		};
		atual.vozes++;
		faltando.set(e.chave, atual);
	}
	return [...faltando.values()];
}
// src/utils/fotoPessoa.js
function fotoExibidaDaPessoa(complemento, fotoTmdb) {
	const propria = complemento?.foto || null;
	if (propria && complemento?.sobrepor?.includes("foto")) return propria;
	return fotoTmdb || propria || null;
}
// src/utils/youtube.js
var CODIGO = /^[A-Za-z0-9_-]{11}$/;
function idDoVideoYoutube(texto) {
	const valor = String(texto || "").trim();
	if (CODIGO.test(valor)) return valor;
	let url;
	try {
		url = new URL(/^https?:\/\//i.test(valor) ? valor : `https://${valor}`);
	} catch {
		return null;
	}
	const host = url.hostname.replace(/^(www|m|music)\./, "");
	let id = null;
	if (host === "youtu.be") id = url.pathname.split("/")[1];
	else if (host === "youtube.com" || host === "youtube-nocookie.com") id = url.searchParams.get("v") || url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] || null;
	return id && CODIGO.test(id) ? id : null;
}
// src/utils/datas.js
function chaveDoDia(valor = Date.now()) {
	const d = valor instanceof Date ? valor : new Date(valor);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
// src/utils/temas.js
var OSCAR = { 2027: {
	edicao: 99,
	indicados: "2027-01-21",
	cerimonia: "2027-03-14T21:00:00-03:00"
} };
var diaSeguinte = (dia) => {
	const [a, m, d] = dia.split("-").map(Number);
	return chaveDoDia(new Date(a, m - 1, d + 1));
};
function variaveisDoTema(tema) {
	if (!tema) return {};
	const { tom } = tema;
	return {
		"--luz-2-rgb": tema.luz,
		"--arte-filtro": tema.arte,
		"--ink-rgb": tom.ink,
		"--ink-2-rgb": tom.ink2,
		"--ink-3": tom.ink3,
		"--vidro-rgb": tom.vidro,
		"--veu-rgb": tom.veu,
		"--muted": tom.muted
	};
}
Object.keys(variaveisDoTema([
	{
		id: "halloween",
		nome: "Halloween",
		descricao: "Fundo roxo, abóboras flutuando, teias nos cantos e morcegos, do fim de outubro ao Dia de Finados.",
		destaque: {
			h: 28,
			s: 92,
			l: 59,
			rgb: "247, 145, 54",
			sobre: "#2a1402"
		},
		tom: {
			ink: "19, 12, 24",
			ink2: "32, 21, 40",
			ink3: "#3d2a4a",
			vidro: "28, 17, 36",
			veu: "10, 5, 13",
			muted: "#b3a3c2"
		},
		luz: "150, 90, 220",
		enfeite: "abobora",
		faixa: {
			titulo: "Terror para o Halloween",
			rotulo: "Filmes de Halloween e de terror"
		},
		arte: "hue-rotate(-12deg) saturate(1.15) brightness(0.6)",
		periodo: (ano) => [`${ano}-10-20`, `${ano}-11-02`]
	},
	{
		id: "natal",
		nome: "Natal",
		descricao: "Fundo verde-pinheiro, neve caindo e pisca-pisca no topo, do começo de dezembro ao Natal.",
		destaque: {
			h: 0,
			s: 78,
			l: 67,
			rgb: "236, 104, 104",
			sobre: "#2a0606"
		},
		tom: {
			ink: "9, 19, 15",
			ink2: "17, 32, 26",
			ink3: "#27402f",
			vidro: "13, 26, 21",
			veu: "4, 9, 7",
			muted: "#a3b8aa"
		},
		luz: "72, 170, 110",
		enfeite: "gorro",
		faixa: {
			titulo: "Especiais de Natal",
			rotulo: "Filmes e séries de Natal"
		},
		arte: "hue-rotate(-32deg) saturate(1.05) brightness(0.58)",
		periodo: (ano) => [`${ano}-12-01`, `${ano}-12-25`]
	},
	{
		id: "oscar",
		nome: "Oscar",
		descricao: "Preto e dourado, holofotes e brilho caindo, dos indicados até a noite da cerimônia.",
		destaque: {
			h: 42,
			s: 83,
			l: 65,
			rgb: "240, 196, 92",
			sobre: "#241900"
		},
		tom: {
			ink: "10, 9, 7",
			ink2: "24, 20, 13",
			ink3: "#362d1b",
			vidro: "19, 16, 10",
			veu: "4, 3, 2",
			muted: "#b8ac8e"
		},
		luz: "255, 225, 160",
		enfeite: "estrela",
		faixa: {
			titulo: "Oscar",
			rotulo: "Os indicados ao Oscar"
		},
		arte: "sepia(0.7) saturate(1.2) hue-rotate(-6deg) brightness(0.62)",
		periodo: (ano) => OSCAR[ano] ? [OSCAR[ano].indicados, diaSeguinte(OSCAR[ano].cerimonia.slice(0, 10))] : null
	}
][0]));
// src/utils/especiais.js
var fundoDoEspecial = (e) => e?.fundo || (e?.secoes || []).flatMap((s) => s?.titulos || []).find((t) => t?.fundo)?.fundo || null;
// src/utils/nomeEpisodio.js
var GENERICO$1 = /^(?:epis[oó]dio|episode|[ée]pisode|ep\.?|cap[ií]tulo|chapter|folge|aflevering|odcinek)\s*#?\s*\d+$|^第\s*\d+\s*[話话集回]$|^\d+$/i;
var nomeGenerico = (nome) => {
	const limpo = String(nome ?? "").trim();
	return !limpo || GENERICO$1.test(limpo);
};
function nomeDoEpisodio(traduzido, ingles, numero) {
	if (!nomeGenerico(traduzido)) return String(traduzido).trim();
	if (!nomeGenerico(ingles)) return String(ingles).trim();
	return numero ? `Episódio ${numero}` : "";
}
var algumGenerico = (episodios = [], campo = "name") => episodios.some((e) => nomeGenerico(e?.[campo]));
// src/utils/amostrasVoz.js
var MAX_AMOSTRAS = 10;
var CAMINHO_AUDIO = /^amostras\/(\d{1,10}|mw-[a-z0-9-]{1,140})\/[a-z0-9]{8,40}\.mp3$/;
var LINK_AUDIO = /^(https:\/\/firebasestorage\.googleapis\.com|http:\/\/(localhost|127\.0\.0\.1):\d+)\/v0\/b\//;
var MAX_INICIO = 21600;
var MAX_LEGENDA = 80;
var inteiro = (n) => Number.isFinite(Number(n)) ? Math.floor(Number(n)) : null;
var ehAudio = (a) => Boolean(a?.c);
var tipoDeVoz = (amostras = []) => {
	const lista = Array.isArray(amostras) ? amostras : [];
	if (lista.some(ehAudio)) return "a";
	return lista.length ? "y" : null;
};
var pessoaDoCaminho = (c) => String(c || "").match(CAMINHO_AUDIO)?.[1] || null;
function limparAudio(a) {
	const c = String(a.c || "");
	const link = String(a.a || "");
	if (!CAMINHO_AUDIO.test(c) || !LINK_AUDIO.test(link) || !link.includes(encodeURIComponent(c)) || link.length > 600) return null;
	const d = Math.round(Number(a.d) * 10) / 10;
	const t = typeof a.t === "string" ? a.t.trim().replace(/\s+/g, " ").slice(0, MAX_LEGENDA) : "";
	const audio = {
		c,
		a: link,
		d: Number.isFinite(d) && d > 0 && d <= 46 ? d : null,
		t
	};
	const w = typeof a.w === "string" ? a.w.trim().slice(0, 200) : "";
	return w ? {
		...audio,
		w
	} : audio;
}
function limparAmostra(a = {}) {
	if (a?.c) return limparAudio(a);
	const v = idDoVideoYoutube(a?.v);
	if (!v) return null;
	const i = Math.min(Math.max(inteiro(a.i) ?? 0, 0), MAX_INICIO);
	const fim = inteiro(a.f);
	return {
		v,
		i,
		f: fim !== null && fim > i && fim - i <= 300 ? fim : null,
		t: typeof a.t === "string" ? a.t.trim().replace(/\s+/g, " ").slice(0, MAX_LEGENDA) : ""
	};
}
var chaveDaAmostra = (a) => a?.c ? a.c : `${a?.v}|${a?.i}`;
function limparAmostras(lista, { pessoaId = null } = {}) {
	const vistas = /* @__PURE__ */ new Set();
	const saida = [];
	for (const bruta of Array.isArray(lista) ? lista : []) {
		const a = limparAmostra(bruta);
		if (!a || vistas.has(chaveDaAmostra(a))) continue;
		if (pessoaId !== null && ehAudio(a) && pessoaDoCaminho(a.c) !== String(pessoaId)) continue;
		vistas.add(chaveDaAmostra(a));
		saida.push(a);
	}
	return saida.slice(0, 10);
}
function audiosQueSairam(antes = [], depois = []) {
	const ficam = new Set(limparAmostras(depois).filter(ehAudio).map((a) => a.c));
	return limparAmostras(antes).filter((a) => ehAudio(a) && !ficam.has(a.c)).map((a) => a.c);
}
function soSomou(antes = [], depois = []) {
	const ficam = new Set(limparAmostras(depois).map(chaveDaAmostra));
	return limparAmostras(antes).every((a) => ficam.has(chaveDaAmostra(a)));
}
// src/utils/indiceBusca.js
var MAX_ESTUDIOS = 2;
var MAX_TITULOS = 2;
var MAX_TITULO = 40;
var compactarFoto = (foto) => {
	const m = /^\/([A-Za-z0-9_-]+)\.jpg$/.exec(String(foto || ""));
	return m ? m[1] : foto || null;
};
var expandirFoto = (foto) => !foto ? null : /^[A-Za-z0-9_-]+$/.test(foto) ? `/${foto}.jpg` : foto;
var cortar = (texto, max) => {
	const t = String(texto || "").trim();
	return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};
function marcaDeFalecimento(complemento, dublador) {
	const c = complemento || {};
	const d = dublador || {};
	if (Array.isArray(c.sobrepor) && c.sobrepor.includes("situacao") && c.situacao && c.situacao !== "falecido") return 0;
	const ano = Number(/^(\d{4})/.exec(String(c.falecimento || ""))?.[1]);
	if (ano >= 1800 && ano <= 2999) return ano;
	if (c.falecimento || c.situacao === "falecido") return 1;
	if (!c.situacao && (d.situacao === "falecido" || d.falecido === true)) return 1;
	return 0;
}
function montarIndiceBusca(lista = []) {
	const pessoas = {};
	for (const d of lista) {
		if (!d?.id || !d?.nome) continue;
		pessoas[d.id] = [
			String(d.nome).slice(0, 120),
			compactarFoto(d.foto),
			Number(d.obras) || 0,
			(d.estudios || []).filter(Boolean).slice(0, MAX_ESTUDIOS).map((e) => cortar(e, 60)),
			(d.titulos || []).filter(Boolean).slice(0, MAX_TITULOS).map((t) => cortar(t, MAX_TITULO))
		];
		const apelido = String(d.apelido || "").trim().slice(0, 60);
		if (Number(d.falecido) > 0 || apelido) pessoas[d.id].push(Number(d.falecido) > 0 ? Number(d.falecido) : 0);
		if (apelido) pessoas[d.id].push(apelido);
	}
	return pessoas;
}
function lerIndiceBusca(doc) {
	let pessoas = {};
	try {
		pessoas = typeof doc?.dados === "string" ? JSON.parse(doc.dados) : doc?.pessoas || {};
	} catch {
		pessoas = {};
	}
	const lista = (v) => Array.isArray(v) ? v : [];
	const v2 = Number(doc?.versao) === 2;
	return Object.entries(pessoas).map(([id, item]) => {
		const [nome, foto, obras] = item;
		const estudios = v2 ? lista(item[3]) : lista(item[5]).length ? lista(item[5]) : item[3] ? [item[3]] : [];
		const titulos = lista(item[4]);
		const lido = {
			id,
			nome,
			foto: expandirFoto(foto),
			obras: Number(obras) || 0,
			estudio: estudios[0] || null,
			titulos,
			estudios
		};
		const falecimento = v2 ? Number(item[5]) || 0 : 0;
		if (falecimento) Object.assign(lido, {
			falecido: true,
			anoFalecimento: falecimento > 1 ? falecimento : null
		});
		if (v2 && typeof item[6] === "string" && item[6]) lido.apelido = item[6];
		return lido;
	});
}
var ALVO_PARTE_BUSCA = 45e4;
var idParteBusca = (n) => n ? `dubladoresBusca-${n}` : "dubladoresBusca";
var bytesDe = (texto) => new TextEncoder().encode(texto).length;
function dividirIndiceBusca(pessoas = {}, agora = Date.now(), alvo = ALVO_PARTE_BUSCA) {
	const partes = [[]];
	let tamanho = 2;
	for (const par of Object.entries(pessoas)) {
		const t = bytesDe(JSON.stringify(par)) + 1;
		if (tamanho + t > alvo && partes.at(-1).length) {
			partes.push([]);
			tamanho = 2;
		}
		partes.at(-1).push(par);
		tamanho += t;
	}
	const dados = partes.map((p) => JSON.stringify(Object.fromEntries(p)));
	const tamanhos = dados.map(bytesDe);
	return {
		principal: {
			versao: 2,
			partes: dados.length,
			dados: dados[0],
			atualizadoEm: agora
		},
		extras: dados.slice(1).map((d) => ({
			versao: 2,
			dados: d,
			atualizadoEm: agora
		})),
		bytes: tamanhos.reduce((a, b) => a + b, 0),
		maiorParte: Math.max(...tamanhos)
	};
}
var ehVozOficial = (n, total) => n >= 3 && total > 0 && n / total >= .6;
var dadosDe = (d) => (typeof d?.data === "function" ? d.data() : d?.dados) || {};
function vozesOficiais(docs = [], max = 8) {
	const porAtor = /* @__PURE__ */ new Map();
	for (const d of docs) {
		const dados = dadosDe(d);
		for (const e of Object.values(dados.obras && typeof dados.obras === "object" ? dados.obras : {})) {
			const atorId = e?.atorId ? String(e.atorId) : "";
			if (!atorId || !e.chave) continue;
			let a = porAtor.get(atorId);
			if (!a) {
				a = {
					nome: "",
					obras: /* @__PURE__ */ new Set(),
					porDublador: /* @__PURE__ */ new Map()
				};
				porAtor.set(atorId, a);
			}
			if (!a.nome && e.atorNome) a.nome = String(e.atorNome).slice(0, 120);
			a.obras.add(e.chave);
			if (!a.porDublador.has(d.id)) a.porDublador.set(d.id, /* @__PURE__ */ new Set());
			a.porDublador.get(d.id).add(e.chave);
		}
	}
	const resultado = /* @__PURE__ */ new Map();
	for (const [atorId, a] of porAtor) {
		const total = a.obras.size;
		if (total < 3) continue;
		const [[dubladorId, n], segundo] = [...a.porDublador].map(([id, obras]) => [id, obras.size]).sort((x, y) => y[1] - x[1]);
		if (segundo && segundo[1] === n) continue;
		if (!ehVozOficial(n, total)) continue;
		if (!resultado.has(dubladorId)) resultado.set(dubladorId, []);
		resultado.get(dubladorId).push({
			id: atorId,
			nome: a.nome || "Ator",
			n,
			total
		});
	}
	for (const [id, lista] of resultado) resultado.set(id, lista.sort((x, y) => y.n - x.n || y.n / y.total - x.n / x.total || x.nome.localeCompare(y.nome, "pt-BR")).slice(0, max));
	return resultado;
}
// src/utils/personagensDaObra.js
var limparPersonagem = (texto) => String(texto || "").replace(/\s*\((?:voz|voice|vozes|voices|uncredited|não creditad[oa])\)\s*/gi, " ").replace(/\s+/g, " ").trim();
var NAO_PERSONAGEM = /^(ele|ela|eles|elas|si) mesm[oa]s?$|^(self|himself|herself|themselves)$|^vozes adicionais$|^voz$|^v[aá]rias vozes$/i;
var slugPersonagem = (nome) => paraSlug(limparPersonagem(nome)).slice(0, 80);
function rotaPersonagem(obra, nome) {
	const slug = slugPersonagem(nome);
	const [tipoChave, idChave] = String(obra?.chave || "").split(":");
	const tipo = obra?.tipo || tipoChave;
	const id = obra?.id ?? idChave;
	if (!slug || !["filme", "serie"].includes(tipo) || !id) return null;
	return {
		name: "personagem",
		params: {
			tipo,
			id: String(id),
			slug
		}
	};
}
function caminhoDoPersonagem(obra, nome) {
	const r = rotaPersonagem(obra, nome);
	return r ? `/personagem/${r.params.tipo}/${r.params.id}/${r.params.slug}` : null;
}
var chaveVoz = (d) => idDaPessoa(d) || `nome:${String(d?.nome || "").toLowerCase()}`;
function personagensDaObra(elenco = [], dubladoresDe = () => [], personagemDe = () => null) {
	const porSlug = /* @__PURE__ */ new Map();
	const vistosAtores = /* @__PURE__ */ new Set();
	const juntar = ({ nome, original, ator, dubladores, outroPapel }) => {
		const limpo = limparPersonagem(nome);
		const slug = slugPersonagem(limpo);
		if (!slug || !dubladores.length || NAO_PERSONAGEM.test(limpo)) return;
		const atual = porSlug.get(slug) || {
			slug,
			nome: limpo,
			original: "",
			atores: [],
			dubladores: [],
			imagem: null,
			outroPapel
		};
		if (original && !atual.original && limparPersonagem(original) !== limpo) atual.original = limparPersonagem(original);
		if (!atual.atores.some((a) => String(a.id) === String(ator.id))) atual.atores.push(ator);
		const vozes = new Set(atual.dubladores.map(chaveVoz));
		for (const d of dubladores) if (!vozes.has(chaveVoz(d))) {
			vozes.add(chaveVoz(d));
			atual.dubladores.push(d);
		}
		atual.imagem ||= atual.dubladores.find((d) => d?.imagem)?.imagem || null;
		atual.outroPapel = atual.outroPapel && outroPapel;
		porSlug.set(slug, atual);
	};
	for (const a of elenco || []) {
		if (!a?.id || vistosAtores.has(String(a.id))) continue;
		vistosAtores.add(String(a.id));
		const lista = dubladoresDe(a) || [];
		if (!lista.length) continue;
		const brasileiro = personagemDe(a);
		const nomeDoAtor = brasileiro || a.personagem;
		const ator = {
			id: a.id,
			nome: a.nome,
			foto: a.foto || null,
			personagem: limparPersonagem(nomeDoAtor)
		};
		const { principal, outros } = gruposPorPapel(lista, {
			personagem: nomeDoAtor,
			personagemOriginal: a.personagem
		});
		const papeis = lista.length > 0 && lista.every((d) => String(d?.id) === String(a.id)) ? String(nomeDoAtor || "").split(/\s+\/\s+/).filter(Boolean) : [nomeDoAtor];
		papeis.forEach((papel, i) => {
			const vozes = papeis.length > 1 ? principal.map((d) => ({
				...d,
				imagem: imagemDoPapelNoCredito(d, papel, i, papeis.length)
			})) : principal;
			juntar({
				nome: papel,
				original: brasileiro && papeis.length === 1 ? a.personagem : "",
				ator,
				dubladores: vozes,
				outroPapel: false
			});
		});
		for (const g of outros) juntar({
			nome: g.papel,
			ator,
			dubladores: g.dubladores,
			outroPapel: true
		});
	}
	return [...porSlug.values()];
}
var chaveDoPersonagem = (nome) => paraSlug(limparPersonagem(String(nome || "").split(/\s+\/\s+/)[0]).replace(/\s*\([^)]*\)\s*/g, " "));
var MAX_MARCANTES = 12;
var chaveFotoPersonagem = (obra, personagem, ator) => `${obra}|${personagem || ""}|${ator || ""}`;
function marcantesDoEstudio(resumo = {}, fotos = /* @__PURE__ */ new Map(), max = 12) {
	const grupos = /* @__PURE__ */ new Map();
	for (const par of Object.values(resumo.pares || {})) {
		const nome = limparPersonagem(par?.p);
		const base = chaveDoPersonagem(nome);
		if (!par?.o || !resumo.obras?.[par.o] || !base || !slugPersonagem(nome) || NAO_PERSONAGEM.test(nome)) continue;
		const chave = `${base}|${paraSlug(par.a || "")}`;
		const g = grupos.get(chave) || grupos.set(chave, {
			nome,
			nomeNaObra: nome,
			obras: /* @__PURE__ */ new Set(),
			imagem: null,
			obra: null
		}).get(chave);
		g.obras.add(par.o);
		if (nome.length < g.nome.length) g.nome = nome;
		const imagem = fotos.get(chaveFotoPersonagem(par.o, par.p, par.a));
		if (imagem && !g.imagem) Object.assign(g, {
			imagem,
			obra: par.o,
			nomeNaObra: nome
		});
	}
	const candidatos = [...grupos.values()].filter((g) => g.imagem && g.obras.size >= 2).sort((a, b) => b.obras.size - a.obras.size || a.nome.localeCompare(b.nome, "pt-BR"));
	const escolhidos = [];
	for (const g of candidatos) {
		if (escolhidos.length >= max) break;
		if (escolhidos.filter((e) => [...g.obras].some((o) => e.obras.has(o))).length < 2) escolhidos.push(g);
	}
	return escolhidos.map((g) => ({
		n: g.nome,
		k: g.nomeNaObra,
		o: g.obra,
		q: g.obras.size,
		i: g.imagem
	}));
}
// src/utils/vozes.js
var PREFIXO = {
	filme: "f",
	serie: "s"
};
var TIPO = {
	f: "filme",
	s: "serie"
};
function chaveCurta$1(chave) {
	const [tipo, id] = String(chave || "").split(":");
	return PREFIXO[tipo] && /^\d+$/.test(id || "") ? `${PREFIXO[tipo]}${id}` : null;
}
function chaveLonga(curta) {
	const tipo = TIPO[String(curta || "")[0]];
	return tipo ? `${tipo}:${String(curta).slice(1)}` : null;
}
function hashTexto(texto) {
	let h = 0x811c9dc5;
	for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619) >>> 0;
	return h;
}
function lerObrasDubladas$1(doc) {
	if (!doc || doc.versao !== 1 || typeof doc.obras !== "string") return /* @__PURE__ */ new Set();
	return new Set(doc.obras.split(" ").filter(Boolean));
}
// src/utils/creditosFicha.js
var chaveDeNome = paraComparar;
var parteDoNome = (chave, partes) => partes > 1 ? hashTexto(chave) % partes : 0;
// src/utils/creditosFichaIndice.js
var FUNCOES_FICHA = {
	direcao: "d",
	traducao: "t"
};
var estudioCurto = (estudio) => String(estudio || "").split(/\s+-\s+|\s*\(|\s*\//)[0].trim().slice(0, 60);
function creditosDaObra(curta, ficha) {
	const pessoas = {};
	const versoes = Array.isArray(ficha?.versoes) ? ficha.versoes : [];
	if (!curta) return pessoas;
	for (const v of versoes) for (const [campo, funcao] of Object.entries(FUNCOES_FICHA)) for (const nome of pessoasDaFicha(v?.[campo])) {
		const lista = pessoas[chaveDeNome(nome)] ||= [];
		if (!lista.some(([c, f]) => c === curta && f === funcao)) lista.push([
			curta,
			funcao,
			estudioCurto(v.estudio) || null,
			v.ano ? String(v.ano).slice(0, 20) : null
		]);
	}
	return pessoas;
}
var infoDaObra = (obra = {}) => obra?.titulo ? [
	String(obra.titulo).slice(0, 200),
	obra.poster || null,
	obra.ano ? String(obra.ano).slice(0, 4) : null
] : null;
var json = (texto, padrao) => {
	try {
		return JSON.parse(texto || "") ?? padrao;
	} catch {
		return padrao;
	}
};
function aplicarFichaNoIndice(docs = [], chave, ficha, obra = {}, agora = Date.now()) {
	const curta = chaveCurta$1(chave);
	if (!curta || !docs.length) return [];
	const total = Math.max(1, Number(docs[0]?.partes) || 1);
	const partes = docs.map((d) => ({
		nomes: json(d?.nomes, {}),
		obras: json(d?.obras, {}),
		mudou: false
	}));
	while (partes.length < total) partes.push({
		nomes: {},
		obras: {},
		mudou: true
	});
	const info = infoDaObra(obra) || partes.map((p) => p.obras[curta]).find(Boolean) || null;
	for (const p of partes) for (const [nome, lista] of Object.entries(p.nomes)) {
		const fica = lista.filter(([c]) => c !== curta);
		if (fica.length === lista.length) continue;
		p.mudou = true;
		if (fica.length) p.nomes[nome] = fica;
		else delete p.nomes[nome];
	}
	for (const [nome, entradas] of Object.entries(creditosDaObra(curta, ficha))) {
		const p = partes[parteDoNome(nome, total)];
		p.nomes[nome] = [...p.nomes[nome] || [], ...entradas];
		p.mudou = true;
	}
	for (const p of partes) {
		const citada = Object.values(p.nomes).some((lista) => lista.some(([c]) => c === curta));
		if (citada && info && JSON.stringify(p.obras[curta]) !== JSON.stringify(info)) {
			p.obras[curta] = info;
			p.mudou = true;
		}
		if (!citada && p.obras[curta]) {
			delete p.obras[curta];
			p.mudou = true;
		}
	}
	return partes.map((p, n) => ({
		n,
		mudou: p.mudou,
		dados: {
			versao: 1,
			nomes: JSON.stringify(p.nomes),
			obras: JSON.stringify(p.obras),
			atualizadoEm: agora
		}
	})).filter((p) => p.mudou).map(({ n, dados }) => ({
		n,
		dados
	}));
}
var idParteCreditos = (n) => n ? `creditosFicha-${n}` : "creditosFicha";
var MAXIMO_PARTE_CREDITOS = 95e4;
// src/utils/personagem.js
var ANOTACOES = [
	[/\(singing voice\)/gi, "(voz cantada)"],
	[/\(speaking voice\)/gi, "(voz falada)"],
	[/\(voice\)/gi, "(voz)"],
	[/\(uncredited\)/gi, "(não creditado)"],
	[/\(archive footage\)|\(archival footage\)/gi, "(imagens de arquivo)"],
	[/\(archive sound\)/gi, "(áudio de arquivo)"],
	[/\(credit only\)/gi, "(só nos créditos)"],
	[/\(cameo\)/gi, "(participação especial)"],
	[/\(scenes deleted\)/gi, "(cenas cortadas)"],
	[/\(rumored\)/gi, "(não confirmado)"],
	[/\(as ([^)]+)\)/gi, "(como $1)"]
];
var SI_MESMO = /^(self|himself|herself|themselves|si mesm[oa]|ele mesmo|ela mesma|eles mesmos|elas mesmas)$/i;
var ehSiMesmo = (trecho) => SI_MESMO.test(String(trecho).replace(/\s*\(.*\)\s*$/, "").trim());
var PAPEIS$1 = {
	host: "Apresentador",
	"co-host": "Coapresentador",
	presenter: "Apresentador",
	narrator: "Narrador",
	guest: "Convidado",
	"special guest": "Convidado especial",
	"musical guest": "Convidado musical",
	"guest host": "Apresentador convidado",
	judge: "Jurado",
	contestant: "Participante",
	interviewee: "Entrevistado",
	interviewer: "Entrevistador",
	"audience member": "Membro da plateia",
	"additional voices": "Vozes adicionais",
	"various characters": "Vários personagens",
	various: "Vários",
	"voice over": "Narração",
	"narrator / host": "Narrador / Apresentador"
};
function traduzirTrecho(trecho) {
	const limpo = trecho.trim();
	const m = limpo.match(/^(.*?)(\s*\(.*\))?$/);
	const papel = m?.[1]?.trim() || "";
	const resto = m?.[2] || "";
	const traduzido = PAPEIS$1[papel.toLowerCase()];
	return traduzido ? `${traduzido}${resto}` : limpo;
}
function personagemPtBr(texto) {
	if (!texto) return texto ?? null;
	let s = String(texto);
	for (const [padrao, troca] of ANOTACOES) s = s.replace(padrao, troca);
	return s.split(" / ").map((parte) => parte.split(/\s+[-–—]\s+/).filter((t) => t.trim() && !ehSiMesmo(t)).map(traduzirTrecho).join(" - ")).filter(Boolean).join(" / ");
}
function papelPrincipal(roles = []) {
	const validos = (Array.isArray(roles) ? roles : []).filter((r) => String(r?.character || "").trim());
	if (!validos.length) return null;
	return validos.reduce((melhor, r) => {
		const n = Number(r.episode_count) || 0;
		const m = Number(melhor.episode_count) || 0;
		if (n !== m) return n > m ? r : melhor;
		return String(r.character).trim().length < String(melhor.character).trim().length ? r : melhor;
	}).character;
}
var semAcento$1 = (t) => semAcentoMinusculo(t).trim();
var FIGURACAO = [
	/^(self|himself|herself|themselves|si mesmo|ele mesmo|ela mesma|eles mesmos|elas mesmas)$/,
	/\b(voices?|vozes|voz)\b/,
	/^(additional|adicionais?|outras?|outros?|others?|misc\.?|miscellaneous|various|varios|varias)\b/,
	/^(chorus|choir|coro|ensemble|crowd|multidao|extras?|figurantes?|background|uncredited|nao creditado)$/,
	/^(various|varios) (characters|personagens)$/
];
var GENERICO = /^(narrator|narrador|narradora|host|co-host|apresentador|apresentadora|coapresentador|presenter|guest|convidad[oa]|judge|jurad[oa]|announcer|locutor|locutora|interviewer|entrevistador|entrevistadora)$/;
function analisarPersonagem(texto) {
	const partes = String(texto || "").replace(/\([^)]*(\)|$)/g, " ").replace(/\[[^\]]*(\]|$)/g, " ").split(/\s*\/\s*/).map((p) => p.replace(/^(self|himself|herself|themselves)\s+[-–—]\s+/i, "").replace(/\s+/g, " ").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim()).filter(Boolean);
	const uteis = partes.filter((p) => !FIGURACAO.some((r) => r.test(semAcento$1(p))));
	return {
		nome: uteis.slice(0, 2).join(" / "),
		nomes: uteis.length,
		cortados: partes.length - uteis.length,
		generico: uteis.length > 0 && uteis.every((p) => GENERICO.test(semAcento$1(p)))
	};
}
function personagemDeDestaque(texto) {
	const { nome } = analisarPersonagem(texto);
	return nome ? personagemPtBr(nome) : "";
}
function pesoDoPersonagem(texto, vezes = 1) {
	const a = analisarPersonagem(texto);
	if (!a.nome) return -1;
	return (a.generico ? 0 : 10) + Math.min(Math.max(vezes, 1), 5) * 2 - (a.nomes > 1 ? 2 : 0) - (a.cortados ? 3 : 0);
}
function ordenarPorDestaque(lista = [], { personagem = (o) => o.personagem, obra = (o) => o.chave } = {}) {
	const obrasDoNome = /* @__PURE__ */ new Map();
	for (const o of lista) {
		const nome = semAcento$1(analisarPersonagem(personagem(o)).nome);
		if (!nome) continue;
		if (!obrasDoNome.has(nome)) obrasDoNome.set(nome, /* @__PURE__ */ new Set());
		obrasDoNome.get(nome).add(String(obra(o) ?? ""));
	}
	const peso = (o) => pesoDoPersonagem(personagem(o), obrasDoNome.get(semAcento$1(analisarPersonagem(personagem(o)).nome))?.size || 1);
	return lista.map((o, i) => ({
		o,
		i,
		p: peso(o)
	})).sort((a, b) => b.p - a.p || a.i - b.i).map((x) => x.o);
}
// src/utils/textosSeo.js
var SITE = "https://mustwatch.com.br";
var NOME_SITE = "Must Watch";
var TMDB_IMAGEM = "https://image.tmdb.org/t/p";
var comMarca = (texto) => `${texto} | ${NOME_SITE}`;
var limpo$2 = (texto) => String(texto || "").replace(/\s+/g, " ").trim();
var juntar = (nomes) => nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0] || "";
var sem = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== void 0 && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
function resumir(texto, limite = 160) {
	const t = limpo$2(texto);
	if (t.length <= limite) return t;
	const corte = t.slice(0, limite - 1);
	return `${corte.slice(0, corte.lastIndexOf(" ")) || corte}…`;
}
function imagemCompleta(caminho, tamanho = "w780") {
	if (!caminho) return "";
	return /^https?:\/\//i.test(caminho) ? caminho : `${TMDB_IMAGEM}/${tamanho}${caminho}`;
}
function canonicalDe(caminho = "/") {
	return `${SITE}${String(caminho || "/").split(/[?#]/)[0].replace(/\/+$/, "") || "/"}`;
}
var nomeComAno = (nome, ano) => ano ? `${limpo$2(nome)} (${String(ano).slice(0, 4)})` : limpo$2(nome);
var tituloDaObra = ({ nome, ano }) => comMarca(`${nomeComAno(nome, ano)}: dubladores, elenco e onde assistir`);
function descricaoDaObra({ nome, sinopse = "", vozes = [] }) {
	const destaque = vozes.filter((v) => v?.dublador).slice(0, 3).map((v) => v.personagem ? `${limpo$2(v.dublador)} (${personagemDeDestaque(v.personagem) || limpo$2(v.personagem)})` : limpo$2(v.dublador));
	return resumir(`${destaque.length ? `Dublagem de ${limpo$2(nome)}: ${juntar(destaque)}.` : `${limpo$2(nome)}: onde assistir, elenco e dublagem brasileira.`} ${limpo$2(sinopse)}`);
}
var tituloDaTemporada = ({ serie, temporada }) => comMarca(`${limpo$2(serie)}: ${temporada}ª temporada, episódios e dublagem`);
var descricaoDaTemporada = ({ serie, temporada, sinopse = "" }) => resumir(limpo$2(sinopse) || `Todos os episódios da ${temporada}ª temporada de ${limpo$2(serie)}, com elenco, dublagem brasileira e onde assistir.`);
function tituloDoEpisodio({ serie, temporada, episodio, nome }) {
	const ep = `T${temporada}E${episodio}`;
	return comMarca(nome ? `${limpo$2(serie)} ${ep}: ${limpo$2(nome)}` : `${limpo$2(serie)} ${ep}`);
}
var descricaoDoEpisodio = ({ serie, temporada, episodio, sinopse = "" }) => resumir(limpo$2(sinopse) || `Episódio ${episodio} da ${temporada}ª temporada de ${limpo$2(serie)}: elenco, dublagem e onde assistir.`);
function personagensDaVoz(obras = {}) {
	const vistos = /* @__PURE__ */ new Set();
	const lista = ordenarPorDestaque((Array.isArray(obras) ? obras : Object.values(obras && typeof obras === "object" ? obras : {})).map((o) => ({
		...o,
		personagem: personagemDeDestaque(o?.personagem)
	})).filter((o) => o.personagem && o.titulo).sort((a, b) => String(b.ano || "").localeCompare(String(a.ano || ""))).filter((o) => {
		const chave = `${o.personagem.toLowerCase()}|${o.chave || o.titulo}`;
		return vistos.has(chave) ? false : vistos.add(chave);
	}), { obra: (o) => o.chave || o.titulo });
	const porNome = /* @__PURE__ */ new Map();
	for (const o of lista) {
		const chave = o.personagem.toLowerCase();
		const atual = porNome.get(chave);
		if (!atual || String(o.titulo).length < String(atual.titulo).length) porNome.set(chave, o);
	}
	return [...porNome.values()].map((o) => ({
		personagem: o.personagem,
		titulo: limpo$2(o.titulo)
	}));
}
function vozesDoAtor(obras = {}) {
	const porVoz = /* @__PURE__ */ new Map();
	const lista = Array.isArray(obras) ? obras : Object.values(obras && typeof obras === "object" ? obras : {});
	for (const o of lista) {
		const vistos = /* @__PURE__ */ new Set();
		for (const d of Array.isArray(o?.lista) ? o.lista : []) {
			const nome = limpo$2(d?.nome);
			if (!nome || naoEhNomeDePessoa(nome)) continue;
			const chave = d.id ? `id:${d.id}` : `nome:${nome.toLowerCase()}`;
			if (vistos.has(chave)) continue;
			vistos.add(chave);
			const atual = porVoz.get(chave) || {
				id: d.id || null,
				local: d.local || null,
				nome,
				total: 0
			};
			atual.total += 1;
			porVoz.set(chave, atual);
		}
	}
	return [...porVoz.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}
var LIMITE_TITULO = 62;
function tituloDaPessoa({ nome, papel = "ator", dublador = false, personagens = [], vozes = [] }) {
	const n = limpo$2(nome);
	if (papel === "diretor") return comMarca(`${n}: filmes e séries que dirigiu`);
	if (dublador) {
		const nomes = personagens.map((p) => limpo$2(p?.personagem || p)).filter(Boolean);
		for (const qtd of [2, 1]) {
			if (nomes.length < qtd) continue;
			const texto = `${n}, voz de ${juntar(nomes.slice(0, qtd))}`;
			if (texto.length <= LIMITE_TITULO) return comMarca(texto);
		}
		return comMarca(`${n}: personagens dublados e trabalhos`);
	}
	if (vozes.length) return comMarca(`Quem dubla ${n} no Brasil? Dubladores e filmes`);
	return comMarca(`${n}: filmes, séries e dubladores no Brasil`);
}
function descricaoDaVoz(obras = {}) {
	const todos = personagensDaVoz(obras);
	if (!todos.length) return null;
	const nomes = todos.slice(0, 3).map((o) => `${o.personagem} (${o.titulo})`);
	const resto = todos.length - nomes.length;
	return `Voz brasileira de ${juntar(nomes)}${resto > 0 ? `, e de mais ${resto} ${resto === 1 ? "personagem" : "personagens"}` : ""}. Veja todos no Must Watch.`;
}
function descricaoDosDubladoresDoAtor({ nome, vozes = [] }) {
	if (!vozes.length) return null;
	const primeiras = vozes.slice(0, 3).map((v) => `${v.nome} (${v.total} ${v.total === 1 ? "título" : "títulos"})`);
	const resto = vozes.length - primeiras.length;
	return resumir(`Quem dubla ${limpo$2(nome)} no Brasil: ${juntar(primeiras)}${resto > 0 ? ` e mais ${resto}` : ""}. Veja a voz brasileira em cada filme e série no Must Watch.`);
}
function descricaoDaPessoa({ nome, papel = "ator", obras = null, biografia = "", vozes = [] }) {
	const voz = obras ? descricaoDaVoz(obras) : null;
	if (voz) return voz;
	const dubladores = papel === "diretor" ? null : descricaoDosDubladoresDoAtor({
		nome,
		vozes
	});
	if (dubladores) return dubladores;
	if (limpo$2(biografia)) return resumir(biografia);
	return papel === "diretor" ? `Filmes e séries dirigidos por ${limpo$2(nome)}, com a dublagem brasileira de cada um, no Must Watch.` : `Filmes e séries de ${limpo$2(nome)} e quem dá voz a ${limpo$2(nome)} no Brasil, no Must Watch.`;
}
var MINIMO_TITULOS_ESTUDIO = 3;
var robotsDoEstudio = (titulos = 0) => Number(titulos) >= 3 ? "index,follow" : "noindex,follow";
var tituloDoEstudio = ({ nome }) => comMarca(`${limpo$2(nome)}: estúdio de dublagem, títulos e dubladores`);
var descricaoDoEstudio = ({ nome, titulos = 0, dubladores = 0 }) => {
	const numeros = [titulos ? `${titulos} ${titulos === 1 ? "título" : "títulos"}` : "", dubladores ? `${dubladores} ${dubladores === 1 ? "dublador" : "dubladores"}` : ""].filter(Boolean);
	return resumir(`Os filmes e séries dublados pelo estúdio ${limpo$2(nome)}${numeros.length ? ` (${juntar(numeros)})` : ""} e as vozes de cada um, no Must Watch.`);
};
var tituloDaColecao = ({ nome, franquia = true }) => comMarca(`${limpo$2(nome)}: ${franquia ? "a franquia completa, em ordem," : "a coleção completa"} e quem dubla`);
function descricaoDaColecao({ nome, franquia = true, total = 0, unidade = "filmes", periodo = "", sinopse = "" }) {
	if (limpo$2(sinopse)) return resumir(sinopse);
	const quando = periodo ? ` (${periodo})` : "";
	return resumir(franquia ? `Os ${total} ${unidade} de ${limpo$2(nome)}${quando} em ordem, com a média das notas e quem dubla cada personagem, no Must Watch.` : `${limpo$2(nome)}: ${total} ${unidade}${quando} reunidos pelo Must Watch, com a média das notas e quem dubla cada personagem.`);
}
var pessoaLd = (p, papel = "ator") => sem({
	"@type": "Person",
	name: limpo$2(p?.nome),
	url: p?.id ? `${SITE}/${papel === "diretor" ? "diretor" : "ator"}/${p.id}` : void 0
});
function migalhas(itens = []) {
	return {
		"@type": "BreadcrumbList",
		itemListElement: itens.filter((i) => i?.nome).map((i, n) => sem({
			"@type": "ListItem",
			position: n + 1,
			name: limpo$2(i.nome),
			item: i.caminho ? canonicalDe(i.caminho) : void 0
		}))
	};
}
var grafo = (...blocos) => ({
	"@context": "https://schema.org",
	"@graph": blocos.filter(Boolean)
});
function esquemaObra({ tipo, id, nome, data = "", sinopse = "", imagem = "", generos = [], elenco = [], direcao = [], temporadas = null }) {
	const caminho = `/titulo/${tipo}/${id}`;
	const serie = tipo === "serie";
	return grafo(sem({
		"@type": serie ? "TVSeries" : "Movie",
		"@id": `${canonicalDe(caminho)}#obra`,
		name: limpo$2(nome),
		url: canonicalDe(caminho),
		description: resumir(sinopse, 300) || void 0,
		image: imagemCompleta(imagem) || void 0,
		[serie ? "startDate" : "datePublished"]: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : void 0,
		genre: generos.map(limpo$2).filter(Boolean),
		actor: elenco.slice(0, 10).map((p) => pessoaLd(p)),
		[serie ? "creator" : "director"]: direcao.slice(0, 5).map((p) => pessoaLd(p, "diretor")),
		numberOfSeasons: serie && temporadas ? Number(temporadas) : void 0
	}), migalhas([{
		nome: "Início",
		caminho: "/"
	}, {
		nome: limpo$2(nome),
		caminho
	}]));
}
function esquemaEpisodio({ serieId, serie, temporada, episodio, nome = "", sinopse = "", imagem = "", data = "" }) {
	const caminho = `/episodio/${serieId}/${temporada}/${episodio}`;
	return grafo(sem({
		"@type": "TVEpisode",
		name: limpo$2(nome) || `Episódio ${episodio}`,
		url: canonicalDe(caminho),
		description: resumir(sinopse, 300) || void 0,
		image: imagemCompleta(imagem) || void 0,
		episodeNumber: Number(episodio),
		datePublished: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : void 0,
		partOfSeason: {
			"@type": "TVSeason",
			seasonNumber: Number(temporada),
			url: canonicalDe(`/serie/${serieId}/temporada/${temporada}`)
		},
		partOfSeries: {
			"@type": "TVSeries",
			name: limpo$2(serie),
			url: canonicalDe(`/titulo/serie/${serieId}`)
		}
	}), migalhas([
		{
			nome: "Início",
			caminho: "/"
		},
		{
			nome: limpo$2(serie),
			caminho: `/titulo/serie/${serieId}`
		},
		{
			nome: `${temporada}ª temporada`,
			caminho: `/serie/${serieId}/temporada/${temporada}`
		},
		{
			nome: limpo$2(nome) || `Episódio ${episodio}`,
			caminho
		}
	]));
}
function esquemaTemporada({ serieId, serie, temporada, sinopse = "", imagem = "" }) {
	const caminho = `/serie/${serieId}/temporada/${temporada}`;
	return grafo(sem({
		"@type": "TVSeason",
		name: `${temporada}ª temporada`,
		seasonNumber: Number(temporada),
		url: canonicalDe(caminho),
		description: resumir(sinopse, 300) || void 0,
		image: imagemCompleta(imagem) || void 0,
		partOfSeries: {
			"@type": "TVSeries",
			name: limpo$2(serie),
			url: canonicalDe(`/titulo/serie/${serieId}`)
		}
	}), migalhas([
		{
			nome: "Início",
			caminho: "/"
		},
		{
			nome: limpo$2(serie),
			caminho: `/titulo/serie/${serieId}`
		},
		{
			nome: `${temporada}ª temporada`,
			caminho
		}
	]));
}
function esquemaPessoa({ id, nome, papel = "ator", dublador = false, imagem = "", descricao = "", nascimento = "" }) {
	const caminho = `/${papel === "diretor" ? "diretor" : "ator"}/${id}`;
	const doTmdb = /^\d+$/.test(String(id));
	return grafo(sem({
		"@type": "Person",
		"@id": `${canonicalDe(caminho)}#pessoa`,
		name: limpo$2(nome),
		url: canonicalDe(caminho),
		image: imagemCompleta(imagem, "w500") || void 0,
		description: resumir(descricao, 300) || void 0,
		birthDate: /^\d{4}-\d{2}-\d{2}$/.test(nascimento) ? nascimento : void 0,
		sameAs: doTmdb ? [`https://www.themoviedb.org/person/${id}`] : void 0
	}), migalhas(dublador && papel !== "diretor" ? [
		{
			nome: "Início",
			caminho: "/"
		},
		{
			nome: "Dubladores",
			caminho: "/dubladores"
		},
		{
			nome: limpo$2(nome),
			caminho
		}
	] : [{
		nome: "Início",
		caminho: "/"
	}, {
		nome: limpo$2(nome),
		caminho
	}]));
}
var tituloDoPersonagem = ({ nome, obra }) => comMarca(`${limpo$2(nome)} em ${limpo$2(obra)}: quem dubla no Brasil`);
function descricaoDoPersonagem({ nome, obra, vozes = [] }) {
	const primeiras = vozes.filter(Boolean).slice(0, 3).map(limpo$2);
	const resto = vozes.length - primeiras.length;
	if (!primeiras.length) return resumir(`${limpo$2(nome)} em ${limpo$2(obra)}: a dublagem brasileira no Must Watch.`);
	return resumir(`A voz brasileira de ${limpo$2(nome)} em ${limpo$2(obra)}: ${juntar(primeiras)}${resto > 0 ? ` e mais ${resto}` : ""}. Veja os dubladores, o estúdio e os outros personagens no Must Watch.`);
}
function esquemaPersonagem({ caminho, nome, obra = {}, vozes = [], atores = [] }) {
	const caminhoObra = `/titulo/${obra.tipo}/${obra.id}`;
	return grafo(sem({
		"@type": "WebPage",
		"@id": `${canonicalDe(caminho)}#pagina`,
		name: `${limpo$2(nome)} em ${limpo$2(obra.nome)}`,
		url: canonicalDe(caminho),
		about: sem({
			"@type": obra.tipo === "serie" ? "TVSeries" : "Movie",
			name: limpo$2(obra.nome),
			url: canonicalDe(caminhoObra)
		}),
		mentions: [...vozes.filter((v) => v?.nome && v?.caminho).map((v) => ({
			"@type": "Person",
			name: limpo$2(v.nome),
			url: canonicalDe(v.caminho)
		})), ...atores.filter((a) => a?.nome && a?.id).map((a) => ({
			"@type": "Person",
			name: limpo$2(a.nome),
			url: canonicalDe(`/ator/${a.id}`)
		}))]
	}), migalhas([
		{
			nome: "Início",
			caminho: "/"
		},
		{
			nome: limpo$2(obra.nome),
			caminho: caminhoObra
		},
		{
			nome: limpo$2(nome),
			caminho
		}
	]));
}
function esquemaEstudio({ id, nome }) {
	const caminho = `/estudio/${id}`;
	return grafo(sem({
		"@type": "Organization",
		"@id": `${canonicalDe(caminho)}#estudio`,
		name: limpo$2(nome),
		url: canonicalDe(caminho),
		description: `Estúdio de dublagem ${limpo$2(nome)}`
	}), migalhas([
		{
			nome: "Início",
			caminho: "/"
		},
		{
			nome: "Estúdios",
			caminho: "/estudios"
		},
		{
			nome: limpo$2(nome),
			caminho
		}
	]));
}
function esquemaColecao({ caminho, nome, descricao = "", imagem = "", titulos = [], numerada = false }) {
	const itens = titulos.filter((t) => /^(filme|serie):\d+$/.test(String(t?.chave || "")) && t.titulo).slice(0, 50);
	return grafo(sem({
		"@type": "ItemList",
		"@id": `${canonicalDe(caminho)}#colecao`,
		name: limpo$2(nome),
		description: limpo$2(descricao),
		url: canonicalDe(caminho),
		image: imagemCompleta(imagem, "w1280"),
		numberOfItems: titulos.length,
		itemListOrder: numerada ? "https://schema.org/ItemListOrderAscending" : "https://schema.org/ItemListUnordered",
		itemListElement: itens.map((t, n) => {
			const [tipo, id] = t.chave.split(":");
			return {
				"@type": "ListItem",
				position: n + 1,
				name: limpo$2(t.titulo),
				url: canonicalDe(`/titulo/${tipo}/${id}`)
			};
		})
	}), migalhas([{
		nome: "Início",
		caminho: "/"
	}, {
		nome: limpo$2(nome),
		caminho
	}]));
}
// src/utils/indiceEstudios.js
var VERSAO_INDICE_ESTUDIOS = 1;
var texto$1 = (v, max) => String(v || "").trim().slice(0, max);
function entradaDoEstudio(dados = {}) {
	const nome = limparNomeEstudio(dados?.nome);
	const id = slugEstudio(nome);
	if (!id) return null;
	return {
		id,
		nome,
		desativado: dados?.desativado === true,
		logo: texto$1(dados?.logo, 500),
		localizacao: texto$1(dados?.localizacao, 160),
		fundacao: texto$1(dados?.fundacao, 80),
		situacao: dados?.situacao === "encerrado" ? "encerrado" : "ativo"
	};
}
var numero = (v) => Math.max(0, Math.floor(Number(v) || 0));
var linha = (e) => [
	e.id,
	e.nome,
	e.logo || "",
	e.localizacao || "",
	e.fundacao || "",
	e.situacao === "encerrado" ? 1 : 0,
	numero(e.obras),
	numero(e.vozes)
];
var daLinha = ([id, nome, logo, localizacao, fundacao, encerrado, obras, vozes]) => ({
	id,
	nome,
	desativado: false,
	logo: logo || "",
	localizacao: localizacao || "",
	fundacao: fundacao || "",
	situacao: encerrado ? "encerrado" : "ativo",
	obras: numero(obras),
	vozes: numero(vozes)
});
var documento = (entradas, agora, apelidos = {}, epocas = {}) => {
	const ordenadas = [...entradas].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
	return {
		versao: 1,
		atualizadoEm: agora,
		total: ordenadas.length,
		dados: JSON.stringify(ordenadas.map(linha)),
		apelidos,
		epocas
	};
};
function epocasDoEstudio(id, nomesAntigos = []) {
	const saida = {};
	for (const texto of Array.isArray(nomesAntigos) ? nomesAntigos : []) {
		const n = lerNomeAntigo(texto);
		const antigo = n?.periodo && slugEstudio(n.nome);
		if (antigo && antigo !== id) saida[antigo] = [id, n.periodo];
	}
	return saida;
}
function lerApelidosEstudios(doc) {
	const a = doc?.apelidos;
	if (!a || typeof a !== "object") return {};
	return Object.fromEntries(Object.entries(a).filter(([, v]) => Array.isArray(v) && v[0]));
}
function estudioCanonico(nome, apelidos = {}, nomePorId = /* @__PURE__ */ new Map()) {
	const limpo = semLixoDeModelo(nome);
	if (!limpo) return null;
	let id = slugEstudio(limparNomeEstudio(limpo) || limpo);
	const vistos = /* @__PURE__ */ new Set();
	while (apelidos[id] && !vistos.has(id) && vistos.size < 5) {
		vistos.add(id);
		id = apelidos[id][0];
	}
	return vistos.size ? nomePorId.get(id) || limpo : limpo;
}
function montarIndiceEstudios(docs = [], agora = Date.now(), contagens = {}) {
	const porId = /* @__PURE__ */ new Map();
	const apelidos = {};
	const epocas = {};
	for (const d of docs) {
		const e = entradaDoEstudio(d?.dados);
		if (!e) continue;
		if (d.dados?.desativado !== true) Object.assign(epocas, epocasDoEstudio(e.id, d.dados?.nomesAntigos));
		if (d.dados?.desativado === true && d.dados?.aliasDe) apelidos[e.id] = [String(d.dados.aliasDe), e.nome];
		const anterior = porId.get(e.id);
		if (!anterior || anterior.desativado && !e.desativado) porId.set(e.id, e);
	}
	const comNumeros = [...porId.values()].filter((e) => !e.desativado).map((e) => ({
		...e,
		obras: numero(contagens?.[e.id]?.obras),
		vozes: numero(contagens?.[e.id]?.vozes)
	}));
	for (const id of Object.keys(apelidos)) if (comNumeros.some((e) => e.id === id)) delete apelidos[id];
	return documento(comNumeros, agora, apelidos, epocas);
}
function lerIndiceEstudios(doc) {
	if (!doc || Number(doc.versao) !== 1 || typeof doc.dados !== "string") return [];
	try {
		const linhas = JSON.parse(doc.dados);
		return Array.isArray(linhas) ? linhas.filter((l) => Array.isArray(l) && l[0] && l[1]).map(daLinha) : [];
	} catch {
		return [];
	}
}
function aplicarNoIndiceEstudios(doc, mudancas = [], agora = Date.now()) {
	const porId = new Map(lerIndiceEstudios(doc).map((e) => [e.id, e]));
	const apelidos = { ...lerApelidosEstudios(doc) };
	const epocas = Object.fromEntries(Object.entries(doc?.epocas && typeof doc.epocas === "object" ? doc.epocas : {}).filter(([, v]) => Array.isArray(v) && v[0] && v[1]));
	const trocarEpocas = (id, nomes) => {
		for (const [k, v] of Object.entries(epocas)) if (v[0] === id) delete epocas[k];
		Object.assign(epocas, epocasDoEstudio(id, nomes));
	};
	for (const m of mudancas) {
		if (m?.apelido?.de && m.apelido.para) {
			apelidos[m.apelido.de] = [String(m.apelido.para), String(m.apelido.nome || m.apelido.de)];
			continue;
		}
		if (!m?.id) continue;
		if (!m.remover) delete apelidos[m.id];
		if (m.remover) {
			porId.delete(m.id);
			trocarEpocas(m.id, []);
			continue;
		}
		if (m.nomesAntigos !== void 0) trocarEpocas(m.id, m.nomesAntigos);
		const atual = porId.get(m.id) || {
			id: m.id,
			nome: "",
			logo: "",
			localizacao: "",
			fundacao: "",
			situacao: "ativo"
		};
		const junto = { ...atual };
		for (const campo of [
			"nome",
			"logo",
			"localizacao",
			"fundacao",
			"situacao"
		]) if (m[campo] !== void 0) junto[campo] = m[campo];
		const e = entradaDoEstudio({
			...junto,
			nome: junto.nome || m.id
		});
		if (e) porId.set(m.id, {
			...e,
			id: m.id,
			obras: numero(atual.obras),
			vozes: numero(atual.vozes)
		});
	}
	return documento([...porId.values()], agora, apelidos, epocas);
}
// src/utils/mapaDoSite.js
var MAXIMO_POR_ARQUIVO = 4e4;
var PAGINAS_FIXAS = [
	"/",
	"/dubladores",
	"/estudios",
	"/redublagens",
	"/premios",
	"/sobre",
	"/instalar"
];
var escapar = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var CABECALHO = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
function urlset(caminhos = []) {
	return `${CABECALHO}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${caminhos.map((c) => `<url><loc>${escapar(`${SITE}${c}`)}</loc></url>`).join("\n")}\n</urlset>\n`;
}
function indiceDeMapas(arquivos = []) {
	return `${CABECALHO}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${arquivos.map((a) => `<sitemap><loc>${escapar(`${SITE}/${a}`)}</loc></sitemap>`).join("\n")}\n</sitemapindex>\n`;
}
function caminhosDosTitulos(doc) {
	return [...lerObrasDubladas$1(doc)].map(chaveLonga).filter(Boolean).map((chave) => `/titulo/${chave.replace(":", "/")}`);
}
function caminhosDasPessoas(docs = []) {
	return { vozes: docs.filter(Boolean).flatMap(lerIndiceBusca).filter((p) => p.id && p.obras > 0).sort((a, b) => b.obras - a.obras).map((p) => `/ator/${encodeURIComponent(p.id)}`) };
}
function caminhosDosEstudios(doc, minimo = 3) {
	return lerIndiceEstudios(doc).filter((e) => e.obras >= minimo).sort((a, b) => b.obras - a.obras).map((e) => `/estudio/${e.id}`);
}
function caminhosDasColecoes(doc) {
	const caminhos = Object.values(doc?.itens || {}).filter((e) => e?.slug).sort((a, b) => (a.ordem ?? 1e400) - (b.ordem ?? 1e400) || String(a.slug).localeCompare(String(b.slug))).map((e) => Number(e.tmdb) > 0 ? `/franquia/${Number(e.tmdb)}` : /^[a-z0-9-]{1,80}$/.test(e.slug) ? `/colecao/${e.slug}` : null).filter(Boolean);
	return [...new Set(caminhos)];
}
var partesDe = (total, maximo = MAXIMO_POR_ARQUIVO) => Math.max(1, Math.ceil(total / maximo));
var parteDaLista = (lista, n, maximo = MAXIMO_POR_ARQUIVO) => lista.slice((n - 1) * maximo, n * maximo);
function arquivosDoMapa({ titulos = 0, vozes = 0 } = {}, maximo = MAXIMO_POR_ARQUIVO) {
	return [
		"sitemap-paginas.xml",
		...Array.from({ length: partesDe(titulos, maximo) }, (_, i) => `sitemap-titulos-${i + 1}.xml`),
		...Array.from({ length: partesDe(vozes, maximo) }, (_, i) => `sitemap-vozes-${i + 1}.xml`),
		"sitemap-estudios.xml",
		"sitemap-colecoes.xml"
	];
}
function arquivoDoCaminho(caminho) {
	const nome = String(caminho || "").split("?")[0].replace(/^\/+/, "");
	if (nome === "sitemap.xml") return { tipo: "indice" };
	if (nome === "sitemap-paginas.xml") return { tipo: "paginas" };
	if (nome === "sitemap-estudios.xml") return { tipo: "estudios" };
	if (nome === "sitemap-colecoes.xml") return { tipo: "colecoes" };
	const m = /^sitemap-(titulos|vozes)-([1-9]\d{0,2})\.xml$/.exec(nome);
	return m ? {
		tipo: m[1],
		parte: Number(m[2])
	} : null;
}
// src/services/tmdb/imagens.js
var BASE_IMAGEM$1 = "https://image.tmdb.org/t/p/";
var montarSrcset = (caminho, larguras) => !caminho || /^https?:\/\//i.test(caminho) ? null : larguras.map((w) => `${BASE_IMAGEM$1}w${w}${caminho} ${w}w`).join(", ");
var srcsetFundo = (caminho) => montarSrcset(caminho, [780, 1280]);
var srcsetBanner = (caminho) => !caminho || /^https?:\/\//i.test(caminho) ? null : `${BASE_IMAGEM$1}w780${caminho} 780w, ${BASE_IMAGEM$1}w1280${caminho} 1280w, ${BASE_IMAGEM$1}original${caminho} 1920w`;
var SIZES_CENA = "max(100vw, 107vh)";
// src/utils/numeros.js
var LOCAL = "pt-BR";
var formatadores = /* @__PURE__ */ new Map();
function formatador(min, max) {
	const chave = `${min}:${max}`;
	if (!formatadores.has(chave)) formatadores.set(chave, new Intl.NumberFormat(LOCAL, {
		minimumFractionDigits: min,
		maximumFractionDigits: max
	}));
	return formatadores.get(chave);
}
var valor = (n) => Number.isFinite(Number(n)) ? Number(n) : 0;
var decimal = (n, casas = 1) => formatador(casas, casas).format(valor(n));
function nomeDaFranquia(nome) {
	return String(nome || "").replace(/\s*[:\-–—]\s*cole[cç][aã]o\s*$/i, "").replace(/^cole[cç][aã]o\s+(?:d[aeo]s?\s+)?/i, "").replace(/\s+collection$/i, "").trim();
}
function jaLancou(titulo, hoje = /* @__PURE__ */ new Date()) {
	if (titulo?.data) return titulo.data <= hoje.toISOString().slice(0, 10);
	if (titulo?.ano) return Number(titulo.ano) <= hoje.getUTCFullYear();
	return false;
}
var anoDe = (t) => Number(String(t?.data || t?.ano || "").slice(0, 4)) || null;
var comNotaValida = (titulos = []) => titulos.filter((f) => f?.nota && (f.votos === null || f.votos === void 0 || f.votos >= 20));
var media = (numeros) => numeros.length ? numeros.reduce((s, n) => s + n, 0) / numeros.length : null;
var umaCasa = (n) => n === null ? null : Math.round(n * 10) / 10;
var mediaDasNotas = (titulos = []) => umaCasa(media(comNotaValida(titulos).map((f) => f.nota)));
function periodoDe(titulos = []) {
	const anos = titulos.map(anoDe).filter(Boolean);
	return anos.length ? {
		inicio: Math.min(...anos),
		fim: Math.max(...anos)
	} : null;
}
var textoDoPeriodo = (periodo) => !periodo ? "" : periodo.inicio === periodo.fim ? String(periodo.inicio) : `${periodo.inicio} – ${periodo.fim}`;
function unidadeDosTitulos(chavesOuItens = []) {
	const tipoDe = (c) => typeof c === "string" ? c.split(":")[0] : c?.tipo || String(c?.chave || "").split(":")[0];
	const tipos = new Set(chavesOuItens.map(tipoDe).filter(Boolean));
	if (tipos.size === 1 && tipos.has("filme")) return {
		um: "filme",
		varios: "filmes",
		rotulo: "Filmes",
		cabecalho: "Os filmes"
	};
	if (tipos.size === 1 && tipos.has("serie")) return {
		um: "série",
		varios: "séries",
		rotulo: "Séries",
		cabecalho: "As séries"
	};
	return {
		um: "título",
		varios: "títulos",
		rotulo: "Títulos",
		cabecalho: "Os títulos"
	};
}
var notaDecimal = (n) => decimal(n, 1);
function linhaDaColecao({ total = 0, unidade = null, periodo = null, media: nota = null } = {}) {
	const u = unidade || unidadeDosTitulos([]);
	return [
		`${total} ${total === 1 ? u.um : u.varios}`,
		textoDoPeriodo(periodo),
		nota ? `nota média ${notaDecimal(nota)}` : ""
	].filter(Boolean).join(" · ");
}
// src/utils/paginaServidor.js
var MAX_ELENCO$1 = 20;
var MAX_LISTA = 120;
var escaparHtml = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var limpo$1 = (t) => String(t || "").replace(/\s+/g, " ").trim();
var link = (href, texto) => href ? `<a href="${escaparHtml(href)}">${escaparHtml(texto)}</a>` : escaparHtml(texto);
var lista = (itens) => itens.length ? `<ul>${itens.map((i) => `<li>${i}</li>`).join("")}</ul>` : "";
var secao$1 = (titulo, corpo) => corpo ? `<h2>${escaparHtml(titulo)}</h2>${corpo}` : "";
var paragrafo = (t) => limpo$1(t) ? `<p>${escaparHtml(limpo$1(t))}</p>` : "";
function caminhoDaPessoa(p) {
	const id = p?.id && /^\d+$/.test(String(p.id)) ? String(p.id) : typeof p?.local === "string" && p.local.startsWith("mw-") ? p.local : idLocalDe(p?.nome);
	return id ? `/ator/${encodeURIComponent(id)}` : null;
}
var caminhoDaObra = (chave) => {
	const [tipo, id] = String(chave || "").split(":");
	return (tipo === "filme" || tipo === "serie") && /^\d+$/.test(id || "") ? `/titulo/${tipo}/${id}` : null;
};
function moldura(corpo, trilha = []) {
	return `<div class="ssr"><nav class="ssr-trilha">${[link("/", "Must Watch"), ...trilha.map(([href, texto]) => link(href, texto))].join(" › ")}</nav>${corpo}<footer class="ssr-rodape">${[
		link("/dubladores", "Dubladores"),
		link("/estudios", "Estúdios de dublagem"),
		link("/redublagens", "Redublagens"),
		link("/premios", "Premiações"),
		link("/sobre", "Sobre o Must Watch")
	].join(" · ")}</footer></div>`;
}
var dubladoresDe = (valor) => (Array.isArray(valor?.lista) ? valor.lista : valor?.nome ? [valor] : []).filter((d) => d?.nome);
function htmlDaObra({ tipo, id = null, nome, ano, sinopse = "", generos = [], elenco = [], direcao = [], atores = {}, ficha = null, fundo = null, franquia = null }) {
	const serie = tipo === "serie";
	const meta = [
		serie ? "Série" : "Filme",
		ano,
		generos.filter(Boolean).join(", ")
	].filter(Boolean).join(" · ");
	const topo = topoDaObra({
		serie,
		nome,
		ano,
		generos,
		fundo
	});
	const obra = {
		tipo,
		id
	};
	const vozes = elenco.filter((a) => dubladoresDe(atores?.[String(a.id)]).length).slice(0, MAX_LISTA).map((a) => {
		const personagem = personagemDeDestaque(a.personagem) || limpo$1(a.personagem);
		const quem = dubladoresDe(atores[String(a.id)]).map((d) => link(caminhoDaPessoa(d), limpo$1(d.nome))).join(", ");
		return `${link(`/ator/${a.id}`, limpo$1(a.nome))}${personagem ? ` (${link(caminhoDoPersonagem(obra, personagem), personagem)})` : ""} — voz de ${quem}`;
	});
	const fichas = (Array.isArray(ficha?.versoes) ? ficha.versoes : []).map((v) => {
		const partes = [];
		const estudio = limpo$1(String(v?.estudio || "").split(/\s+-\s+|\s*\(|\s*\//)[0]);
		if (estudio) partes.push(`Estúdio: ${link(slugEstudio(estudio) ? `/estudio/${slugEstudio(estudio)}` : null, estudio)}`);
		if (v?.ano) partes.push(`Ano: ${escaparHtml(String(v.ano))}`);
		if (limpo$1(v?.direcao)) partes.push(`Direção de dublagem: ${escaparHtml(limpo$1(v.direcao))}`);
		if (limpo$1(v?.traducao)) partes.push(`Tradução: ${escaparHtml(limpo$1(v.traducao))}`);
		return partes.join(" · ");
	}).filter(Boolean);
	return topo + moldura([
		topo ? "" : `<h1>${escaparHtml(limpo$1(nome))}${ano ? ` (${escaparHtml(String(ano))})` : ""}</h1>`,
		topo ? "" : `<p class="ssr-meta">${escaparHtml(meta)}</p>`,
		paragrafo(sinopse),
		franquia?.id && nomeDaFranquia(franquia.nome) ? `<p>Faz parte da franquia ${link(`/franquia/${Number(franquia.id)}`, nomeDaFranquia(franquia.nome))}</p>` : "",
		secao$1("Dublagem brasileira", lista(vozes) + lista(fichas)),
		secao$1("Elenco", lista(elenco.slice(0, MAX_ELENCO$1).map((a) => {
			const personagem = personagemDeDestaque(a.personagem) || limpo$1(a.personagem);
			return `${link(`/ator/${a.id}`, limpo$1(a.nome))}${personagem ? ` como ${escaparHtml(personagem)}` : ""}`;
		}))),
		secao$1(serie ? "Criação" : "Direção", lista(direcao.slice(0, 8).map((p) => link(`/diretor/${p.id}`, limpo$1(p.nome)))))
	].join(""));
}
var BASE_IMAGEM = "https://image.tmdb.org/t/p/";
function topoDaObra({ serie, nome, ano, generos = [], fundo }) {
	if (!fundo || !/^\/[\w.-]+$/.test(fundo)) return "";
	const resumo = [ano, generos.filter(Boolean).slice(0, 3).join(", ")].filter(Boolean).join(" · ");
	return [
		"<header class=\"ssr-topo-titulo\">",
		`<picture><source media="(min-width: 561px)" srcset="${srcsetBanner(fundo)}" sizes="${SIZES_CENA}">`,
		`<img class="ssr-cena" src="${BASE_IMAGEM}w780${fundo}" srcset="${srcsetFundo(fundo)}" sizes="100vw" width="1280" height="720" fetchpriority="high" alt=""></picture>`,
		"<div class=\"ssr-topo-info\">",
		`<span class="ssr-chip">${serie ? "Série" : "Filme"}</span>`,
		`<h1>${escaparHtml(limpo$1(nome))}</h1>`,
		resumo ? `<p class="ssr-meta">${escaparHtml(resumo)}</p>` : "",
		"</div></header>"
	].join("");
}
function htmlDoPersonagem({ personagem, obra, outros = [] }) {
	const caminhoObra = `/titulo/${obra.tipo}/${obra.id}`;
	const nomeObra = `${limpo$1(obra.nome)}${obra.ano ? ` (${String(obra.ano)})` : ""}`;
	const vozes = personagem.dubladores.slice(0, MAX_LISTA).map((d) => {
		const estudio = limpo$1(String(d?.estudio || "").split(/\s+-\s+|\s*\(|\s*\//)[0]);
		return `${link(caminhoDaPessoa(d), limpo$1(d.nome))}${estudio ? ` — ${link(slugEstudio(estudio) ? `/estudio/${slugEstudio(estudio)}` : null, estudio)}` : ""}`;
	});
	const atores = personagem.atores.filter((a) => a.nome).map((a) => link(/^\d+$/.test(String(a.id)) ? `/ator/${a.id}` : null, limpo$1(a.nome)));
	return moldura([
		`<h1>${escaparHtml(limpo$1(personagem.nome))}</h1>`,
		`<p class="ssr-meta">Em ${link(caminhoObra, limpo$1(obra.nome))}${obra.ano ? ` (${escaparHtml(String(obra.ano))})` : ""}${personagem.original ? ` · no original, ${escaparHtml(limpo$1(personagem.original))}` : ""}</p>`,
		vozes.length ? `<p>No Brasil, ${escaparHtml(limpo$1(personagem.nome))} é dublado por ${personagem.dubladores.slice(0, 3).map((d) => escaparHtml(limpo$1(d.nome))).join(", ")}.</p>` : "",
		secao$1("Vozes no Brasil", lista(vozes)),
		secao$1("No original", lista(atores)),
		secao$1(`Outros personagens de ${limpo$1(obra.nome)}`, lista(outros.slice(0, MAX_ELENCO$1).map((o) => link(o.caminho, limpo$1(o.nome)))))
	].join(""), [[caminhoObra, nomeObra]]);
}
function htmlDaPessoa({ nome, descricao = "", biografia = "", obras = {}, vozes = [] }) {
	const dubladores = vozes.slice(0, MAX_LISTA).map((v) => {
		const caminho = caminhoDaPessoa(v);
		return `${caminho ? link(caminho, limpo$1(v.nome)) : escaparHtml(limpo$1(v.nome))} — ${v.total} ${v.total === 1 ? "título" : "títulos"}`;
	});
	const vistos = /* @__PURE__ */ new Set();
	const itens = Object.values(obras && typeof obras === "object" ? obras : {}).filter((o) => o?.titulo && caminhoDaObra(o.chave)).sort((a, b) => String(b.ano || "").localeCompare(String(a.ano || ""))).filter((o) => {
		const chave = `${o.chave}|${o.personagem || ""}`;
		return vistos.has(chave) ? false : vistos.add(chave);
	}).slice(0, MAX_LISTA).map((o) => {
		const personagem = personagemDeDestaque(o.personagem);
		const ator = limpo$1(o.atorNome);
		const nomePapel = personagem ? link(caminhoDoPersonagem({ chave: o.chave }, personagem), personagem) : "";
		const papel = personagem ? ` — ${nomePapel}${ator ? ` (${escaparHtml(ator)})` : ""}` : ator ? ` — dublando ${escaparHtml(ator)}` : "";
		return `${link(caminhoDaObra(o.chave), limpo$1(o.titulo))}${o.ano ? ` (${escaparHtml(String(o.ano).slice(0, 4))})` : ""}${papel}`;
	});
	return moldura([
		`<h1>${escaparHtml(limpo$1(nome))}</h1>`,
		paragrafo(descricao),
		limpo$1(biografia) && limpo$1(biografia) !== limpo$1(descricao) ? paragrafo(biografia) : "",
		secao$1("Personagens dublados", lista(itens)),
		secao$1(`Quem dubla ${limpo$1(nome)} no Brasil`, lista(dubladores))
	].join(""), itens.length ? [["/dubladores", "Dubladores"]] : []);
}
function obrasEVozesDoEstudio(partes = []) {
	const obras = /* @__PURE__ */ new Map();
	const dubladores = /* @__PURE__ */ new Map();
	for (const p of partes) {
		for (const [chave, o] of Object.entries(p?.obras || {})) if (o?.titulo && caminhoDaObra(chave)) obras.set(chave, o);
		for (const [id, d] of Object.entries(p?.dubladores || {})) if (d?.nome) dubladores.set(id, d);
	}
	return {
		obras,
		dubladores
	};
}
function htmlDoEstudio({ nome, descricao = "", partes = [] }) {
	const { obras, dubladores } = obrasEVozesDoEstudio(partes);
	const titulos = [...obras.entries()].sort(([, a], [, b]) => String(b.ano || "").localeCompare(String(a.ano || ""))).slice(0, MAX_LISTA).map(([chave, o]) => `${link(caminhoDaObra(chave), limpo$1(o.titulo))}${o.ano ? ` (${escaparHtml(String(o.ano).slice(0, 4))})` : ""}`);
	const vozes = [...dubladores.entries()].sort(([, a], [, b]) => String(a.nome).localeCompare(String(b.nome), "pt-BR")).slice(0, MAX_LISTA).map(([id, d]) => link(caminhoDaPessoa({
		id: /^\d+$/.test(id) ? id : null,
		local: id,
		nome: d.nome
	}), limpo$1(d.nome)));
	const marcantes = (partes.find((p) => Array.isArray(p?.marcantes))?.marcantes || []).map((m) => {
		const caminho = caminhoDoPersonagem({ chave: m?.o }, m?.k);
		const titulo = limpo$1(obras.get(m?.o)?.titulo);
		return caminho ? `${link(caminho, limpo$1(m.n || m.k))}${titulo ? ` em ${escaparHtml(titulo)}` : ""}` : "";
	}).filter(Boolean);
	return moldura([
		`<h1>${escaparHtml(limpo$1(nome))}</h1>`,
		"<p class=\"ssr-meta\">Estúdio de dublagem</p>",
		paragrafo(descricao),
		secao$1("Personagens marcantes", lista(marcantes)),
		secao$1("Títulos dublados", lista(titulos)),
		secao$1("Dubladores", lista(vozes))
	].join(""), [["/estudios", "Estúdios de dublagem"]]);
}
function htmlDaColecao({ nome, rotulo = "Franquia", linha = "", descricao = "", cabecalho = "Os títulos", titulos = [], numerada = false }) {
	const itens = titulos.slice(0, MAX_LISTA).map((t) => `${link(caminhoDaObra(t.chave), limpo$1(t.titulo))}${t.ano ? ` (${escaparHtml(String(t.ano).slice(0, 4))})` : ""}`);
	const listaDosTitulos = itens.length ? numerada ? `<ol>${itens.map((i) => `<li>${i}</li>`).join("")}</ol>` : lista(itens) : "";
	return moldura([
		`<h1>${escaparHtml(limpo$1(nome))}</h1>`,
		`<p class="ssr-meta">${escaparHtml([rotulo, linha].filter(Boolean).join(" · "))}</p>`,
		paragrafo(descricao),
		secao$1(cabecalho, listaDosTitulos)
	].join(""));
}
function htmlDaTemporada({ serieId, serie, temporada, sinopse = "", episodios = [] }) {
	const itens = episodios.slice(0, MAX_LISTA).map((e) => link(`/episodio/${serieId}/${temporada}/${e.numero}`, `${e.numero}. ${limpo$1(e.nome) || `Episódio ${e.numero}`}`));
	return moldura([
		`<h1>${escaparHtml(limpo$1(serie))}: ${escaparHtml(String(temporada))}ª temporada</h1>`,
		paragrafo(sinopse),
		secao$1("Episódios", lista(itens))
	].join(""), [[`/titulo/serie/${serieId}`, limpo$1(serie)]]);
}
function htmlDoEpisodio({ serieId, serie, temporada, episodio, nome = "", sinopse = "" }) {
	return moldura([`<h1>${escaparHtml(limpo$1(serie))} T${escaparHtml(String(temporada))}E${escaparHtml(String(episodio))}${limpo$1(nome) ? `: ${escaparHtml(limpo$1(nome))}` : ""}</h1>`, paragrafo(sinopse)].join(""), [[`/titulo/serie/${serieId}`, limpo$1(serie)], [`/serie/${serieId}/temporada/${temporada}`, `${temporada}ª temporada`]]);
}
var vozesDaDublagem = (elenco = [], atores = {}) => elenco.map((a) => ({
	dublador: dubladoresDe(atores?.[String(a.id)])[0]?.nome,
	personagem: atores?.[String(a.id)]?.personagem || a.personagem
})).filter((v) => v.dublador).slice(0, 8);
function preloadDaFoto(foto) {
	const atributos = "rel=\"preload\" as=\"image\" fetchpriority=\"high\" referrerpolicy=\"no-referrer\"";
	if (typeof foto !== "string") return "";
	if (/^\/[\w.-]+$/.test(foto)) {
		const base = "https://image.tmdb.org/t/p/";
		return `<link ${atributos} imagesrcset="${[
			185,
			342,
			500,
			780
		].map((w) => `${base}w${w}${foto} ${w}w`).join(", ")}" imagesizes="(max-width: 560px) 100vw, 260px">`;
	}
	if (/^https:\/\/[^\s"'<>]+$/.test(foto)) return `<link ${atributos} href="${foto}">`;
	return "";
}
function preloadDoTopo(fundo) {
	if (!fundo || !/^\/[\w.-]+$/.test(fundo)) return "";
	const atributos = "rel=\"preload\" as=\"image\" fetchpriority=\"high\"";
	return [`<link ${atributos} media="(max-width: 560px)" imagesrcset="${srcsetFundo(fundo)}" imagesizes="100vw">`, `<link ${atributos} media="(min-width: 561px)" imagesrcset="${srcsetBanner(fundo)}" imagesizes="${SIZES_CENA}">`].join("\n");
}
// src/utils/dadosIniciais.js
var ID_DADOS_INICIAIS = "dados-iniciais";
var BASE_TMDB = "https://api.themoviedb.org/3";
function pedidoDetalhesTmdb(tipo, id) {
	const serie = tipo === "serie";
	return {
		caminho: `${serie ? "tv" : "movie"}/${id}`,
		params: {
			append_to_response: serie ? "credits,aggregate_credits,content_ratings,watch/providers,external_ids,videos,alternative_titles,images,keywords" : "credits,release_dates,watch/providers,videos,alternative_titles,images,keywords",
			include_video_language: "pt,en,null",
			include_image_language: "null,pt,en"
		}
	};
}
function chaveTmdb(caminho, params = {}, lingua = "pt-BR") {
	const url = new URL(`${BASE_TMDB}/${caminho}`);
	if (lingua) url.searchParams.set("language", lingua);
	for (const [k, v] of Object.entries(params)) if (v !== void 0 && v !== null && v !== "") url.searchParams.set(k, v);
	return url.toString();
}
var DIRECAO = [
	"Director",
	"Series Director",
	"Additional Director"
];
var ROTEIRO = [
	"Writer",
	"Screenplay",
	"Teleplay",
	"Story",
	"Story by",
	"Original Story",
	"Adaptation",
	"Creator",
	"Novel",
	"Author"
];
var DA_EQUIPE = /* @__PURE__ */ new Set([...DIRECAO, ...ROTEIRO]);
var so = (obj, campos) => Object.fromEntries(campos.filter((c) => obj?.[c] !== void 0).map((c) => [c, obj[c]]));
var cenaBoa = (b) => b?.file_path && !b.iso_639_1 && b.width >= 1280 && Math.abs(Number(b.aspect_ratio) - 1.778) < .05;
var porVotos = (a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.vote_count || 0) - (a.vote_count || 0);
var PAISES = ["BR", "US"];
function enxugarCreditos(c) {
	if (!c) return c;
	return {
		cast: (c.cast || []).slice(0, 200).map((p) => ({
			...so(p, [
				"id",
				"name",
				"original_name",
				"character",
				"profile_path",
				"order",
				"gender",
				"known_for_department",
				"popularity",
				"total_episode_count",
				"episode_count"
			]),
			...Array.isArray(p.roles) ? { roles: p.roles.map((r) => so(r, ["character", "episode_count"])) } : {}
		})),
		crew: (c.crew || []).filter((p) => DA_EQUIPE.has(p.job) || (p.jobs || []).some((j) => DA_EQUIPE.has(j.job))).map((p) => ({
			...so(p, [
				"id",
				"name",
				"job",
				"department",
				"profile_path",
				"total_episode_count"
			]),
			...Array.isArray(p.jobs) ? { jobs: p.jobs.map((j) => so(j, ["job", "episode_count"])) } : {}
		}))
	};
}
function enxugarDetalhes(d) {
	if (!d || typeof d !== "object") return d;
	const saida = { ...d };
	if (d.credits) saida.credits = enxugarCreditos(d.credits);
	if (d.aggregate_credits) saida.aggregate_credits = enxugarCreditos(d.aggregate_credits);
	if (d.images) saida.images = {
		backdrops: (d.images.backdrops || []).filter(cenaBoa).sort(porVotos).slice(0, 12),
		logos: (d.images.logos || []).filter((l) => l?.file_path).sort((a, b) => Number(b.iso_639_1 === "pt") - Number(a.iso_639_1 === "pt") || porVotos(a, b)).slice(0, 12),
		posters: []
	};
	const dosPaises = (bloco) => bloco?.results ? {
		...bloco,
		results: bloco.results.filter((r) => PAISES.includes(r.iso_3166_1))
	} : bloco;
	if (d.release_dates) saida.release_dates = dosPaises(d.release_dates);
	if (d.content_ratings) saida.content_ratings = dosPaises(d.content_ratings);
	if (d["watch/providers"]?.results) saida["watch/providers"] = { results: Object.fromEntries(Object.entries(d["watch/providers"].results).filter(([pais]) => PAISES.includes(pais))) };
	return saida;
}
function scriptDadosIniciais({ tmdb = {}, dublagens = {}, em = Date.now() } = {}) {
	return `<script type="application/json" id="${ID_DADOS_INICIAIS}">${JSON.stringify({
		em,
		tmdb,
		dublagens
	}).replace(/</g, "\\u003c")}<\/script>`;
}
var dublagemParaHtml = (doc) => doc ? so(doc, [
	"chave",
	"atores",
	"fonte",
	"autoImport",
	"ficha",
	"revisao",
	"vozesAdicionais",
	"destaque"
]) : null;
// src/utils/nomeLatino.js
var nomeForaDoLatim = (nome) => Boolean(String(nome || "").trim()) && !/\p{Script=Latin}/u.test(nome);
var nomesLatinos = (nomes = []) => [...new Set((Array.isArray(nomes) ? nomes : []).map((n) => String(n || "").trim()).filter((n) => /\p{Script=Latin}/u.test(n) && /^[\p{Script=Latin}\s.'’-]+$/u.test(n)))].slice(0, 8);
// src/utils/personagens.js
var normalizarNome$1 = (nome) => semAcentoMinusculo(nome).replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
// src/utils/correspondenciaWiki.js
var palavras = (t) => paraComparar(t).split(" ").filter(Boolean);
var normal = (t) => palavras(t).join(" ");
var semVogalLonga = (p) => p.replace(/ou|oo|oh(?![aeiou])/g, "o").replace(/uu/g, "u").replace(/ii/g, "i").replace(/aa/g, "a").replace(/ee/g, "e");
function mesmoNomeDeAtor(a, b) {
	const x = palavras(a);
	const y = palavras(b);
	if (!x.length || !y.length) return false;
	if (x.join(" ") === y.join(" ") || x.join("") === y.join("")) return true;
	const semIniciais = (l) => l.filter((p) => p.length > 1);
	const xs = semIniciais(x);
	const ys = semIniciais(y);
	if (xs.length < 2 || ys.length < 2) return false;
	const [x1, xn, y1, yn] = [
		xs[0],
		xs[xs.length - 1],
		ys[0],
		ys[ys.length - 1]
	].map(semVogalLonga);
	return x1 === y1 && xn === yn || x1 === yn && xn === y1;
}
var semAnotacao = (t) => String(t || "").replace(/\s*\([^)]*\)\s*$/, "");
function mesmoPersonagem(a, b) {
	const x = normal(semAnotacao(a));
	const y = normal(semAnotacao(b));
	if (!x || !y) return false;
	if (x === y) return true;
	const [menor, maior] = x.length < y.length ? [x, y] : [y, x];
	if (menor.split(" ").length < 2) return false;
	const texto = ` ${maior} `;
	const i = texto.indexOf(` ${menor} `);
	if (i < 0) return false;
	const antes = texto.slice(0, i).trim().split(" ").pop();
	const depois = texto.slice(i + menor.length + 2).trim().split(" ")[0];
	return !LIGA_A_OUTRO.has(antes) && depois !== "s";
}
var LIGA_A_OUTRO = /* @__PURE__ */ new Set([
	"do",
	"da",
	"de",
	"dos",
	"das",
	"of"
]);
var TRATAMENTOS = /* @__PURE__ */ new Set([
	"uncle",
	"aunt",
	"auntie",
	"father",
	"mother",
	"brother",
	"sister",
	"grandma",
	"grandpa",
	"grandmother",
	"grandfather",
	"granny",
	"old",
	"young",
	"little",
	"big",
	"mr",
	"mrs",
	"ms",
	"miss",
	"sir",
	"lady",
	"lord",
	"master",
	"madam",
	"dr",
	"doctor",
	"prof",
	"professor",
	"detective",
	"det",
	"officer",
	"sergeant",
	"sgt",
	"captain",
	"capt",
	"lieutenant",
	"lt",
	"inspector",
	"agent",
	"judge",
	"king",
	"queen",
	"prince",
	"princess",
	"monk",
	"abbot",
	"pastor",
	"reverend",
	"rev",
	"nong",
	"phi",
	"p",
	"khun",
	"pa",
	"ta",
	"yai",
	"luang",
	"por",
	"mae",
	"san",
	"kun",
	"chan",
	"sama",
	"oppa",
	"unnie",
	"tio",
	"tia",
	"padre",
	"madre",
	"dona",
	"seu",
	"sr",
	"sra",
	"srta",
	"doutor",
	"doutora",
	"vovo",
	"vo",
	"frei",
	"irma",
	"irmao",
	"mestre",
	"delegado",
	"delegada",
	"detetive",
	"policial",
	"agente",
	"capitao",
	"sargento",
	"rei",
	"rainha",
	"principe",
	"princesa",
	"don",
	"dom"
]);
function semTratamento(texto) {
	const lista = palavras(semAnotacao(texto));
	let i = 0;
	while (i < lista.length - 1 && TRATAMENTOS.has(lista[i])) i += 1;
	const resto = lista.slice(i).join(" ");
	return /[a-z]{2}/.test(resto) ? resto : lista.join(" ");
}
function distancia(a, b, limite = 1) {
	if (Math.abs(a.length - b.length) > limite) return limite + 1;
	let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
	for (let i = 1; i <= a.length; i += 1) {
		const atual = [i];
		for (let j = 1; j <= b.length; j += 1) atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		if (Math.min(...atual) > limite) return limite + 1;
		anterior = atual;
	}
	return anterior[b.length];
}
var personagensDe = (p) => p?.personagem ? String(p.personagem).split(/\s+\/\s+/) : [];
function unicoCom(elenco, teste) {
	const achados = elenco.flatMap((p) => {
		const c = personagensDe(p).find(teste);
		return c ? [{
			ator: p,
			noTmdb: c
		}] : [];
	});
	return achados.length === 1 ? achados[0] : null;
}
function casarPersonagem(personagem, elenco = []) {
	const alvo = semTratamento(personagem);
	if (!alvo) return null;
	for (const p of elenco) {
		const c = personagensDe(p).find((x) => mesmoPersonagem(x, personagem));
		if (c) return {
			ator: p,
			jeito: "igual",
			noTmdb: c
		};
	}
	const semTitulo = unicoCom(elenco, (c) => semTratamento(c) === alvo);
	if (semTitulo) return {
		...semTitulo,
		jeito: "sem-tratamento"
	};
	if (alvo.replace(/ /g, "").length < 4) return null;
	const parecido = unicoCom(elenco, (c) => {
		const nome = semTratamento(c);
		return nome.replace(/ /g, "").length >= 4 && distancia(nome, alvo) <= 1;
	});
	return parecido ? {
		...parecido,
		jeito: "parecido"
	} : null;
}
var nomesDoAtor = (p) => [p.nome, ...p.outrosNomes || []];
var NADA = {
	ator: null,
	como: null,
	jeito: null,
	noTmdb: null
};
function comoCasou(linha, elenco = []) {
	const nomes = linha.originais?.length ? linha.originais : [linha.original];
	for (const nome of nomes) for (const p of elenco) {
		const n = nomesDoAtor(p).find((x) => normal(x) && normal(x) === normal(nome));
		if (n) return {
			ator: p,
			como: "nome",
			jeito: n === p.nome ? "igual" : "outro-nome",
			noTmdb: n === p.nome ? null : n
		};
	}
	for (const nome of nomes) for (const p of elenco) {
		const n = nomesDoAtor(p).find((x) => mesmoNomeDeAtor(x, nome));
		if (n) return {
			ator: p,
			como: "nome",
			jeito: "grafia",
			noTmdb: n
		};
	}
	if (!linha.personagem) return NADA;
	return peloPersonagem(linha.personagem, elenco);
}
function peloPersonagem(personagem, elenco = []) {
	const r = casarPersonagem(personagem, elenco);
	if (!r) return NADA;
	return {
		ator: r.ator,
		como: "personagem",
		jeito: r.jeito,
		noTmdb: r.jeito === "igual" ? null : r.noTmdb
	};
}
function casarLinha(linha, elenco = [], { ficha = false } = {}) {
	const pelaTabela = comoCasou(linha, elenco);
	if (pelaTabela.ator || !ficha) return pelaTabela;
	if (linha.personagem) {
		const trocada = comoCasou({
			original: linha.personagem,
			personagem: linha.original
		}, elenco);
		if (trocada.ator) return trocada;
	}
	return peloPersonagem(linha.original, elenco);
}
var PROVA_PELO_NOME = 3;
var paginaProvadaPeloNome = (resultado) => (resultado?.linhas || []).filter((l) => l.como === "nome" && l.jeito !== "parecido" && l.jeito !== "homonimo").length >= 3;
var temAtorDoElenco = (resultado) => (resultado?.linhas || []).some((l) => l.como === "nome" || l.como === "personagem");
var provadaPeloElenco = (resultado, anoBate) => temAtorDoElenco(resultado) && Boolean(anoBate || paginaProvadaPeloNome(resultado));
var personagemQuebrado = (p) => /[()]|\b\d+\s*[ªº]?\s*voz\b|\bvoz\b/i.test(String(p || ""));
var linhasForaDoElencoSeguras = (resultadoComFora, resultado, anoBate, { dubladores = [] } = {}) => {
	if (!provadaPeloElenco(resultado, anoBate)) return [];
	const ids = new Set(dubladores.map((d) => String(d.id)));
	const nomes = new Set(dubladores.map((d) => normalizarNome$1(d.nome)).filter(Boolean));
	const ehDublador = (a) => ids.has(String(a.id)) || nomes.has(normalizarNome$1(a.nome));
	return (resultadoComFora?.linhas || []).filter((l) => l.ator && l.jeito === "fora-do-elenco" && l.situacao === "novo" && !personagemQuebrado(l.ator.personagem) && !ehDublador(l.ator));
};
var linhasSeguras = (resultado, anoBate) => {
	if (!temAtorDoElenco(resultado)) return [];
	const provada = anoBate || paginaProvadaPeloNome(resultado);
	return (resultado?.linhas || []).filter((l) => l.situacao === "novo" && l.jeito !== "parecido" && (provada || l.como === "nome"));
};
var MAX_OUTROS_NOMES = 60;
var umaPalavraSo = (nome) => /^\S{3,}$/.test(String(nome || "").trim());
async function completarNomesDoElenco(linhas = [], elenco = [], buscar) {
	if (linhas.every((l) => comoCasou(l, elenco).como === "nome")) return false;
	const faltam = elenco.filter((p) => p?.id && !p.outrosNomes && (nomeForaDoLatim(p.nome) || umaPalavraSo(p.nome))).slice(0, MAX_OUTROS_NOMES);
	if (!faltam.length) return false;
	await Promise.all(faltam.map(async (p) => {
		try {
			p.outrosNomes = nomesLatinos(await buscar(p.id));
		} catch {
			p.outrosNomes = [];
		}
	}));
	return faltam.some((p) => p.outrosNomes.length);
}
var texto = (v, max) => typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
function idDaPendencia({ original, personagem } = {}) {
	const id = idLocalDe(`${original || ""} ${personagem || ""}`);
	return id ? id.replace(/^mw-/, "").slice(0, 80) : null;
}
var itemDoIndice = ({ lista: _lista, ...resto }) => resto;
function planejarPendencias(itens = [], elenco = [], atoresComVoz = /* @__PURE__ */ new Set()) {
	const plano = {
		gravar: [],
		sugerir: [],
		restam: []
	};
	const usados = /* @__PURE__ */ new Set();
	for (const item of itens) {
		const casou = casarLinha({
			original: item.original,
			originais: item.originais,
			personagem: item.personagem
		}, elenco, { ficha: item.origem !== "wiki" });
		const ator = casou.ator;
		if (!ator?.id) {
			plano.restam.push(item);
			continue;
		}
		const atorId = String(ator.id);
		const sugestao = {
			atorId: Number(ator.id),
			nome: texto(ator.nome, 120),
			foto: ator.foto || null,
			personagem: texto(ator.personagem, 160),
			jeito: casou.jeito,
			noTmdb: casou.noTmdb || null,
			motivo: atoresComVoz.has(atorId) ? "ja-tem-voz" : casou.jeito === "parecido" ? "parecido" : null
		};
		if (usados.has(atorId) && !sugestao.motivo) sugestao.motivo = "repetido";
		usados.add(atorId);
		if (sugestao.motivo) plano.sugerir.push({
			item,
			sugestao
		});
		else plano.gravar.push({
			item,
			ator: {
				id: Number(ator.id),
				nome: sugestao.nome,
				foto: sugestao.foto,
				personagem: sugestao.personagem
			}
		});
	}
	return plano;
}
function aplicarPlano(itens = [], plano = {
	gravar: [],
	sugerir: []
}) {
	const gravados = new Set(plano.gravar.map(({ item }) => item.id));
	const sugestoes = new Map(plano.sugerir.map(({ item, sugestao }) => [item.id, sugestao]));
	return itens.filter((i) => !gravados.has(i.id)).map((i) => ({
		...i,
		sugestao: sugestoes.get(i.id) || null
	}));
}
function lerIndicePendencias(doc) {
	if (!doc?.dados) return {};
	try {
		const dados = typeof doc.dados === "string" ? JSON.parse(doc.dados) : doc.dados;
		return dados && typeof dados === "object" && !Array.isArray(dados) ? dados : {};
	} catch {
		return {};
	}
}
function montarIndicePendencias(mapa = {}, agora = Date.now()) {
	const limpo = Object.fromEntries(Object.entries(mapa).filter(([, e]) => e?.itens?.length));
	return {
		versao: 1,
		atualizadoEm: agora,
		total: Object.values(limpo).reduce((t, e) => t + e.itens.length, 0),
		dados: JSON.stringify(limpo)
	};
}
function aplicarNoIndicePendencias(doc, mudancas = [], agora = Date.now()) {
	const mapa = lerIndicePendencias(doc);
	for (const m of mudancas) {
		if (!m?.chave) continue;
		const antes = mapa[m.chave];
		if (m.itens && !m.itens.length) {
			delete mapa[m.chave];
			continue;
		}
		if (!m.itens && !antes) continue;
		const obra = m.obra || antes || {};
		mapa[m.chave] = {
			titulo: texto(obra.titulo, 200) || m.chave,
			tipo: obra.tipo === "serie" ? "serie" : "filme",
			id: Number(obra.id) || Number(String(m.chave).split(":")[1]) || null,
			ano: obra.ano ? String(obra.ano).slice(0, 4) : null,
			desde: antes?.desde || agora,
			conferidoEm: m.conferidoEm || antes?.conferidoEm || null,
			itens: m.itens ? m.itens.map(itemDoIndice) : antes.itens
		};
	}
	return montarIndicePendencias(mapa, agora);
}
function obrasParaConferir(doc, maximo = 150) {
	return Object.entries(lerIndicePendencias(doc)).sort(([, a], [, b]) => (a.conferidoEm || 0) - (b.conferidoEm || 0)).slice(0, maximo).map(([chave, e]) => ({
		chave,
		...e
	}));
}
// src/utils/premiacoes.js
var T = (chave, nome, regra, extra = {}) => ({
	chave,
	nome,
	regra,
	tipo: "obra",
	midia: "filme",
	...extra
});
var P = (chave, nome, regra, extra = {}) => T(chave, nome, regra, {
	tipo: "pessoa",
	...extra
});
var SERIE = { midia: "serie" };
var PRINCIPAL = { principal: true };
var PREMIOS = [
	{
		id: "oscar",
		nome: "Oscar",
		mes: 3,
		numero: (ano) => ano - 1928,
		pagina: (ano) => `${ordinal(ano - 1928)} Academy Awards`,
		prefixo: "academy award for ",
		categorias: [
			T("filme", "Melhor Filme", /^best (motion )?picture$/, PRINCIPAL),
			P("direcao", "Melhor Direção", /^best direct(or|ing)$/, PRINCIPAL),
			P("ator", "Melhor Ator", /^best actor( in a leading role)?$/, PRINCIPAL),
			P("atriz", "Melhor Atriz", /^best actress( in a leading role)?$/, PRINCIPAL),
			P("ator-coadjuvante", "Melhor Ator Coadjuvante", /^best supporting actor$|^best actor in a supporting role$/, PRINCIPAL),
			P("atriz-coadjuvante", "Melhor Atriz Coadjuvante", /^best supporting actress$|^best actress in a supporting role$/, PRINCIPAL),
			T("roteiro-original", "Melhor Roteiro Original", /original screenplay\)?$/, PRINCIPAL),
			T("roteiro-adaptado", "Melhor Roteiro Adaptado", /adapted screenplay\)?$|screenplay based on/, PRINCIPAL),
			T("animacao", "Melhor Animação", /^best animated feature/, PRINCIPAL),
			T("internacional", "Melhor Filme Internacional", /^best (international feature|foreign language) film$/, PRINCIPAL),
			T("documentario", "Melhor Documentário", /^best documentary feature/),
			T("fotografia", "Melhor Fotografia", /^best cinematography$/),
			T("montagem", "Melhor Montagem", /^best film editing$/),
			T("trilha", "Melhor Trilha Sonora", /^best original score$/),
			T("cancao", "Melhor Canção Original", /^best original song$/),
			T("efeitos", "Melhores Efeitos Visuais", /^best visual effects$/),
			T("figurino", "Melhor Figurino", /^best costume design/),
			T("design", "Melhor Design de Produção", /^best (production design|art direction)/),
			T("maquiagem", "Melhor Maquiagem e Penteado", /^best makeup/),
			T("som", "Melhor Som", /^best (sound( mixing)?|achievement in sound)$/),
			T("edicao-som", "Melhor Edição de Som", /^best sound editing$/),
			T("escalacao", "Melhor Escalação de Elenco", /casting$/)
		]
	},
	{
		id: "globo",
		nome: "Globo de Ouro",
		mes: 1,
		numero: (ano) => ano - 1943,
		pagina: (ano) => `${ordinal(ano - 1943)} Golden Globe Awards`,
		prefixo: "golden globe award for ",
		categorias: [
			T("filme-drama", "Melhor Filme – Drama", /^best motion picture - drama$/, PRINCIPAL),
			T("filme-comedia", "Melhor Filme – Comédia ou Musical", /^best motion picture - (musical or comedy|comedy or musical)$/, PRINCIPAL),
			T("animacao", "Melhor Animação", /^best animated feature/, PRINCIPAL),
			T("lingua-estrangeira", "Melhor Filme em Língua Não Inglesa", /^best (foreign language film|non-english language film|motion picture - non-english language)$/, PRINCIPAL),
			P("direcao", "Melhor Direção", /^best director( - motion picture)?$/, PRINCIPAL),
			P("ator-drama", "Melhor Ator em Filme – Drama", /^best actor (- |in a )motion picture (- )?drama$/, PRINCIPAL),
			P("atriz-drama", "Melhor Atriz em Filme – Drama", /^best actress (- |in a )motion picture (- )?drama$/, PRINCIPAL),
			P("ator-comedia", "Melhor Ator em Filme – Comédia ou Musical", /^best actor (- |in a )motion picture (- )?(musical or comedy|comedy or musical)$/, PRINCIPAL),
			P("atriz-comedia", "Melhor Atriz em Filme – Comédia ou Musical", /^best actress (- |in a )motion picture (- )?(musical or comedy|comedy or musical)$/, PRINCIPAL),
			P("ator-coadjuvante", "Melhor Ator Coadjuvante em Filme", /^best (supporting actor|actor in a supporting role)( -| in a| in any)? motion picture$/),
			P("atriz-coadjuvante", "Melhor Atriz Coadjuvante em Filme", /^best (supporting actress|actress in a supporting role)( -| in a| in any)? motion picture$/),
			T("roteiro", "Melhor Roteiro", /^best screenplay( - motion picture)?$/),
			T("trilha", "Melhor Trilha Sonora", /^best original score( - motion picture)?$/),
			T("cancao", "Melhor Canção Original", /^best original song( - motion picture)?$/),
			T("bilheteria", "Conquista em Cinema e Bilheteria", /box office/),
			T("serie-drama", "Melhor Série – Drama", /^best television series - drama$/, {
				...SERIE,
				...PRINCIPAL
			}),
			T("serie-comedia", "Melhor Série – Comédia ou Musical", /^best television series - (musical or comedy|comedy or musical)$/, {
				...SERIE,
				...PRINCIPAL
			}),
			T("minisserie", "Melhor Minissérie ou Telefilme", /^best (mini-?series|limited)/, {
				...SERIE,
				...PRINCIPAL
			}),
			P("ator-serie-drama", "Melhor Ator em Série – Drama", /^best actor (- |in a )television series (- )?drama$/, SERIE),
			P("atriz-serie-drama", "Melhor Atriz em Série – Drama", /^best actress (- |in a )television series (- )?drama$/, SERIE),
			P("ator-serie-comedia", "Melhor Ator em Série – Comédia ou Musical", /^best actor (- |in a )television series (- )?(musical or comedy|comedy or musical)$/, SERIE),
			P("atriz-serie-comedia", "Melhor Atriz em Série – Comédia ou Musical", /^best actress (- |in a )television series (- )?(musical or comedy|comedy or musical)$/, SERIE),
			P("ator-minisserie", "Melhor Ator em Minissérie ou Telefilme", /^best actor (- |in a )(mini-?series|limited)/, SERIE),
			P("atriz-minisserie", "Melhor Atriz em Minissérie ou Telefilme", /^best actress (- |in a )(mini-?series|limited)/, SERIE)
		]
	},
	{
		id: "bafta",
		nome: "BAFTA",
		mes: 2,
		numero: (ano) => ano - 1947,
		pagina: (ano) => `${ordinal(ano - 1947)} British Academy Film Awards`,
		prefixo: "bafta award for ",
		categorias: [
			T("filme", "Melhor Filme", /^best film$/, PRINCIPAL),
			T("britanico", "Melhor Filme Britânico", /british film$/, PRINCIPAL),
			P("direcao", "Melhor Direção", /^best direction$/, PRINCIPAL),
			P("ator", "Melhor Ator", /^best actor in a leading role$/, PRINCIPAL),
			P("atriz", "Melhor Atriz", /^best actress in a leading role$/, PRINCIPAL),
			P("ator-coadjuvante", "Melhor Ator Coadjuvante", /^best actor in a supporting role$/, PRINCIPAL),
			P("atriz-coadjuvante", "Melhor Atriz Coadjuvante", /^best actress in a supporting role$/, PRINCIPAL),
			T("roteiro-original", "Melhor Roteiro Original", /^best original screenplay$/),
			T("roteiro-adaptado", "Melhor Roteiro Adaptado", /^best adapted screenplay$/),
			T("animacao", "Melhor Animação", /^best animated film$/, PRINCIPAL),
			T("lingua-estrangeira", "Melhor Filme em Língua Não Inglesa", /not in the english language$/, PRINCIPAL),
			T("documentario", "Melhor Documentário", /^best documentary$/),
			T("fotografia", "Melhor Fotografia", /^best cinematography$/),
			T("montagem", "Melhor Montagem", /^best editing$/),
			T("trilha", "Melhor Trilha Sonora", /^best (original )?(film )?music$/),
			T("figurino", "Melhor Figurino", /^best costume design$/),
			T("design", "Melhor Design de Produção", /^best production design$/),
			T("maquiagem", "Melhor Maquiagem e Penteado", /^best makeup/),
			T("efeitos", "Melhores Efeitos Visuais", /^best special visual effects$|^best visual effects$/),
			T("som", "Melhor Som", /^best sound$/),
			T("escalacao", "Melhor Escalação de Elenco", /^best casting$/)
		]
	},
	{
		id: "emmy",
		nome: "Emmy",
		mes: 9,
		numero: (ano) => ano - 1948,
		pagina: (ano) => `${ordinal(ano - 1948)} Primetime Emmy Awards`,
		prefixo: "primetime emmy award for ",
		categorias: [
			T("serie-drama", "Melhor Série Dramática", /^outstanding drama series$/, {
				...SERIE,
				...PRINCIPAL
			}),
			T("serie-comedia", "Melhor Série de Comédia", /^outstanding comedy series$/, {
				...SERIE,
				...PRINCIPAL
			}),
			T("serie-limitada", "Melhor Série Limitada ou Antologia", /^outstanding (limited|miniseries)/, {
				...SERIE,
				...PRINCIPAL
			}),
			T("telefilme", "Melhor Telefilme", /^outstanding television movie$|^outstanding made for television movie$/),
			P("ator-drama", "Melhor Ator em Série Dramática", /^outstanding lead actor in a drama series$/, {
				...SERIE,
				...PRINCIPAL
			}),
			P("atriz-drama", "Melhor Atriz em Série Dramática", /^outstanding lead actress in a drama series$/, {
				...SERIE,
				...PRINCIPAL
			}),
			P("ator-comedia", "Melhor Ator em Série de Comédia", /^outstanding lead actor in a comedy series$/, {
				...SERIE,
				...PRINCIPAL
			}),
			P("atriz-comedia", "Melhor Atriz em Série de Comédia", /^outstanding lead actress in a comedy series$/, {
				...SERIE,
				...PRINCIPAL
			}),
			P("ator-limitada", "Melhor Ator em Série Limitada ou Telefilme", /^outstanding lead actor in a (limited|miniseries)/, SERIE),
			P("atriz-limitada", "Melhor Atriz em Série Limitada ou Telefilme", /^outstanding lead actress in a (limited|miniseries)/, SERIE),
			P("ator-coadjuvante-drama", "Melhor Ator Coadjuvante em Série Dramática", /^outstanding supporting actor in a drama series$/, SERIE),
			P("atriz-coadjuvante-drama", "Melhor Atriz Coadjuvante em Série Dramática", /^outstanding supporting actress in a drama series$/, SERIE),
			P("ator-coadjuvante-comedia", "Melhor Ator Coadjuvante em Série de Comédia", /^outstanding supporting actor in a comedy series$/, SERIE),
			P("atriz-coadjuvante-comedia", "Melhor Atriz Coadjuvante em Série de Comédia", /^outstanding supporting actress in a comedy series$/, SERIE)
		]
	},
	{
		id: "cannes",
		nome: "Cannes",
		festival: true,
		maior: "palma",
		mes: 5,
		numero: (ano) => ano - 1946,
		pagina: (ano) => `${ano} Cannes Film Festival`,
		prefixo: "",
		categorias: [
			T("palma", "Palma de Ouro", /^palme d'or$/, PRINCIPAL),
			T("grande-premio", "Grande Prêmio", /^grand prix \(cannes film festival\)$/, PRINCIPAL),
			P("direcao", "Melhor Direção", /^best director award \(cannes film festival\)$|^cannes film festival award for best director$/, PRINCIPAL),
			P("atriz", "Melhor Atriz", /^best actress award \(cannes film festival\)$|^cannes film festival award for best actress$/, PRINCIPAL),
			P("ator", "Melhor Ator", /^best actor award \(cannes film festival\)$|^cannes film festival award for best actor$/, PRINCIPAL),
			T("roteiro", "Melhor Roteiro", /^best screenplay award \(cannes film festival\)$|^cannes film festival award for best screenplay$/),
			T("juri", "Prêmio do Júri", /^jury prize \(cannes film festival\)$/)
		]
	},
	{
		id: "veneza",
		nome: "Veneza",
		festival: true,
		maior: "leao",
		mes: 9,
		numero: (ano) => ano - 1943,
		pagina: (ano) => `${ordinal(ano - 1943)} Venice International Film Festival`,
		prefixo: "",
		categorias: [
			T("leao", "Leão de Ouro", /^golden lion$/, PRINCIPAL),
			T("grande-juri", "Grande Prêmio do Júri", /^grand (special )?jury prize \(venice film festival\)$/, PRINCIPAL),
			P("direcao", "Leão de Prata de Melhor Direção", /^silver lion( for best direction)?$/, PRINCIPAL),
			P("atriz", "Copa Volpi de Melhor Atriz", /^volpi cup for best actress$/, PRINCIPAL),
			P("ator", "Copa Volpi de Melhor Ator", /^volpi cup for best actor$/, PRINCIPAL),
			T("roteiro", "Melhor Roteiro", /^venice film festival award for best screenplay$|^golden osella for best screenplay$/),
			T("especial", "Prêmio Especial do Júri", /^special jury prize \(venice film festival\)$/)
		]
	},
	{
		id: "berlim",
		nome: "Berlim",
		festival: true,
		maior: "urso",
		mes: 2,
		numero: (ano) => ano - 1950,
		pagina: (ano) => `${ordinal(ano - 1950)} Berlin International Film Festival`,
		prefixo: "",
		categorias: [
			T("urso", "Urso de Ouro", /^golden bear$/, PRINCIPAL),
			T("grande-juri", "Urso de Prata – Grande Prêmio do Júri", /^silver bear grand jury prize$/, PRINCIPAL),
			T("juri", "Urso de Prata – Prêmio do Júri", /^silver bear jury prize$|^alfred bauer prize$/),
			P("direcao", "Urso de Prata de Melhor Direção", /^silver bear for best director$/, PRINCIPAL),
			P("atuacao", "Urso de Prata de Melhor Atuação", /^silver bear for best leading performance$/, PRINCIPAL),
			P("coadjuvante", "Urso de Prata de Atuação Coadjuvante", /^silver bear for best supporting performance$/),
			P("ator", "Urso de Prata de Melhor Ator", /^silver bear for best actor$/, PRINCIPAL),
			P("atriz", "Urso de Prata de Melhor Atriz", /^silver bear for best actress$/, PRINCIPAL),
			T("roteiro", "Urso de Prata de Melhor Roteiro", /^silver bear for best screenplay$/)
		]
	}
];
var PRIMEIRO_ANO = 2e3;
var premioDe = (id) => PREMIOS.find((p) => p.id === id) || null;
var categoriaDe = (premio, chave) => premio?.categorias.find((c) => c.chave === chave) || null;
function ordinal(n) {
	const resto100 = n % 100;
	if (resto100 >= 11 && resto100 <= 13) return `${n}th`;
	return `${n}${{
		1: "st",
		2: "nd",
		3: "rd"
	}[n % 10] || "th"}`;
}
function anosDoPremio(premio, agora = /* @__PURE__ */ new Date()) {
	const atual = agora.getFullYear();
	const ultimo = agora.getMonth() + 1 >= (premio?.mes || 12) ? atual : atual - 1;
	const anos = [];
	for (let a = ultimo; a >= PRIMEIRO_ANO; a--) anos.push(a);
	return anos;
}
var minusculo = (t) => String(t || "").toLowerCase().replace(/[–—−]/g, "-").replace(/_/g, " ").replace(/\s+/g, " ").trim();
function categoriaDoLink(premio, alvo, rotulo = "") {
	for (const bruto of [
		alvo,
		rotulo && premio.prefixo + rotulo,
		premio.prefixo + alvo
	]) {
		let t = minusculo(bruto);
		if (!t) continue;
		if (premio.prefixo) {
			if (!t.startsWith(premio.prefixo)) continue;
			t = t.slice(premio.prefixo.length);
		}
		t = t.replace(/performance by an? /, "").replace(/\bmale actor\b/, "actor").replace(/\bfemale actor\b/, "actress");
		const cat = premio.categorias.find((c) => c.regra.test(t));
		if (cat) return cat;
	}
	return null;
}
var RE_LINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;
function limparLinha(linha) {
	let t = String(linha || "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?(small|span|sup|br)[^>]*>/g, " ").replace(/&nbsp;|&ndash;/g, (m) => m === "&ndash;" ? "–" : " ").replace(/\{\{\s*(?:nbsp|spaces|snd|ndash)\s*\}\}/gi, (m) => /snd|ndash/i.test(m) ? " – " : " ");
	for (let i = 0; i < 4; i++) t = t.replace(/\{\{\s*(?:efn|refn|sfn|r|ref|cite[^|}]*|double[ -]?dagger|dagger|abbr|tooltip|hs|sup)\b[^{}]*\}\}/gi, "").replace(/\{\{\s*(?:small|nowrap|nobr|lang\|[a-z-]+|sort\|[^|{}]*)\|([^{}]*)\}\}/gi, "$1");
	return t.replace(/\s+/g, " ").trim();
}
var textoDoLink = (alvo, rotulo) => (rotulo || alvo).replace(/\s*\((?:[^()]*\b(?:film|series|miniseries|TV|actor|actress|director|filmmaker|producer)\b[^()]*)\)\s*$/i, "").trim();
function lerIndicado(linha, { pessoa = false } = {}) {
	const t = limparLinha(linha).replace(/'''/g, "");
	let obra = null;
	let nome = null;
	let posObra = -1;
	for (const m of t.matchAll(/''(.+?)''/g)) {
		const dentro = m[1];
		const link = [...dentro.matchAll(RE_LINK)][0];
		if (link) {
			obra = link[1].trim();
			nome = textoDoLink(link[1], link[2]);
			posObra = m.index;
			break;
		}
		const solto = dentro.replace(/\[\[|\]\]/g, "").trim();
		if (solto && !nome) {
			nome = solto;
			posObra = m.index;
			break;
		}
	}
	if (!nome) {
		const link = [...t.matchAll(RE_LINK)][pessoa ? 1 : 0];
		if (link) {
			obra = link[1].trim();
			nome = textoDoLink(link[1], link[2]);
			posObra = link.index;
		}
	}
	let quem = null;
	if (pessoa) {
		const antes = posObra >= 0 ? t.slice(0, posObra) : t;
		const link = [...antes.matchAll(RE_LINK)][0];
		quem = link ? textoDoLink(link[1], link[2]) : antes.replace(/[–\-:,]\s*$|\bfor\s*$/g, "").replace(/^\W+/, "").trim() || null;
	}
	return nome ? {
		obra,
		nome,
		pessoa: quem
	} : null;
}
var ehVencedor = (bruta) => /^\**\s*'''/.test(bruta) || /‡|double[ -]?dagger/i.test(bruta);
var textoDoCabecalho = (parte) => {
	const t = String(parte || "").replace(RE_LINK, (m, alvo, rotulo) => rotulo || alvo).replace(/'{2,}/g, "");
	return (t.includes("|") ? t.slice(t.lastIndexOf("|") + 1) : t).trim();
};
var linkDePremio = (linha) => [...linha.matchAll(RE_LINK)].some((m) => /award|prize|globe|emmy|bafta|oscar|academy/i.test(m[1]));
function lerCerimonia(texto, premio) {
	const porChave = /* @__PURE__ */ new Map();
	let atual = null;
	let fila = [];
	let grupo = "";
	let naCabeca = false;
	const abrir = (cat) => {
		atual = cat || null;
		if (atual && !porChave.has(atual.chave)) porChave.set(atual.chave, []);
	};
	const categoriasDaLinha = (linha) => [...linha.matchAll(RE_LINK)].map((m) => categoriaDoLink(premio, m[1], m[2])).filter(Boolean);
	const juntar = (linha, nivel) => {
		const ind = lerIndicado(linha.replace(/^\*+/, ""), { pessoa: atual.tipo === "pessoa" });
		if (ind) porChave.get(atual.chave).push({
			...ind,
			nivel,
			negrito: ehVencedor(linha)
		});
	};
	for (const bruta of String(texto || "").replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
		const linha = bruta.trim();
		if (!linha) continue;
		if (linha.startsWith("*")) {
			if (atual) juntar(linha, /^\*+/.exec(linha)[0].length);
			continue;
		}
		if (/^==/.test(linha) || /^\{\||^\|\}/.test(linha)) {
			atual = null;
			fila = [];
			grupo = "";
			naCabeca = false;
			continue;
		}
		if (/^\|-/.test(linha)) continue;
		if (linha.startsWith("!")) {
			if (!naCabeca) fila = [];
			naCabeca = true;
			atual = null;
			for (const parte of linha.slice(1).split("!!")) {
				const nome = textoDoCabecalho(parte);
				const propria = categoriasDaLinha(parte)[0] || categoriaDoLink(premio, nome, nome);
				if (/colspan/i.test(parte) && !propria) {
					grupo = nome;
					continue;
				}
				fila.push(propria || (grupo ? categoriaDoLink(premio, `${grupo} - ${nome}`, `${grupo} - ${nome}`) : null));
			}
			continue;
		}
		if (linha.startsWith("|")) naCabeca = false;
		const cabecalho = /Award category|^\||^<div|^\{\{/.test(linha) || /^'''/.test(linha) && linkDePremio(linha);
		const cats = cabecalho ? categoriasDaLinha(linha) : [];
		if (cats.length) {
			abrir(cats[0]);
			continue;
		}
		if (linha.startsWith("|")) {
			abrir(fila.length ? fila.shift() : null);
			continue;
		}
		if (cabecalho && /\[\[/.test(linha) && /Award category|^'''|^<div/.test(linha)) {
			atual = null;
			continue;
		}
		if (/^'''/.test(linha) && atual) {
			juntar(linha, 0);
			continue;
		}
		if (cabecalho || /^(<|\[\[(File|Image):)/.test(linha)) continue;
		atual = null;
	}
	return [...porChave.entries()].map(([chave, linhas]) => {
		const minimo = Math.min(...linhas.map((l) => l.nivel));
		const temSub = linhas.some((l) => l.nivel > minimo);
		return {
			chave,
			indicados: semRepetidos(linhas.map(({ obra, nome, pessoa, nivel, negrito }) => ({
				obra,
				nome,
				pessoa,
				venceu: negrito || temSub && nivel === minimo && minimo > 0
			})))
		};
	}).filter((c) => c.indicados.length);
}
var semRepetidos = (lista) => {
	const vistos = /* @__PURE__ */ new Set();
	return lista.filter((i) => {
		const k = `${i.obra || i.nome}|${i.pessoa || ""}`;
		if (vistos.has(k)) return false;
		vistos.add(k);
		return true;
	});
};
function secoes(texto) {
	const lista = [];
	let atual = {
		titulo: "",
		nivel: 1,
		texto: ""
	};
	for (const linha of String(texto || "").split("\n")) {
		const m = /^(={2,4})\s*(.*?)\s*\1\s*$/.exec(linha.trim());
		if (m) {
			lista.push(atual);
			atual = {
				titulo: m[2].replace(/'{2,}/g, ""),
				nivel: m[1].length,
				texto: ""
			};
			continue;
		}
		atual.texto += `${linha}\n`;
	}
	lista.push(atual);
	return lista;
}
function blocoDe(lista, re) {
	const i = lista.findIndex((s) => s.nivel === 2 && re.test(s.titulo));
	if (i < 0) return [];
	const fim = lista.findIndex((s, j) => j > i && s.nivel <= 2);
	return lista.slice(i, fim < 0 ? lista.length : fim);
}
var FORA_DA_COMPETICAO = /short|out of|orizzonti|horizons|un certain|perspectiv|encounters|special|cin[eé]fondation|premiere|classics|panorama|forum|generation|midnight|gala|screening|jury|series|immersive|spotlight|week|fortnight/i;
function lerFestival(texto, premio) {
	const lista = secoes(String(texto || "").replace(/<!--[\s\S]*?-->/g, ""));
	const porChave = /* @__PURE__ */ new Map();
	const juntar = (cat, ind) => {
		if (!porChave.has(cat.chave)) porChave.set(cat.chave, []);
		porChave.get(cat.chave).push(ind);
	};
	const daCompeticao = blocoDe(lista, /award|prize|winner/i);
	let premioAtual = null;
	for (const s of daCompeticao) for (const bruta of s.texto.split("\n")) {
		const linha = bruta.trim();
		if (!linha.startsWith("*")) continue;
		const nivel = /^\*+/.exec(linha)[0].length;
		const corpo = limparLinha(linha.replace(/^\*+/, "")).replace(/'''/g, "").replace(/^''(\[\[[^\]]+\]\])''/, "$1");
		const m = /^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]\s*(?:\([^)]*\))?\s*[:–-]?\s*(.*)$/.exec(corpo);
		const cat = m ? categoriaDoLink(premio, m[1]) : null;
		if (cat) {
			premioAtual = cat;
			const ind = m[2] ? lerIndicado(m[2], { pessoa: cat.tipo === "pessoa" }) : null;
			if (ind) juntar(cat, {
				...ind,
				venceu: true
			});
			continue;
		}
		if (nivel > 1 && premioAtual) {
			const ind = lerIndicado(corpo, { pessoa: premioAtual.tipo === "pessoa" });
			if (ind) juntar(premioAtual, {
				...ind,
				venceu: true
			});
			continue;
		}
		premioAtual = null;
	}
	const selecao = blocoDe(lista, /selection|sections?$|line-?up|films|programme|program/i);
	const competicao = selecao.find((s) => s.nivel >= 3 && /competition|venezia \d+|concorso/i.test(s.titulo) && !FORA_DA_COMPETICAO.test(s.titulo.replace(/(main|in|official) competition/i, ""))) || (selecao.length === 1 ? selecao[0] : null);
	const maior = categoriaDe(premio, premio.maior);
	if (competicao && maior) {
		const vencedores = new Set((porChave.get(maior.chave) || []).map((i) => i.obra || i.nome));
		const blocos = competicao.texto.split(/\n\|-|\n(?=\*)/);
		const concorrentes = [];
		for (const b of blocos) {
			if (!/''/.test(b)) continue;
			const ind = lerIndicado(b.split("\n").filter((l) => !/^\s*!/.test(l)).join(" "));
			if (ind && ind.obra && categoriaDoLink(premio, ind.obra)) continue;
			if (ind) concorrentes.push({
				...ind,
				pessoa: null,
				venceu: vencedores.has(ind.obra || ind.nome)
			});
		}
		if (concorrentes.length >= 3) {
			const juntos = [...concorrentes.filter((c) => c.venceu), ...concorrentes.filter((c) => !c.venceu)];
			for (const v of porChave.get(maior.chave) || []) if (!juntos.some((c) => (c.obra || c.nome) === (v.obra || v.nome))) juntos.unshift(v);
			porChave.set(maior.chave, juntos);
		}
	}
	return premio.categorias.filter((c) => porChave.has(c.chave)).map((c) => ({
		chave: c.chave,
		indicados: semRepetidos(porChave.get(c.chave))
	}));
}
function lerEdicao(texto, premio) {
	const lidas = premio.festival ? lerFestival(texto, premio) : lerCerimonia(texto, premio);
	const ordem = new Map(premio.categorias.map((c, i) => [c.chave, i]));
	const porNome = /* @__PURE__ */ new Map();
	for (const c of lidas) for (const i of c.indicados) if (i.obra && !porNome.has(i.nome)) porNome.set(i.nome, i.obra);
	for (const c of lidas) for (const i of c.indicados) if (!i.obra && porNome.has(i.nome)) i.obra = porNome.get(i.nome);
	return lidas.sort((a, b) => ordem.get(a.chave) - ordem.get(b.chave));
}
var obrasDaEdicao = (categorias = []) => [...new Set(categorias.flatMap((c) => c.indicados.map((i) => i.obra).filter(Boolean)))];
function montarEdicao({ premio, ano, categorias, pagina = "" }, tmdbDe, em = Date.now(), fotoDe = () => null) {
	const obras = [];
	const posicao = /* @__PURE__ */ new Map();
	const lugar = (ind, midia) => {
		const achada = ind.obra ? tmdbDe(ind.obra, midia) : null;
		const chave = achada?.chave || `nome:${ind.nome}`;
		if (!posicao.has(chave)) {
			posicao.set(chave, obras.length);
			obras.push(achada || { titulo: ind.nome });
		}
		return posicao.get(chave);
	};
	return {
		premio: premio.id,
		ano,
		numero: premio.numero(ano),
		fonte: pagina ? `https://en.wikipedia.org/wiki/${encodeURIComponent(pagina.replace(/ /g, "_"))}` : null,
		em,
		categorias: categorias.map((c) => {
			const cat = categoriaDe(premio, c.chave);
			return {
				chave: c.chave,
				indicados: c.indicados.map((i) => {
					const foto = cat?.tipo === "pessoa" && i.pessoa && i.obra ? fotoDe(i.obra, i.pessoa) : null;
					return {
						o: lugar(i, cat?.midia || "filme"),
						...i.pessoa ? { p: i.pessoa } : {},
						...foto ? { f: foto } : {},
						...i.venceu ? { v: 1 } : {}
					};
				})
			};
		}),
		obras
	};
}
function obraDoTmdb(d, tipo) {
	if (!d?.id) return null;
	const serie = tipo === "serie";
	const titulo = (serie ? d.name : d.title) || (serie ? d.original_name : d.original_title) || "";
	const original = serie ? d.original_name : d.original_title;
	const data = serie ? d.first_air_date : d.release_date;
	const br = d["watch/providers"]?.results?.BR || {};
	const vistos = /* @__PURE__ */ new Set();
	const onde = [
		...br.flatrate || [],
		...br.free || [],
		...br.ads || []
	].filter((p) => p?.provider_id && p.logo_path && !vistos.has(p.provider_id) && vistos.add(p.provider_id)).slice(0, 4).map((p) => ({
		id: p.provider_id,
		nome: p.provider_name,
		logo: p.logo_path
	}));
	return {
		chave: `${tipo}:${d.id}`,
		tipo,
		id: d.id,
		titulo,
		...original && original !== titulo ? { original } : {},
		ano: data ? data.slice(0, 4) : null,
		poster: d.poster_path || null,
		onde
	};
}
var semAcento = paraComparar;
function fotoDaPessoa(d, pessoa) {
	if (!d || !pessoa) return null;
	const nomes = [pessoa, ...String(pessoa).split(/,|\s+and\s+|\s+&\s+/)].map(semAcento).filter(Boolean);
	const gente = [d.credits, d.aggregate_credits].filter(Boolean).flatMap((c) => [...c.cast || [], ...c.crew || []]);
	for (const nome of nomes) {
		const achada = gente.find((g) => g?.profile_path && [g.name, g.original_name].some((n) => semAcento(n) === nome));
		if (achada) return achada.profile_path;
	}
	return null;
}
// src/utils/bolao.js
var PESOS = {
	filme: 5,
	direcao: 3,
	ator: 3,
	atriz: 3,
	"ator-coadjuvante": 3,
	"atriz-coadjuvante": 3,
	"roteiro-original": 2,
	"roteiro-adaptado": 2,
	animacao: 2,
	internacional: 2
};
var pesoDe = (chave) => PESOS[chave] || 1;
var MAX_MEMBROS = 50;
var MAX_GRUPOS = 10;
var RANKING_GERAL = 100;
var oscar = () => premioDe("oscar");
var fechamentoDoBolao = (ano) => OSCAR[ano] ? Date.parse(OSCAR[ano].cerimonia) : null;
function situacaoDoBolao(ano, agora = Date.now()) {
	const fecha = fechamentoDoBolao(ano);
	if (!fecha) return null;
	if (agora >= fecha) return "fechado";
	return agora >= Date.parse(`${OSCAR[ano].indicados}T00:00:00-03:00`) ? "aberto" : "antes";
}
function idDoIndicado(edicao, indicado) {
	const obra = edicao?.obras?.[indicado?.o];
	if (!obra) return null;
	const base = obra.chave || `nome:${obra.titulo || ""}`;
	return indicado.p ? `${base}|${indicado.p}` : base;
}
var ID_VALIDO = /^[^\s|][^|]{0,150}(\|[^|]{1,120})?$/;
function limparPalpites(palpites) {
	const premio = oscar();
	const saida = {};
	for (const [chave, id] of Object.entries(palpites && typeof palpites === "object" ? palpites : {})) if (categoriaDe(premio, chave) && typeof id === "string" && ID_VALIDO.test(id)) saida[chave] = id;
	return saida;
}
function contarPalpites(palpites = {}) {
	const premio = oscar();
	let principais = 0;
	let tecnicas = 0;
	for (const [chave, id] of Object.entries(palpites || {})) {
		const info = categoriaDe(premio, chave);
		if (!info || !id) continue;
		if (info.principal) principais += 1;
		else tecnicas += 1;
	}
	return {
		principais,
		tecnicas,
		total: principais + tecnicas
	};
}
function vencedoresDaEdicao(edicao) {
	const saida = {};
	for (const c of edicao?.categorias || []) {
		const ids = (c.indicados || []).filter((i) => i.v).map((i) => idDoIndicado(edicao, i)).filter(Boolean);
		if (ids.length) saida[c.chave] = ids;
	}
	return saida;
}
function pontuar(palpites = {}, vencedores = {}) {
	let pontos = 0;
	let acertos = 0;
	for (const [chave, ids] of Object.entries(vencedores)) if (palpites[chave] && ids.includes(palpites[chave])) {
		pontos += pesoDe(chave);
		acertos += 1;
	}
	return {
		pontos,
		acertos
	};
}
function montarRanking(participantes = [], vencedores = {}) {
	const lista = participantes.map((p) => ({
		uid: p.uid,
		nome: p.nome || "Alguém",
		foto: p.foto || null,
		...pontuar(p.palpites, vencedores)
	})).sort((a, b) => b.pontos - a.pontos || b.acertos - a.acertos || a.nome.localeCompare(b.nome, "pt-BR"));
	lista.forEach((p, i) => {
		const anterior = lista[i - 1];
		p.posicao = anterior && anterior.pontos === p.pontos && anterior.acertos === p.acertos ? anterior.posicao : i + 1;
	});
	return lista;
}
var LEMBRETE_ANTES_MS = 72e5;
var precisaLembrete = (palpites = {}) => contarPalpites(palpites).principais < 10;
function mensagemLembrete(palpites = {}) {
	const feitas = contarPalpites(palpites).principais;
	const faltam = 10 - feitas;
	return {
		titulo: "Bolão do Oscar: fecha em 2 horas",
		corpo: feitas ? `Faltam ${faltam} ${faltam === 1 ? "categoria principal" : "categorias principais"}. Os palpites fecham quando a cerimônia começar.` : "Você ainda não fez seus palpites. Eles fecham quando a cerimônia começar."
	};
}
function mensagemResultado(linha, participantes) {
	const pontos = `${linha.pontos} ${linha.pontos === 1 ? "ponto" : "pontos"}`;
	return {
		titulo: "Saiu o resultado do bolão 🏆",
		corpo: linha.posicao === 1 ? `Você ficou em 1º lugar, com ${pontos}!` : `Você ficou em ${linha.posicao}º de ${participantes}, com ${pontos}.`
	};
}
var LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var CODIGO_GRUPO = /^[A-HJ-NP-Z2-9]{6}$/;
function gerarCodigoGrupo(sorteio = Math.random) {
	let codigo = "";
	for (let i = 0; i < 6; i += 1) codigo += LETRAS[Math.floor(sorteio() * 32) % 32];
	return codigo;
}
function lerCodigoGrupo(texto) {
	const codigo = String(texto || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
	return CODIGO_GRUPO.test(codigo) ? codigo : null;
}
var limparNomeGrupo = (nome) => String(nome || "").replace(/\s+/g, " ").trim().slice(0, 40);
// src/utils/maratona.js
var BRASILIA = new Intl.DateTimeFormat("en-CA", {
	timeZone: "America/Sao_Paulo",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	hourCycle: "h23"
});
var partes = (ts) => Object.fromEntries(BRASILIA.formatToParts(new Date(ts)).map((p) => [p.type, p.value]));
var diaEm = (ts = Date.now()) => {
	const p = partes(ts);
	return `${p.year}-${p.month}-${p.day}`;
};
var horaEm = (ts = Date.now()) => Number(partes(ts).hour);
var diasAte = (hoje, ate) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 864e5) + 1;
var diaDaSemana = (dia) => (/* @__PURE__ */ new Date(`${dia}T12:00:00Z`)).getUTCDay();
var minutosDe = (lista) => {
	const conhecidos = lista.filter((e) => e.min > 0);
	const media = conhecidos.length ? conhecidos.reduce((s, e) => s + e.min, 0) / conhecidos.length : 45;
	return lista.reduce((s, e) => s + (e.min > 0 ? e.min : media), 0);
};
function contaDoPlano(faltam, hoje, ate, vistosHoje = 0) {
	const dias = diasAte(hoje, ate);
	const fim = !faltam.length;
	if (dias < 1) return {
		dias,
		porDia: faltam.length,
		hoje: [],
		minutosHoje: 0,
		minutosPorDia: 0,
		atrasado: !fim,
		fim
	};
	const porDia = Math.ceil((faltam.length + vistosHoje) / dias);
	const deHoje = faltam.slice(0, Math.max(0, porDia - vistosHoje));
	return {
		dias,
		porDia,
		hoje: deHoje,
		minutosHoje: Math.round(minutosDe(deHoje)),
		minutosPorDia: Math.round(minutosDe(faltam) / dias),
		atrasado: false,
		fim
	};
}
function duracaoTexto(min) {
	const m = Math.max(0, Math.round(Number(min) || 0));
	if (m < 60) return `${m} min`;
	const h = Math.floor(m / 60);
	const r = m % 60;
	return r ? `${h}h${String(r).padStart(2, "0")}` : `${h}h`;
}
function rotuloEpisodios(lista) {
	const partes = lista.map((ep, i) => i > 0 && lista[i - 1].t === ep.t ? `E${ep.e}` : `T${ep.t}E${ep.e}`);
	if (partes.length <= 1) return partes[0] || "";
	return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}
function diaTexto(dia, hoje) {
	const n = diasAte(hoje, dia);
	if (n === 1) return "hoje";
	if (n === 2) return "amanhã";
	return `${[
		"domingo",
		"segunda",
		"terça",
		"quarta",
		"quinta",
		"sexta",
		"sábado"
	][diaDaSemana(dia)]} (${Number(dia.slice(8, 10))}/${Number(dia.slice(5, 7))})`;
}
function avisoDoDia(plano, faltam, hoje, vistosHoje = 0) {
	const base = { serieId: plano.serieId };
	if (!faltam.length) return {
		...base,
		acao: "terminou",
		titulo: `${plano.nome}: plano cumprido!`,
		corpo: "Você terminou a maratona dentro do prazo. Bom demais.",
		link: `/titulo/serie/${plano.serieId}`
	};
	const conta = contaDoPlano(faltam, hoje, plano.ate, vistosHoje);
	if (conta.atrasado) return {
		...base,
		acao: "venceu",
		titulo: `${plano.nome}: o prazo acabou`,
		corpo: `Ficaram ${faltam.length} ${faltam.length === 1 ? "episódio" : "episódios"}. Quer fazer um plano novo?`,
		link: `/titulo/serie/${plano.serieId}`
	};
	if (!conta.hoje.length) return null;
	const primeiro = conta.hoje[0];
	const resto = faltam.length - conta.hoje.length;
	return {
		...base,
		acao: "avisar",
		titulo: `${plano.nome} · hoje: ${rotuloEpisodios(conta.hoje)}`,
		corpo: `${duracaoTexto(conta.minutosHoje)} hoje.${resto ? ` Depois, faltam ${resto} até ${diaTexto(plano.ate, hoje)}.` : " É o último dia do plano!"}`,
		link: `/episodio/${plano.serieId}/${primeiro.t}/${primeiro.e}`
	};
}
var HORARIO_PADRAO = "19:00";
var FUSO = "America/Sao_Paulo";
var DESLOCAMENTO = "-03:00";
var MAX_DESCRICAO_TIKTOK = 4e3;
var ANTECEDENCIA_MINIMA = 9e5;
var DIA = 864e5;
var emUtc = (texto) => {
	const [a, m, d] = String(texto || "").slice(0, 10).split("-").map(Number);
	return a && m && d ? Date.UTC(a, m - 1, d) : NaN;
};
var ehDia = (texto) => /^\d{4}-\d{2}-\d{2}$/.test(String(texto || "")) && !Number.isNaN(emUtc(texto));
var ehHorario = (h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ""));
var horarioValido = (h) => ehHorario(h) ? h : HORARIO_PADRAO;
var HORARIO_B_PADRAO = "12:00";
function horarioBValido(horarioB) {
	if (horarioB === void 0 || horarioB === null) return HORARIO_B_PADRAO;
	return ehHorario(horarioB) ? horarioB : "";
}
var grupoDoDia = (dia) => Math.round(emUtc(dia) / DIA) % 2 === 0 ? "A" : "B";
function horarioDoDia(dia, config = {}) {
	const a = horarioValido(config?.horario);
	const b = horarioBValido(config?.horarioB);
	if (!b || b === a) return a;
	return grupoDoDia(dia) === "A" ? a : b;
}
var instanteDoPost = (dia, horario) => `${dia}T${horarioValido(horario)}:00${DESLOCAMENTO}`;
function podeAgendar(post, dia, horario, agora = Date.now()) {
	if (post?.estado !== "aprovado" || !post?.imagens?.length) return false;
	return Date.parse(instanteDoPost(dia, horario)) - agora >= ANTECEDENCIA_MINIMA;
}
function textosDoTikTok(legenda = "") {
	const texto = String(legenda || "").trim();
	const primeira = (texto.split("\n").find((l) => l.trim()) || "").replace(/#\S+/g, "").trim();
	return {
		titulo: primeira.length > 90 ? `${primeira.slice(0, 89).trimEnd()}…` : primeira,
		descricao: texto.slice(0, MAX_DESCRICAO_TIKTOK)
	};
}
// src/utils/dadosPublicos.js
var INDICES_ABERTOS = /* @__PURE__ */ new Set([
	"planos",
	"obrasDubladas",
	"redublagens",
	"pessoasDesativadas",
	"legendas",
	"tema",
	"estudios"
]);
var INDICES_EM_PARTES = /^(creditosFicha|dubladoresBusca)(-[0-9]{1,2})?$/;
var indicePublico = (id) => INDICES_ABERTOS.has(String(id)) || INDICES_EM_PARTES.test(String(id));
var caminhoDoIndice = (id) => `/dados/indices/${encodeURIComponent(id)}`;
var ID_DE_PESSOA = /^(\d{1,10}|mw-[a-z0-9-]{1,100})$/;
var DOCUMENTOS_DA_BORDA = {
	dublagens: /^(filme|serie):\d{1,10}$/,
	dubladores: ID_DE_PESSOA,
	atoresDublados: ID_DE_PESSOA,
	pessoas: ID_DE_PESSOA
};
var documentoPublico = (colecao, id) => Boolean(DOCUMENTOS_DA_BORDA[colecao]?.test(String(id ?? "")));
var caminhoDoDocumento = (colecao, id) => `/dados/doc/${colecao}/${encodeURIComponent(String(id))}`;
var caminhoDoEstudio = (slug) => `/dados/estudio/${slug}`;
var MAX_PAGINAS = 30;
var comPagina = (caminho, token) => token ? `${caminho}?pagina=${encodeURIComponent(token)}` : caminho;
var caminhoDasPartesDoDublador = (id) => `/dados/partes/dubladores/${encodeURIComponent(String(id))}`;
function valorDoFirestore(valor) {
	if (!valor || typeof valor !== "object") return null;
	if ("stringValue" in valor) return valor.stringValue;
	if ("integerValue" in valor) return Number(valor.integerValue);
	if ("doubleValue" in valor) return Number(valor.doubleValue);
	if ("booleanValue" in valor) return valor.booleanValue;
	if ("nullValue" in valor) return null;
	if ("mapValue" in valor) return camposDoFirestore(valor.mapValue?.fields);
	if ("arrayValue" in valor) return (valor.arrayValue?.values || []).map(valorDoFirestore);
	if ("timestampValue" in valor) return Date.parse(valor.timestampValue);
	if ("referenceValue" in valor) return valor.referenceValue;
	if ("geoPointValue" in valor) return { ...valor.geoPointValue };
	if ("bytesValue" in valor) return valor.bytesValue;
	return null;
}
function camposDoFirestore(campos = {}) {
	const saida = {};
	for (const [nome, valor] of Object.entries(campos || {})) saida[nome] = valorDoFirestore(valor);
	return saida;
}
var ehRespostaDaBorda = (corpo) => corpo?.borda === 1 && typeof corpo.existe === "boolean";
// src/utils/dubladorParecido.js
var normalizarParaComparar = (nome) => semAcentoMinusculo(nome).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
var MINIMO_PARA_LETRA = 8;
var chaveDoPar = (a, b) => [String(a), String(b)].sort().join("|");
var APELIDO = /^(.*?)\s*["“”'‘’]([^"“”'‘’]{2,30})["“”'‘’]\s*(.*)$/;
function variantesDoNome(nome) {
	const inteiro = normalizarParaComparar(nome);
	const m = String(nome || "").match(APELIDO);
	if (!m) return inteiro ? [inteiro] : [];
	const [, antes, apelido, depois] = m;
	return [...new Set([
		inteiro,
		normalizarParaComparar(`${antes} ${depois}`),
		normalizarParaComparar(`${apelido} ${depois}`)
	].filter((v) => v && v.includes(" ")))];
}
var temApelido = (nome) => APELIDO.test(String(nome || ""));
var mesmoPeloApelido = (a, b) => {
	if (!temApelido(a) && !temApelido(b)) return false;
	const va = new Set(variantesDoNome(a));
	return variantesDoNome(b).some((v) => va.has(v));
};
function umaLetra(a, b) {
	if (a === b) return {
		igual: true,
		diferenca: null
	};
	if (Math.abs(a.length - b.length) > 1) return null;
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) ? {
		igual: false,
		diferenca: [
			a[i],
			b[i],
			i
		]
	} : null;
	const [maior, menor] = a.length > b.length ? [a, b] : [b, a];
	return maior.slice(i + 1) === menor.slice(i) ? {
		igual: false,
		diferenca: [
			maior[i],
			"",
			i
		]
	} : null;
}
var PARES_DE_GENERO = /* @__PURE__ */ new Set(["ao", "ae"]);
function soGenero(a, [x, y, i]) {
	if (!x || !y) return false;
	return (i === a.length - 1 || a[i + 1] === " ") && PARES_DE_GENERO.has([x, y].sort().join(""));
}
function parecidosNormalizados(a, b) {
	if (!a || !b) return false;
	const r = umaLetra(a, b);
	if (!r) return false;
	if (r.igual) return true;
	if (Math.min(a.replace(/ /g, "").length, b.replace(/ /g, "").length) < MINIMO_PARA_LETRA) return false;
	return !soGenero(a.length >= b.length ? a : b, r.diferenca);
}
var normalizados = /* @__PURE__ */ new WeakMap();
function nomesDaLista(lista) {
	if (!normalizados.has(lista)) normalizados.set(lista, lista.map((d) => normalizarParaComparar(d?.nome)));
	return normalizados.get(lista);
}
function dubladorDoApp(nome, lista = [], desativado = () => false) {
	const alvo = normalizarParaComparar(nome);
	if (!alvo) return null;
	const nomes = nomesDaLista(lista);
	const alvoTemApelido = temApelido(nome);
	const variantesAlvo = new Set(variantesDoNome(nome));
	let igual = null;
	let parecido = null;
	let peloApelido = null;
	for (let i = 0; i < lista.length; i++) {
		const d = lista[i];
		const outro = nomes[i];
		if (!outro || desativado(d.id)) continue;
		if ((alvoTemApelido || temApelido(d.nome)) && outro !== alvo && variantesDoNome(d.nome).some((v) => variantesAlvo.has(v))) {
			if (!peloApelido || (d.obras || 0) > (peloApelido.obras || 0)) peloApelido = d;
			continue;
		}
		if (Math.abs(outro.length - alvo.length) > 1) continue;
		if (outro === alvo) {
			if (!igual || (d.obras || 0) > (igual.obras || 0)) igual = d;
		} else if (parecidosNormalizados(alvo, outro) && (!parecido || (d.obras || 0) > (parecido.obras || 0))) parecido = d;
	}
	return igual || peloApelido || parecido;
}
var PREFIXO_DO_PRIMEIRO_NOME = 3;
var MINIMO_SOBRENOME = 4;
function mesmaPessoaProvavelNormalizados(a, b) {
	if (!a || !b || a === b) return false;
	const pa = a.split(" ");
	const pb = b.split(" ");
	if (pa.length < 2 || pb.length < 2) return false;
	const sobrenome = pa[pa.length - 1];
	if (sobrenome !== pb[pb.length - 1] || sobrenome.length < MINIMO_SOBRENOME) return false;
	const [curto, longo] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
	if (curto[0] === longo[0] && curto.every((p) => longo.includes(p))) return true;
	if (pa.length !== pb.length || pa.slice(1).join(" ") !== pb.slice(1).join(" ")) return false;
	const [x, y] = [pa[0], pb[0]];
	if (x.length === y.length && x.slice(0, -1) === y.slice(0, -1)) return false;
	let comum = 0;
	while (comum < x.length && comum < y.length && x[comum] === y[comum]) comum++;
	return comum >= PREFIXO_DO_PRIMEIRO_NOME && x[0] === y[0];
}
function umComecaOOutro(a, b) {
	const [curto, longo] = [a.split(" "), b.split(" ")].sort((x, y) => x.length - y.length);
	return curto.length >= 2 && longo.length > curto.length && curto.every((p, i) => p === longo[i]);
}
function sugestaoDeMesmaPessoa(nome, lista = [], desativado = () => false) {
	const alvo = normalizarParaComparar(nome);
	if (!alvo) return null;
	const nomes = nomesDaLista(lista);
	let melhor = null;
	for (let i = 0; i < lista.length; i++) {
		const d = lista[i];
		if (!nomes[i] || desativado(d.id) || !(Number(d.obras) > 0)) continue;
		if ((mesmaPessoaProvavelNormalizados(alvo, nomes[i]) || umComecaOOutro(alvo, nomes[i])) && (!melhor || (d.obras || 0) > (melhor.obras || 0))) melhor = d;
	}
	return melhor;
}
function destinoDeNomeDesativado(nome, desativadas = {}, sugestao = null) {
	if (!desativadas?.[idLocalDe(nome)]) return null;
	return sugestao ? { usar: sugestao } : { fora: true };
}
// src/utils/indiceDublanet.js
var FORUNS_DUBLANET = {
	32: "filme",
	35: "serie",
	36: "serie",
	33: "ambos",
	34: "ambos",
	45: "ambos"
};
function entradasDoIndice(docs = []) {
	return docs.flatMap((d) => {
		try {
			const lista = JSON.parse(d?.dados || "[]");
			return Array.isArray(lista) ? lista.filter((e) => Array.isArray(e) && Number(e[0]) > 0 && e[1]) : [];
		} catch {
			return [];
		}
	});
}
function lerTituloDoTopico(titulo) {
	let texto = String(titulo || "").trim();
	let versao = "";
	let ano = null;
	const sufixo = texto.match(/\s+-\s+([^()]*)$/);
	if (sufixo) {
		const s = sufixo[1].trim();
		if (/^(19|20)\d{2}$/.test(s)) ano = Number(s);
		else if (/dublage|vers[aã]o/i.test(s)) versao = s;
		texto = texto.slice(0, sufixo.index).trim();
	}
	const nomes = [];
	for (const m of texto.matchAll(/\(([^()]*)\)/g)) {
		const dentro = m[1].trim();
		if (/^(19|20)\d{2}$/.test(dentro)) {
			ano = ano || Number(dentro);
			continue;
		}
		nomes.push(...dentro.split(/\s+\/\s+/));
	}
	const principal = texto.replace(/\([^()]*\)/g, " ").trim();
	return {
		nomes: [...new Set([principal, ...nomes].map(paraComparar).filter(Boolean))],
		ano,
		versao
	};
}
var FORUNS_ANIMACAO = /* @__PURE__ */ new Set([
	33,
	34,
	45
]);
var GENERO_ANIMACAO = 16;
var ehAnimacao = (midia) => Array.isArray(midia?.generoIds) && midia.generoIds.length ? midia.generoIds.map(Number).includes(16) : null;
function topicosDoTitulo(entradas, { titulo, tituloOriginal, ano = null, tipo = "filme", animacao = null } = {}, max = 3) {
	const alvos = new Set([titulo, tituloOriginal].map(paraComparar).filter(Boolean));
	if (!alvos.size) return [];
	const anoAlvo = Number(String(ano || "").slice(0, 4)) || null;
	const achados = [];
	for (const [tid, tituloTopico, forum] of entradas || []) {
		const tipoForum = FORUNS_DUBLANET[forum];
		if (tipoForum && tipoForum !== "ambos" && tipoForum !== tipo) continue;
		const deAnimacao = FORUNS_ANIMACAO.has(Number(forum));
		if (animacao === false && deAnimacao) continue;
		const lido = lerTituloDoTopico(tituloTopico);
		if (!lido.nomes.some((n) => alvos.has(n))) continue;
		if (anoAlvo && lido.ano && Math.abs(lido.ano - anoAlvo) > 1) continue;
		achados.push({
			tid: Number(tid),
			titulo: tituloTopico,
			forum: Number(forum) || null,
			versao: lido.versao,
			anoBate: Boolean(anoAlvo && lido.ano),
			nota: (anoAlvo && lido.ano ? 4 : 0) + (animacao && deAnimacao ? 2 : 0) + (lido.versao ? 0 : 1)
		});
	}
	return achados.sort((a, b) => b.nota - a.nota || b.tid - a.tid).slice(0, max).map(({ tid, titulo: t, forum, versao, anoBate }) => ({
		tid,
		titulo: t,
		forum,
		versao,
		anoBate
	}));
}
function topicosParaAutomatico(topicos = []) {
	if (!topicos.length || topicos.some((t) => t.versao)) return [];
	return topicos.slice(0, 3);
}
var linhasQueBatem = (lido) => (lido?.seguras?.length || 0) + (lido?.resultado?.linhas || []).filter((l) => l.situacao === "igual").length;
function escolherTopicoLido(lidos = []) {
	const batem = lidos.filter((l) => linhasQueBatem(l) > 0);
	const comAno = batem.filter((l) => l.topico?.anoBate);
	const candidatos = comAno.length ? comAno : batem;
	if (candidatos.length === 1) return { lido: candidatos[0] };
	if (candidatos.length > 1) {
		const [a, b] = [...candidatos].sort((x, y) => atoresPeloNome(y.resultado) - atoresPeloNome(x.resultado));
		const na = atoresPeloNome(a.resultado);
		if (na >= 2 && na >= 2 * atoresPeloNome(b.resultado)) return { lido: a };
		return { motivo: "varios-topicos" };
	}
	return { motivo: "nenhum-bateu" };
}
var ladoDa = (d) => ({
	id: d?.id ? String(d.id) : d?.local || null,
	nome: String(d?.nome || "").trim()
});
var CASOU_FORTE = /* @__PURE__ */ new Set(["nome", "escolha"]);
var atoresPeloNome = (resultado) => (resultado?.linhas || []).filter((l) => l.como === "nome").length;
var topicoConfirmado = (resultado, anoBate) => Boolean(anoBate) || atoresPeloNome(resultado) >= 2;
function divergenciasDoTopico(resultado, pares = {}, anoBate = true) {
	if (!topicoConfirmado(resultado, anoBate)) return [];
	return (resultado?.linhas || []).filter((l) => l.situacao === "soma" && l.ator && l.novos?.length && CASOU_FORTE.has(l.como)).map((l) => ({
		ator: l.ator.nome || l.ator.personagem || "",
		atorId: l.ator.id ? String(l.ator.id) : null,
		personagem: l.ator.personagem || "",
		cadastrado: (l.existentes || []).map(ladoDa).filter((d) => d.nome),
		dublanet: l.novos.map(ladoDa).filter((d) => d.nome)
	})).filter((item) => !pares[chaveDoParDaDivergencia(item)]).slice(0, 20);
}
var ladoDoPar = (d) => d?.id ? String(d.id) : `nome:${normalizarParaComparar(d?.nome)}`;
var chaveDoParDaDivergencia = (item) => chaveDoPar(ladoDoPar(item?.cadastrado?.[0]), ladoDoPar(item?.dublanet?.[0]));
var nomes = (lado) => lado.map((d) => d.nome).join(" / ");
var textoDasDivergencias = (lista = []) => lista.map((d) => `${d.ator}: ${nomes(d.cadastrado) || "?"} × DubLanet ${nomes(d.dublanet)}`).join("; ").slice(0, 900);
function linhasSegurasDoTopico(resultado, anoBate, linhasSeguras) {
	const seguras = linhasSeguras(resultado, anoBate);
	if (anoBate) return seguras;
	return (resultado?.linhas || []).filter((l) => l.como === "nome").length >= 2 ? seguras : [];
}
// src/utils/fontes.js
var ESPACOS_DA_WIKI = /^(especial|special|arquivo|file|imagem|image|categoria|category|predefini[cç][aã]o|template|usu[aá]rio|user|mediawiki|ajuda|help|discuss[aã]o|talk)\s*:/i;
function tituloDaPaginaWiki(texto) {
	const bruto = String(texto || "").trim();
	if (!bruto || /\s/.test(bruto.split(/[?#]/)[0])) return "";
	let url;
	try {
		url = new URL(/^https?:\/\//i.test(bruto) ? bruto : `https://${bruto}`);
	} catch {
		return "";
	}
	if (!/^dublagem\.(fandom|wikia)\.com$/i.test(url.hostname)) return "";
	let titulo = url.pathname.match(/\/wiki\/(.+)$/)?.[1] || "";
	try {
		titulo = decodeURIComponent(titulo);
	} catch {}
	titulo = (titulo || url.searchParams.get("title") || "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
	return titulo && !ESPACOS_DA_WIKI.test(titulo) ? titulo : "";
}
// src/utils/ligacoesObra.js
function tituloWikiNormalizado(titulo) {
	const t = String(titulo || "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
	return t ? t[0].toUpperCase() + t.slice(1) : "";
}
function resumoDoTituloWiki(titulo) {
	const t = tituloWikiNormalizado(titulo);
	if (!t) return null;
	let h = 0x811c9dc5;
	for (const c of t) {
		h ^= c.codePointAt(0);
		h = Math.imul(h, 16777619) >>> 0;
	}
	return h.toString(36).padStart(7, "0");
}
var positivo = (v) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
var ehWiki = (url) => /dublagem\.fandom\.com|wikia/i.test(String(url || ""));
var idAnilist = (url) => positivo((String(url || "").match(/anilist\.co\/anime\/(\d{1,9})/i) || [])[1]);
function ligacoesDaFonte(fonte) {
	const url = fonte?.url;
	if (!url) return {};
	if (ehWiki(url)) {
		const titulo = String(fonte.titulo || tituloDaPaginaWiki(url) || "").slice(0, 300) || null;
		const pageid = positivo(fonte.pageid);
		return pageid || titulo ? { wiki: {
			pageid,
			titulo
		} } : {};
	}
	const tid = idDoTopicoDublanet(url);
	if (tid) return { dublanet: { tid } };
	const id = idAnilist(url);
	if (id) return { anilist: {
		id,
		mal: null
	} };
	return {};
}
function juntarLigacoes(...lista) {
	const saida = {};
	for (const l of lista) for (const [fonte, valor] of Object.entries(l || {})) {
		if (!valor || typeof valor !== "object") continue;
		const atual = saida[fonte] || {};
		const novo = { ...atual };
		for (const [k, v] of Object.entries(valor)) if (v !== null && v !== void 0 && v !== "") novo[k] = v;
		for (const [k, v] of Object.entries(atual)) if (novo[k] === void 0) novo[k] = v;
		saida[fonte] = novo;
	}
	return saida;
}
var ligacoesDaObra = (dados = {}) => juntarLigacoes(ligacoesDaFonte(dados?.fonte), dados?.ligacoes);
function entradaDasLigacoes(chave, lig = {}) {
	const [tipo, id] = String(chave || "").split(":");
	const num = positivo(id);
	if (!num || !["filme", "serie"].includes(tipo)) return null;
	const partes = [
		lig.wiki?.pageid ? `w${lig.wiki.pageid}` : lig.wiki?.titulo ? `u${resumoDoTituloWiki(lig.wiki.titulo)}` : null,
		lig.dublanet?.tid ? `d${lig.dublanet.tid}` : null,
		lig.anilist?.id ? `a${lig.anilist.id}` : null
	].filter(Boolean);
	return partes.length ? [`${tipo[0]}${num}`, ...partes].join(":") : null;
}
function montarIndiceLigacoes(docs = []) {
	const entradas = [];
	const porFonte = {
		wiki: 0,
		dublanet: 0,
		anilist: 0
	};
	let wikiSemPageid = 0;
	for (const d of docs) {
		const dados = (typeof d?.data === "function" ? d.data() : d?.dados) || {};
		const chave = dados.chave || d?.id;
		const lig = ligacoesDaObra(dados);
		if (lig.wiki) {
			if (lig.wiki.pageid) porFonte.wiki++;
			else wikiSemPageid++;
		}
		if (lig.dublanet?.tid) porFonte.dublanet++;
		if (lig.anilist?.id) porFonte.anilist++;
		const e = entradaDasLigacoes(chave, lig);
		if (e) entradas.push(e);
	}
	entradas.sort();
	const dados = entradas.join(" ");
	return {
		dados,
		total: entradas.length,
		bytes: dados.length,
		porFonte,
		wikiSemPageid
	};
}
// src/utils/suspeitosDeCasamento.js
var RELACAO_PT = /^(m[ãa]e|pai|irm[ãa]o?|filh[oa]|av[óôo]|vov[óôo]|tio|tia|amig[oa]|espos[ao]|marido|mulher|namorad[oa]|prim[oa]|sobrinh[oa]|net[oa]|cunhad[oa]|sogr[oa]|madrasta|padrasto|entead[oa]|noiv[oa]|ex-(mulher|marido|namorad[oa]|espos[ao]))\s+(d[oae]s?)\s+\S/i;
var RELACAO_EN = /['’]s\s+(mom|mum|mother|dad|father|wife|husband|friend|brother|sister|son|daughter|boyfriend|girlfriend|grandma|grandmother|grandpa|grandfather|uncle|aunt)\b/i;
var pareceRelacao = (personagem) => {
	const t = String(personagem || "").trim();
	return Boolean(t) && (RELACAO_PT.test(t) || RELACAO_EN.test(t));
};
function suspeitosDeCasamento(docs = [], max = 200) {
	const saida = [];
	for (const d of docs) {
		const dados = (typeof d?.data === "function" ? d.data() : d?.dados) || {};
		const chave = dados.chave || d?.id;
		for (const [atorId, valor] of Object.entries(dados.atores || {})) {
			if (!valor || valor.local || valor.foraDoElenco || !pareceRelacao(valor.personagem)) continue;
			if (saida.length >= max) return saida;
			saida.push({
				chave,
				atorId,
				personagem: String(valor.personagem).slice(0, 120),
				dubladores: (valor.lista || []).map((x) => x?.nome).filter(Boolean).slice(0, 4)
			});
		}
	}
	return saida;
}
var limpo = (texto) => String(texto || "").replace(/\s+/g, " ").trim();
function primeiroDaLista(texto) {
	const partes = [];
	let atual = "";
	let nivel = 0;
	for (const ch of texto) {
		if (ch === "(") nivel++;
		if (ch === ")") nivel = Math.max(0, nivel - 1);
		if (ch === "," && !nivel) {
			partes.push(atual);
			atual = "";
			continue;
		}
		atual += ch;
	}
	partes.push(atual);
	const ultimo = partes.pop().split(/\s+e\s+(?![^(]*\))/);
	const todas = [...partes, ...ultimo].map((p) => p.trim()).filter(Boolean);
	if (todas.length < 2 || todas.some((p) => p.split(/\s+/).length > 5)) return texto;
	return todas[0];
}
function nomeDaFicha(linha, ator) {
	const bruto = primeiroDaLista(limpo(linha?.personagem));
	if (!bruto) return null;
	const { nome } = analisarPersonagem(bruto);
	if (!nome) return null;
	const doTmdb = paraComparar(analisarPersonagem(personagemPtBr(ator?.personagem || "")).nome);
	if (paraComparar(nome) === doTmdb) return null;
	return nome.slice(0, 200);
}
// src/services/dublagemWiki/marcacao.js
function limparMarcacao(valor) {
	return semMarcacaoDeForum(valor).replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/\[\[(?:Arquivo|File|Imagem|Image):[^\]]*\]\]/gi, "").replace(/\[\[(?:Categoria|Category|[a-z]{2}(?:-[a-z]{2,4})?):[^\]]*\]\]/g, "").replace(/\]\]\s*\[\[/g, "]]\n[[").replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]*)\]\]/g, "$1").replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1").replace(/'{2,}/g, "").replace(/<(br|hr)\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").trim();
}
var normalizarNome = paraComparar;
function cortarProximoCampo(valor) {
	const leitor = leitorDeCampos();
	for (let i = 0; i < valor.length; i++) {
		const r = leitor(valor, i);
		if (r === "campo") return valor.slice(0, i);
		if (r === "par") i++;
	}
	return valor;
}
var INICIO_DE_CAMPO = /^\|\s*[^\s|=[\]{}<>]+\s*=/;
var LINK_DE_ARQUIVO = /^\[\[\s*(?:arquivo|file|imagem|image|media|m[ií]dia)\s*:/i;
function leitorDeCampos({ qualquerBarra = false } = {}) {
	let colchetes = 0;
	let chaves = 0;
	let arquivo = false;
	return (texto, i) => {
		const par = texto[i] + (texto[i + 1] || "");
		if (par === "[[") {
			if (!colchetes) arquivo = LINK_DE_ARQUIVO.test(texto.slice(i, i + 20));
			colchetes++;
			return "par";
		}
		if (par === "]]") {
			colchetes = Math.max(0, colchetes - 1);
			return "par";
		}
		if (par === "{{") {
			chaves++;
			return "par";
		}
		if (par === "}}") {
			chaves = Math.max(0, chaves - 1);
			return "par";
		}
		if (texto[i] === "\n") {
			colchetes = 0;
			return null;
		}
		if (texto[i] !== "|" || chaves) return null;
		if (!colchetes) return qualquerBarra || texto[i + 1] === "|" || INICIO_DE_CAMPO.test(texto.slice(i, i + 80)) ? "campo" : null;
		if (!arquivo && INICIO_DE_CAMPO.test(texto.slice(i, i + 80))) {
			colchetes = 0;
			return "campo";
		}
		return null;
	};
}
function campoInfobox(texto, nome) {
	const re = new RegExp(`\\|\\s*${nome}\\s*=([^\\n]*)`, "i");
	const m = texto.match(re);
	return m ? cortarProximoCampo(m[1]) : "";
}
function secao(texto, titulos, nivel = 2) {
	const linhas = texto.split("\n");
	const marca = "=".repeat(nivel);
	const alvo = titulos.map(normalizarNome);
	let inicio = -1;
	for (let i = 0; i < linhas.length; i++) {
		const m = linhas[i].match(/^(=+)\s*(.*?)\s*\1\s*$/);
		if (!m) continue;
		if (inicio === -1) {
			if (m[1] === marca && alvo.includes(normalizarNome(m[2]))) inicio = i + 1;
		} else if (m[1].length <= nivel) return linhas.slice(inicio, i).join("\n");
	}
	return inicio === -1 ? "" : linhas.slice(inicio).join("\n");
}
function secoesQueComecam(texto, prefixos, nivel = 2) {
	const linhas = texto.split("\n");
	const alvo = prefixos.map(normalizarNome);
	const trechos = [];
	let inicio = -1;
	const fechar = (fim) => {
		if (inicio >= 0) trechos.push(linhas.slice(inicio, fim).join("\n"));
		inicio = -1;
	};
	for (let i = 0; i < linhas.length; i++) {
		const m = linhas[i].match(/^(=+)\s*(.*?)\s*\1\s*$/);
		if (!m || m[1].length > nivel) continue;
		fechar(i);
		const titulo = normalizarNome(m[2]);
		if (m[1].length === nivel && alvo.some((a) => titulo === a || titulo.startsWith(`${a} `))) inicio = i;
	}
	fechar(linhas.length);
	return trechos.join("\n");
}
function lerCelula(celula) {
	let profundidade = 0;
	for (let i = 0; i < celula.length; i++) {
		const par = celula.slice(i, i + 2);
		if (par === "[[" || par === "{{") {
			profundidade++;
			i++;
			continue;
		}
		if (par === "]]" || par === "}}") {
			profundidade--;
			i++;
			continue;
		}
		if (celula[i] === "|" && profundidade === 0) {
			const antes = celula.slice(0, i);
			if (/=/.test(antes) && !/\[\[/.test(antes)) {
				const rs = antes.match(/rowspan\s*=\s*"?(\d+)/i);
				const cs = antes.match(/colspan\s*=\s*"?(\d+)/i);
				return {
					conteudo: celula.slice(i + 1),
					rowspan: rs ? Number(rs[1]) : 1,
					colspan: cs ? Number(cs[1]) : 1
				};
			}
			break;
		}
	}
	return {
		conteudo: celula,
		rowspan: 1,
		colspan: 1
	};
}
function lerTabela(corpo) {
	const pendentes = [];
	const gradeCabecalho = [];
	const linhas = [];
	let corpoComecou = false;
	for (const bloco of corpo.split(/\n\|-[^\n]*/)) {
		const celulas = [];
		for (const linha of bloco.split("\n")) {
			if (linha.trimStart().startsWith("{|")) continue;
			if (linha.startsWith("!")) linha.slice(1).split("!!").forEach((c) => celulas.push({
				...lerCelula(c),
				cabecalho: true
			}));
			else if (linha.startsWith("|") && !linha.startsWith("|}")) linha.slice(1).split("||").forEach((c) => celulas.push({
				...lerCelula(c),
				cabecalho: false
			}));
			else if (celulas.length && linha.trim()) celulas[celulas.length - 1].conteudo += `\n${linha}`;
		}
		if (!celulas.length) continue;
		const soCabecalho = celulas.every((c) => c.cabecalho);
		const comTexto = celulas.filter((c) => limparMarcacao(c.conteudo));
		const faixa = comTexto.length === 1 && comTexto[0].colspan >= 3;
		if (soCabecalho && (corpoComecou || faixa && gradeCabecalho.length)) {
			linhas.push({ separador: celulas.map((c) => limparMarcacao(c.conteudo)).filter(Boolean).join(" ") });
			continue;
		}
		const completa = [];
		let coluna = 0;
		const pularEsticadas = () => {
			while (pendentes[coluna]?.restantes > 0) {
				completa[coluna] = pendentes[coluna].conteudo;
				pendentes[coluna].restantes--;
				coluna++;
			}
		};
		for (const celula of celulas) {
			pularEsticadas();
			for (let k = 0; k < celula.colspan; k++) {
				completa[coluna] = celula.conteudo;
				if (celula.rowspan > 1) pendentes[coluna] = {
					conteudo: celula.conteudo,
					restantes: celula.rowspan - 1
				};
				coluna++;
			}
		}
		pularEsticadas();
		if (soCabecalho) gradeCabecalho.push(completa.map((c) => limparMarcacao(c || "")));
		else {
			corpoComecou = true;
			linhas.push(completa);
		}
	}
	const total = Math.max(0, ...gradeCabecalho.map((l) => l.length), ...linhas.map((l) => l.length || 0));
	return {
		colunas: Array.from({ length: total }, (_, i) => {
			const rotulos = [];
			for (const linha of gradeCabecalho) {
				const r = (linha[i] || "").replace(/\n/g, " ").trim();
				if (r && rotulos[rotulos.length - 1] !== r) rotulos.push(r);
			}
			return rotulos;
		}),
		linhas
	};
}
function lerTabelas(trecho) {
	const tabelas = [];
	let titulo = "";
	const linhas = trecho.split("\n");
	for (let i = 0; i < linhas.length; i++) {
		const cab = linhas[i].match(/^(=+)\s*(.*?)\s*\1\s*$/);
		if (cab) {
			titulo = limparMarcacao(cab[2]);
			continue;
		}
		if (!linhas[i].trim().startsWith("{|")) continue;
		let fim = i + 1;
		while (fim < linhas.length && !linhas[fim].startsWith("|}")) fim++;
		tabelas.push({
			titulo,
			...lerTabela(linhas.slice(i, fim).join("\n"))
		});
		i = fim;
	}
	return tabelas;
}
var ehImagem = (celula) => /\[\[(Arquivo|File|Imagem|Image):|\{\{\s*Arquivo/i.test(celula);
var semValor = (v) => !v || /^[?\-–—]+$/.test(v.trim());
function separarPeloE(trecho) {
	const m = String(trecho).match(/^(.+?)\s+e\s+(.+)$/);
	if (!m) return [trecho];
	const palavras = (t) => t.replace(/⟦\d+⟧/g, "").trim().split(/\s+/).filter(Boolean).length;
	return palavras(m[1]) >= 2 && palavras(m[2]) >= 2 && /^\p{Lu}/u.test(m[2]) ? [m[1], m[2]] : [trecho];
}
var semPontuacaoNoFim = (nome) => nome.replace(/[\s,;:?!]+$/, "").replace(/(\p{L}{3,})\.$/u, (m, palavra) => /^(jr|sr|filho|neto)$/i.test(palavra) ? m : palavra);
function separarNomesComNota(valor) {
	const notas = [];
	const guardar = (texto) => {
		notas.push(limparMarcacao(texto).replace(/\s+/g, " ").replace(/^\(|\)$/g, "").trim());
		return ` ⟦${notas.length - 1}⟧`;
	};
	return limparMarcacao(String(valor || "").replace(/(?:<br\s*\/?>\s*)?<small>([\s\S]*?)<\/small>/gi, (_, nota) => guardar(nota))).replace(/\(([^)]*)\)/g, (_, nota) => guardar(nota)).split(/\n|\s*\/\s*|;|,/).flatMap(separarPeloE).map((trecho) => {
		const observacao = [...trecho.matchAll(/⟦(\d+)⟧/g)].map((m) => notas[Number(m[1])]).filter((n) => n && !semValor(n) && !/temporad/i.test(n)).join("; ");
		return {
			nome: semPontuacaoNoFim(trecho.replace(/⟦\d+⟧/g, "").replace(/\s+/g, " ").trim()),
			observacao: observacao || null
		};
	}).filter((d) => !semValor(d.nome) && !naoEhNomeDePessoa(d.nome));
}
var separarNomes = (valor) => separarNomesComNota(valor).map((d) => d.nome);
var SO_LOCAL = /^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i;
var curtoDemais = (v) => soLetrasENumeros(v).length < 2;
var naoEhEstudio = (v) => !v || semValor(v) || curtoDemais(v) || /^\?+$/.test(v) || SO_LOCAL.test(v.trim()) || /dublagem|vers[aã]o|\bTV\b|cinema|dvd|vhs|streaming|original|^\d+$/i.test(v);
function estudioDaColuna(rotulos) {
	const ultimo = rotulos[rotulos.length - 1] || "";
	if (rotulos.length > 1) {
		const nome = ultimo.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
		return naoEhEstudio(nome) ? null : nome;
	}
	const m = ultimo.match(/\(([^)]+)\)/);
	return m && !naoEhEstudio(m[1].trim()) ? m[1].trim() : null;
}
function semSecao(texto, titulos) {
	const alvo = titulos.map(normalizarNome);
	const saida = [];
	let pulando = 0;
	for (const linha of String(texto || "").split("\n")) {
		const m = linha.match(/^(=+)\s*(.*?)\s*\1\s*$/);
		if (m && pulando && m[1].length <= pulando) pulando = 0;
		if (!pulando && m && alvo.includes(normalizarNome(m[2]))) {
			pulando = m[1].length;
			continue;
		}
		if (!pulando) saida.push(linha);
	}
	return saida.join("\n");
}
// src/utils/listaImportacao.js
var observacaoJunta = (gravada, daWiki) => gravada && !(papelDaObservacao(daWiki) && !papelDaObservacao(gravada)) ? gravada : daWiki || gravada || null;
var atorDaLinha = (l) => {
	const personagemBr = l.linha ? nomeDaFicha(l.linha, l.ator) : null;
	return personagemBr ? {
		...l.ator,
		personagemBr
	} : l.ator;
};
var mesmoDublador = (a, b) => a.id && b.id && Number(a.id) === Number(b.id) || normalizarNome(a.nome) === normalizarNome(b.nome) || mesmoPeloApelido(a.nome, b.nome);
var unirTemporadas = (a, b) => [.../* @__PURE__ */ new Set([...a || [], ...b || []])].sort((x, y) => x - y);
function listaFinal(linha, estudioPadrao = null, { mapa = null, unica = null, versoesAtuais = [] } = {}) {
	const estudioDe = (d) => d.estudio || estudioPadrao || null;
	const jaEstava = (e) => e.versoes?.length ? e.versoes : mapa ? versoesDoDublador(e, versoesAtuais) : [];
	const daImportacao = (d) => {
		if (!mapa) return d.versoes || [];
		const ids = trocarIdsDasVersoes(d.versoes, mapa);
		return ids.length ? ids : unica ? [unica] : [];
	};
	return [...linha.existentes.map((e) => {
		const d = linha.dubladores.find((x) => mesmoDublador(e, x));
		if (!d) return mapa && !e.versoes?.length ? {
			...e,
			versoes: jaEstava(e)
		} : e;
		return {
			...e,
			estudio: e.estudio || estudioDe(d),
			estudios: e.estudios || d.estudios || null,
			temporadas: unirTemporadas(e.temporadas, d.temporadas),
			observacao: observacaoJunta(e.observacao, d.observacao),
			papel: papelDe(e) || d.papel || null,
			imagem: e.imagem || d.imagem || null,
			versoes: mapa ? [.../* @__PURE__ */ new Set([...jaEstava(e), ...daImportacao(d)])].sort() : e.versoes?.length ? e.versoes : d.versoes || []
		};
	}), ...linha.novos.map(({ sugestao, ...d }) => ({
		...d,
		estudio: estudioDe(d),
		temporadas: d.temporadas || [],
		versoes: daImportacao(d),
		origem: linha.origem || "wiki"
	}))];
}
function entradasDaImportacao(linhas, estudioPadrao = null, fichaImportada = null, fichaAtual = null, { vozes = [], vozesAtuais = [] } = {}) {
	const vinda = normalizarFicha(fichaImportada);
	const comEstudio = (vozes || []).map((v) => ({
		...v,
		estudio: v.estudio || estudioPadrao || null
	}));
	const somarVozes = (opcoes) => comEstudio.length ? juntarVozes(vozesAtuais, comEstudio, opcoes) : null;
	if (!vinda.versoes.length) return {
		entradas: linhas.map((l) => ({
			ator: atorDaLinha(l),
			lista: listaFinal(l, estudioPadrao)
		})),
		ficha: null,
		vozesAdicionais: somarVozes()
	};
	if (vinda.versoes.length === 1 && !vinda.versoes[0].estudio && estudioPadrao) vinda.versoes[0].estudio = estudioPadrao;
	const versoesAtuais = normalizarFicha(fichaAtual).versoes;
	const { ficha, mapa } = juntarFichas(versoesAtuais.length ? { versoes: versoesAtuais } : null, vinda);
	const unica = vinda.versoes.length === 1 ? mapa[vinda.versoes[0].id] || null : null;
	const opcoes = {
		mapa,
		unica,
		versoesAtuais
	};
	return {
		entradas: linhas.map((l) => ({
			ator: atorDaLinha(l),
			lista: listaFinal(l, estudioPadrao, opcoes)
		})),
		ficha,
		vozesAdicionais: somarVozes({
			mapa,
			unica
		})
	};
}
var estudiosUsados = (linhas, estudioPadrao = null) => [...new Set(linhas.flatMap((l) => l.novos.flatMap((d) => d.estudios?.length ? d.estudios.map((e) => e.nome) : [d.estudio || estudioPadrao])).flatMap(nomesDoEstudio))];
// src/utils/classificarNome.js
var MOTIVOS_FORA = {
	papel: "parece papel ou crédito técnico, não pessoa",
	personagem: "é o nome de um personagem da obra",
	titulo: "parece título de episódio ou de obra",
	palavra: "não é nome de pessoa"
};
var TECNICOS = /* @__PURE__ */ new Set([
	"locucao",
	"locucoes",
	"placas",
	"placa",
	"letreiros",
	"letreiro",
	"narracao",
	"insert",
	"inserts",
	"coro",
	"coral",
	"vozes",
	"voz",
	"cancoes",
	"cancao",
	"musicas",
	"figurantes",
	"figurante",
	"multidao",
	"elenco",
	"creditos"
]);
var PAPEIS = new Set(`narrador narradora taxista morador moradora policial policia garcom garconete guarda soldado vendedor
vendedora reporter apresentador apresentadora locutor locutora medico medica enfermeiro enfermeira padeiro padeira motorista
seguranca crianca menino menina garoto garota homem mulher senhor senhora velho velha idoso idosa aluno aluna professor professora
cliente funcionario funcionaria recepcionista atendente piloto capitao sargento tenente general almirante rei rainha principe
princesa monstro robo alienigena filho filha pai mae irmao irma esposa marido namorada namorado amigo amiga vizinho vizinha chefe
juiz juiza advogado advogada ladrao bandido pirata cantor cantora anunciante entregador entregadora carteiro porteiro porteira
bombeiro jornalista radialista comentarista operador operadora agente detetive doutor doutora cozinheiro cozinheira empregada
mordomo fazendeiro pescador marinheiro cowboy caubói xerife prefeito presidente ministro bebe bebes torcedor torcida publico
convidado convidada passageiro passageira estudante paciente cientista assistente secretaria secretario fantasma zumbi`.split(/\s+/));
var SOLTAS = /* @__PURE__ */ new Set([
	"ausente",
	"confirmar",
	"a confirmar",
	"indefinido",
	"indefinida",
	"desconhecido",
	"desconhecida",
	"nenhum",
	"nenhuma",
	"n/a",
	"tbd",
	"outros",
	"outras",
	"diversos",
	"diversas",
	"sem dublagem",
	"original",
	"personagens",
	"por",
	"inaudivel",
	"jr",
	"jr.",
	"sr",
	"sr.",
	"dublador",
	"dubladora",
	"dublagem",
	"diretor",
	"diretora",
	"direcao"
]);
var RESTO_DE_PAPEL = /^(#?\d+|[ivx]+|\(.*\)|(do|da|de|dos|das|e)\s.+)?$/i;
var PREFIXOS = /^(mc|mac|de|le|la|di|da|du|van|von|o)$/i;
var nomeInteiro = (n) => n && !naoEhNomeDePessoa(n) && !motivoDoNomeSuspeito(n) && n.split(/\s+/).length >= 2;
function partesDoNome(nome) {
	const t = String(nome || "").trim();
	if (/\sou\s/i.test(t)) return [];
	let partes = [];
	if (t.includes("/")) partes = t.split(/\s*\/\s*/);
	else if (/\s+e\s+/.test(t)) partes = t.split(/\s+e\s+/);
	else {
		const m = [...t.matchAll(/(\p{L}+)(\p{Lu}\p{Ll}{2,})/gu)].find((x) => /\p{Ll}{2,}$/u.test(x[1]) && !PREFIXOS.test(x[1]) && x[1].replace(/^\p{Lu}/u, "").length >= 3);
		if (m) partes = [t.slice(0, m.index + m[1].length), t.slice(m.index + m[1].length)];
	}
	partes = partes.map((p) => limparNomeDePessoa(p));
	return partes.length >= 2 && partes.every(nomeInteiro) ? partes : [];
}
function motivoDePapel(nome) {
	const [primeira = "", ...resto] = semAcentoMinusculo(String(nome || "")).replace(/\s+/g, " ").trim().split(" ");
	if (TECNICOS.has(primeira)) return MOTIVOS_FORA.papel;
	if (PAPEIS.has(primeira) && RESTO_DE_PAPEL.test(resto.join(" "))) return MOTIVOS_FORA.papel;
	return null;
}
function classeDoNome(nome, { conhecida = false, personagens = null } = {}) {
	const cru = String(nome || "").trim();
	const normal = semAcentoMinusculo(cru).replace(/\s+/g, " ");
	const partes = partesDoNome(cru);
	if (partes.length) return {
		classe: "dividir",
		motivo: "parece mais de uma pessoa",
		partes
	};
	const papel = motivoDePapel(cru);
	if (papel && !conhecida) return {
		classe: "papel",
		motivo: papel
	};
	if (personagens?.has?.(normal) && !conhecida) return {
		classe: "papel",
		motivo: MOTIVOS_FORA.personagem
	};
	if (naoEhNomeDePessoa(cru)) return {
		classe: "lixo",
		motivo: motivoDoNomeSuspeito(cru) || MOTIVOS_FORA.palavra
	};
	const suspeito = conhecida ? null : motivoDoNomeSuspeito(cru);
	if (suspeito) return {
		classe: "lixo",
		motivo: suspeito
	};
	if (SOLTAS.has(normal)) return {
		classe: "lixo",
		motivo: MOTIVOS_FORA.palavra
	};
	const palavras = normal.split(" ").filter(Boolean);
	if (/^(o|a|os|as|um|uma)$/.test(palavras[0]) && palavras.length >= 3 && !conhecida) return {
		classe: "lixo",
		motivo: MOTIVOS_FORA.titulo
	};
	if (palavras.length === 1 && !conhecida) return {
		classe: "duvida",
		motivo: "uma palavra só, sem cadastro no TMDB"
	};
	return {
		classe: "pessoa",
		motivo: null
	};
}
function personagensDaObra$1(...listas) {
	const saida = /* @__PURE__ */ new Set();
	for (const lista of listas) for (const item of lista || []) for (const p of String(item?.personagem || "").split(/\s+\/\s+/)) {
		const n = semAcentoMinusculo(p).replace(/\s+/g, " ").trim();
		if (n.length >= 3) saida.add(n);
	}
	return saida;
}
// src/utils/outrasVozes.js
function lerVozAdicional(texto) {
	const t = String(texto || "").replace(/\s+/g, " ").trim();
	const [antes, ...papel] = t.split(/\s[-–—]\s/);
	const notas = [papel.join(" - ").replace(/\s*\([^)]*\)\s*/g, " ").trim(), ...[...t.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim())].filter(Boolean);
	return {
		nome: antes.replace(/\s*\([^)]*\)\s*/g, " ").replace(/[.*]+$/g, "").replace(/\s+/g, " ").trim(),
		nota: notas.join("; ").slice(0, 80) || null
	};
}
function partesDaLista(valor) {
	const guardados = [];
	const protegido = String(valor || "").replace(/\([^)]*\)/g, (m) => `\uE000${guardados.push(m) - 1}\uE000`);
	const voltar = (p) => p.replace(/\uE000(\d+)\uE000/g, (_, i) => guardados[Number(i)]);
	return protegido.split(/\s*[\n;]\s*/).flatMap((linha) => /\s[-–—]\s/.test(linha) ? [linha] : linha.split(/\s*[,/]\s*|\s+e\s+/)).map(voltar);
}
function vozesDasOutrasVozes(valor) {
	const vozes = partesDaLista(String(valor || "").replace(/\.?\s*(entre outros|e outros|etc)\.?\s*$/i, "")).map(lerVozAdicional).filter((v) => v.nome.length >= 3 && /\p{L}/u.test(v.nome));
	const porNome = /* @__PURE__ */ new Map();
	for (const v of vozes) if (!porNome.has(v.nome.toLowerCase())) porNome.set(v.nome.toLowerCase(), v);
	return [...porNome.values()];
}
var notasDasVozes = (vozes = []) => Object.fromEntries(vozes.filter((v) => v.nota).map((v) => [v.nome.toLowerCase(), v.nota]));
// src/services/dublagemWiki/dublanet.js
var CAMPOS_FICHA_DUBLANET = {
	estudio: /^est[uú]dios?$/i,
	midia: /^m[ií]dias?$/i,
	direcao: /^dire[cç][aã]o$/i,
	traducao: /^tradu[cç][aã]o$/i
};
function lerNotaDublanet(nota) {
	const n = nota.trim();
	if (/^\d+(\s*[-–]\s*\d+)?(\s*(,|e)\s*\d+(\s*[-–]\s*\d+)?)*$/.test(n)) {
		const temporadas = [];
		for (const parte of n.split(/\s*(?:,|\be\b)\s*/)) {
			const [ini, fim] = parte.split(/\s*[-–]\s*/).map(Number);
			for (let t = ini; t <= (fim || ini); t += 1) temporadas.push(t);
		}
		return { temporadas };
	}
	const episodios = n.match(/\b\d+\.\d+\b/g);
	if (episodios && /^[\d.\s,e]+$/.test(n)) return {
		temporadas: [...new Set(episodios.map((e) => Number(e.split(".")[0])))],
		observacao: `${episodios.length > 1 ? "episódios" : "episódio"} ${n}`
	};
	return { observacao: n };
}
function interpretarFormatoDublanet(texto) {
	const linhasTexto = limparMarcacao(String(texto || "").replace(/\{\{[^}]*\}\}/g, "")).split("\n").map((l) => l.trim().replace(/^[*#:]+\s*/, ""));
	const ficha = {};
	const porAtor = /* @__PURE__ */ new Map();
	const adicionais = [];
	let temporadasDaSecao = [];
	let lendoAdicionais = false;
	for (let i = 0; i < linhasTexto.length; i += 1) {
		const linha = linhasTexto[i];
		if (!linha) continue;
		const rotulo = linha.match(/^([^:]{3,20}):\s*(.*)$/);
		const campo = rotulo && Object.keys(CAMPOS_FICHA_DUBLANET).find((c) => CAMPOS_FICHA_DUBLANET[c].test(rotulo[1].trim()));
		if (campo) {
			let valor = rotulo[2];
			while (!valor && i + 1 < linhasTexto.length) valor = linhasTexto[++i];
			ficha[campo] = valor.trim();
			continue;
		}
		if (/^outras vozes:?$/i.test(linha)) {
			lendoAdicionais = true;
			continue;
		}
		if (lendoAdicionais && linha.includes(",")) {
			for (const nome of linha.replace(/\.?\s*entre outros\.?$/i, "").split(",")) {
				const limpo = nome.replace(/\s+/g, " ").trim();
				if (limpo && !semValor(limpo)) adicionais.push(limpo);
			}
			continue;
		}
		if (!linha.includes(":") && !linha.includes("(")) {
			const t = linha.match(/(\d+)\s*[ªº]?\s*temporada/i);
			temporadasDaSecao = t ? [Number(t[1])] : [];
			lendoAdicionais = false;
			continue;
		}
		lendoAdicionais = false;
		const m = linha.match(/^([^():]+?)\s*\((.*)\)\s*:\s*(.+)$/);
		if (!m) continue;
		const original = m[1].trim();
		const personagemTexto = m[2].replace(/\s*\/\s*/g, " / ").trim();
		if (naoEhNomeDePessoa(original) || ehCreditoTecnico(personagemTexto)) continue;
		const personagem = ehNaoCreditado(personagemTexto) ? "" : personagemTexto;
		const dubladores = [];
		for (const trecho of m[3].split(/\s*\/\s*/)) {
			const notas = [...trecho.matchAll(/\(([^)]*)\)/g)].map((x) => lerNotaDublanet(x[1]));
			const nome = trecho.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
			if (!nome || semValor(nome) || /^\?+$/.test(nome) || naoEhNomeDePessoa(nome)) continue;
			const temporadas = [...new Set(notas.flatMap((n) => n.temporadas || []))];
			const observacao = notas.map((n) => n.observacao).filter(Boolean).join("; ") || null;
			dubladores.push({
				nome,
				estudio: null,
				temporadas: (temporadas.length ? temporadas : temporadasDaSecao).sort((a, b) => a - b),
				observacao
			});
		}
		if (!original || !dubladores.length) continue;
		const chave = normalizarNome(original);
		const atual = porAtor.get(chave) || {
			personagem,
			original,
			dubladores: []
		};
		for (const d of dubladores) {
			const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(d.nome));
			if (!existente) {
				atual.dubladores.push(d);
				continue;
			}
			existente.temporadas = [.../* @__PURE__ */ new Set([...existente.temporadas, ...d.temporadas])].sort((a, b) => a - b);
			if (d.observacao && !(existente.observacao || "").includes(d.observacao)) existente.observacao = [existente.observacao, d.observacao].filter(Boolean).join("; ");
		}
		porAtor.set(chave, atual);
	}
	if (!porAtor.size) return null;
	const estudios = ficha.estudio ? separarNomes(ficha.estudio).filter((e) => !naoEhEstudio(e)) : [];
	if (estudios.length === 1) for (const ator of porAtor.values()) for (const d of ator.dubladores) d.estudio = estudios[0];
	return {
		estudios,
		linhas: [...porAtor.values()],
		adicionais,
		ficha
	};
}
// src/services/dublagemWiki/infobox.js
function lerInfoboxObra(texto) {
	const wiki = String(texto || "");
	return {
		tituloOriginal: limparMarcacao(campoInfobox(wiki, "t[íi]tulo_original")).split("\n")[0].trim() || null,
		ano: (limparMarcacao(campoInfobox(wiki, "ano")).match(/\b(18|19|20)\d{2}\b/) || [])[0] || null
	};
}
function camposDoInfobox(wiki) {
	const inicio = wiki.search(/\{\{\s*Infobox/i);
	if (inicio < 0) return [];
	let nivel = 0;
	let fim = wiki.length;
	for (let i = inicio; i < wiki.length - 1; i++) if (wiki[i] === "{" && wiki[i + 1] === "{") {
		nivel++;
		i++;
	} else if (wiki[i] === "}" && wiki[i + 1] === "}") {
		nivel--;
		i++;
		if (nivel === 0) {
			fim = i - 1;
			break;
		}
	}
	const corpo = wiki.slice(inicio + 2, fim);
	const partes = [];
	let atual = "";
	const leitor = leitorDeCampos({ qualquerBarra: true });
	for (let i = 0; i < corpo.length; i++) {
		const r = leitor(corpo, i);
		if (r === "par") {
			atual += corpo.slice(i, i + 2);
			i++;
			continue;
		}
		if (r === "campo") {
			partes.push(atual);
			atual = "";
			continue;
		}
		atual += corpo[i];
	}
	partes.push(atual);
	return partes.slice(1).map((p) => {
		const igual = p.indexOf("=");
		if (igual < 0) return null;
		return {
			chave: p.slice(0, igual).trim(),
			valor: p.slice(igual + 1).trim()
		};
	}).filter(Boolean);
}
function lerFichaDublagem(texto) {
	const wiki = String(texto || "");
	const sem = (t) => semAcentoMinusculo(t).replace(/[_\s]+/g, " ").trim();
	const versoes = /* @__PURE__ */ new Map();
	let midia = null;
	let gravacao = "";
	for (const { chave, valor } of camposDoInfobox(wiki)) {
		const c = sem(chave);
		const v = limparMarcacao(String(valor).replace(/<(br|hr)\s*\/?>/gi, " / ")).replace(/\s*\n\s*/g, " / ").replace(/(\s*\/\s*)+/g, " / ").replace(/^\s*\/\s*|\s*\/\s*$/g, "").replace(/[[\]]/g, "").trim();
		if (!v || semValor(v)) continue;
		if (/^data de gravacao/.test(c)) {
			gravacao = valor;
			continue;
		}
		if (/^(midia|exibicao)/.test(c)) {
			const n = Number((c.match(/(\d+)\s*$/) || [])[1] || 0);
			if (n) versoes.set(n, {
				numero: n,
				...versoes.get(n),
				midia: versoes.get(n)?.midia || v
			});
			else midia = midia || v;
			continue;
		}
		let campo = null;
		if (/^estudio de dublagem/.test(c)) campo = "estudio";
		else if (/^(direcao|diretor) de dublagem/.test(c)) campo = "direcao";
		else if (/^(traducao|tradutor)/.test(c)) campo = "traducao";
		if (!campo) continue;
		const numero = Number((c.match(/(\d+)\s*$/) || [])[1] || 1);
		const versao = versoes.get(numero) || { numero };
		versao[campo] = versao[campo] || v;
		versoes.set(numero, versao);
	}
	if (gravacao) for (const trecho of gravacao.split(/<br\s*\/?>|\n/i)) {
		const ano = (trecho.match(/\b(19|20)\d{2}\b/) || [])[0];
		const nome = normalizarNome(limparMarcacao((trecho.match(/\(([^)]+)\)/) || [])[1] || ""));
		if (!ano) continue;
		const alvo = [...versoes.values()].find((x) => nome && normalizarNome(x.estudio) === nome) || (versoes.size === 1 ? [...versoes.values()][0] : null);
		if (alvo && !alvo.ano) alvo.ano = ano;
	}
	dividirEstudiosSemNumero(versoes);
	return { versoes: [...versoes.values()].filter((x) => x.estudio || x.direcao || x.traducao).sort((a, b) => a.numero - b.numero).map((x) => ({
		...x,
		midia: x.midia || midia || void 0
	})) };
}
var TRECHO_DE_VERSAO = /vers[aã]o|cenas|redublag|dublagem|cinema|\btv\b|vhs|dvd|blu|streaming|netflix|disney|globo|sbt|record|band|\b(19|20)\d{2}\b/i;
function dividirEstudiosSemNumero(versoes) {
	const unica = versoes.size === 1 ? versoes.get(1) : null;
	if (!unica?.estudio || !unica.estudio.includes(" / ")) return;
	const estudios = [];
	for (const parte of unica.estudio.split(" / ").map((p) => p.trim()).filter(Boolean)) {
		const soNota = parte.match(/^\((.*)\)$/);
		if (soNota) {
			if (estudios.length) estudios[estudios.length - 1].notas.push(soNota[1]);
			continue;
		}
		const notas = [...parte.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
		estudios.push({
			nome: parte.replace(/\s*\([^)]*\)\s*/g, " ").trim(),
			notas
		});
	}
	const validos = estudios.filter((e) => e.nome && !naoEhEstudio(e.nome));
	if (validos.length < 2 || validos.length !== estudios.length) return;
	const notas = validos.flatMap((e) => e.notas);
	if (notas.some((n) => /temporad|epis[oó]d/i.test(n)) || !notas.some((n) => TRECHO_DE_VERSAO.test(n))) return;
	versoes.clear();
	validos.forEach((e, i) => {
		const base = i === 0 ? {
			direcao: unica.direcao,
			traducao: unica.traducao
		} : {};
		versoes.set(i + 1, {
			numero: i + 1,
			...base,
			estudio: e.nome,
			midia: e.notas.join(" / ") || unica.midia
		});
	});
}
var ORDINAIS = {
	primeira: 1,
	segunda: 2,
	terceira: 3,
	quarta: 4,
	quinta: 5,
	sexta: 6,
	setima: 7,
	oitava: 8,
	nona: 9,
	decima: 10
};
function lerTemporadas(texto, totalTemporadas = 0) {
	let valor = semAcentoMinusculo(limparMarcacao(texto || "")).replace(/[–—]/g, "-").replace(/[ªº°]/g, "");
	for (const [palavra, n] of Object.entries(ORDINAIS)) valor = valor.replace(new RegExp(palavra, "g"), String(n));
	valor = valor.replace(/temporadas?|temp\.?/g, "");
	const numeros = /* @__PURE__ */ new Set();
	for (const parte of valor.split(/,| e |;|\//)) {
		const m = parte.match(/(\d+)\s*(-)?\s*(\d+)?/);
		if (!m) continue;
		const inicio = Number(m[1]);
		let fim = inicio;
		if (m[2]) fim = m[3] ? Number(m[3]) : Math.max(inicio, totalTemporadas || inicio);
		if (inicio < 1 || fim > 200 || fim < inicio) continue;
		for (let n = inicio; n <= fim; n++) numeros.add(n);
	}
	return [...numeros].sort((a, b) => a - b);
}
function estudiosDoInfobox(wiki, totalTemporadas) {
	const lista = [];
	const re = /\|\s*est[úu]dios?_de_dublagem(?:_\d+)?\s*=([^\n]*)/gi;
	let m;
	while (m = re.exec(wiki)) {
		const bruto = cortarProximoCampo(m[1]);
		re.lastIndex = m.index + m[0].length - m[1].length + bruto.length;
		const temporadas = /temporad/i.test(bruto) ? lerTemporadas((bruto.match(/\(([^)]*)\)/) || [])[1], totalTemporadas) : [];
		const semApelido = bruto.replace(/<small>[\s\S]*?<\/small>/gi, "").replace(/\[\[([^\]|]+)\|[^\]]*\]\]/g, "[[$1]]");
		for (const bruto2 of separarNomes(semApelido)) {
			const nome = bruto2.replace(/\|.*$/, "").replace(/[[\]{}]/g, "").replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/, "").replace(/\s+/g, " ").trim();
			if (!naoEhEstudio(nome) && !nome.startsWith("?")) lista.push({
				nome,
				temporadas
			});
		}
	}
	return lista;
}
function contextoDoTitulo(titulo, totalTemporadas) {
	if (!/temporad/i.test(titulo || "")) return {
		temporadas: [],
		estudio: null
	};
	const estudio = (titulo.match(/\(([^)]+)\)/) || [])[1]?.trim() || null;
	return {
		temporadas: lerTemporadas(titulo.replace(/\([^)]*\)/g, ""), totalTemporadas),
		estudio: estudio && !naoEhEstudio(estudio) ? estudio : null
	};
}
// src/services/dublagemWiki/interpretar.js
var arquivoDaImagem = (celula) => (String(celula || "").match(/\[\[\s*(?:Arquivo|File|Imagem|Image)\s*:\s*([^|\]]+)/i)?.[1] || "").trim() || null;
var CELULA_POR_IDENTIFICAR = /identific|confirmar|desconhecid|definir|encontrad|^\?+$/i;
var A_CONFIRMAR = /^(?:por|a)\s+confirmar$|^desconhecid[oa]s?$|^n[aã]o\s+identificad/i;
function interpretarWikitexto(texto, { totalTemporadas = 0 } = {}) {
	const wiki = String(texto || "");
	const estudiosInfobox = estudiosDoInfobox(wiki, totalTemporadas);
	const versoesFicha = comIds(lerFichaDublagem(wiki).versoes);
	const estudioPorTemporadas = (temporadas) => {
		if (estudiosInfobox.length === 1) return estudiosInfobox[0].nome;
		if (!temporadas.length) return null;
		const nomes = new Set(temporadas.map((t) => estudiosInfobox.find((e) => e.temporadas.includes(t))?.nome || null));
		return nomes.size === 1 ? [...nomes][0] : null;
	};
	const apelidos = /* @__PURE__ */ new Map();
	for (const [, pagina, texto] of wiki.matchAll(/\[\[([^\]|]+)\|([^\]]+)\]\]/g)) {
		const doInfobox = estudiosInfobox.find((e) => normalizarNome(e.nome) === normalizarNome(pagina));
		if (doInfobox) apelidos.set(normalizarNome(texto), doInfobox.nome);
	}
	const canonico = (nome) => {
		if (!nome) return nome;
		const n = normalizarNome(nome);
		if (apelidos.has(n)) return apelidos.get(n);
		return estudiosInfobox.find((e) => {
			const m = normalizarNome(e.nome);
			return m === n || m.includes(n) || n.includes(m);
		})?.nome || nome;
	};
	const estudioDaVersao = (id) => {
		const nome = estudioUnicoDaVersao(versoesFicha.find((v) => v.id === id)?.estudio);
		return nome && !naoEhEstudio(nome) ? canonico(nome) : null;
	};
	const anotarVersao = (d) => {
		if (versoesFicha.length < 2 || !d.observacao) return false;
		const notas = d.observacao.split("; ");
		for (const nota of notas) {
			const achada = versaoDaAnotacao(nota, versoesFicha);
			if (!achada) continue;
			d.versoes = [achada.id];
			d.estudio ||= estudioDaVersao(achada.id);
			if (achada.so) d.observacao = notas.filter((n) => n !== nota).join("; ") || null;
			return true;
		}
		return false;
	};
	const trechoElenco = semSecao(secoesQueComecam(wiki, ["Elenco", "Dublagem"]), ["Vozes Adicionais"]);
	const estudioDoTitulo = (titulo) => {
		const dentro = (String(titulo || "").match(/\(([^)]+)\)/) || [])[1];
		if (!dentro) return null;
		for (const parte of [dentro, ...dentro.split(/\s+[-–—]\s+|,\s*/)]) {
			const n = normalizarNome(parte);
			if (apelidos.has(n)) return apelidos.get(n);
			const achado = estudiosInfobox.find((e) => normalizarNome(e.nome) === n);
			if (achado) return achado.nome;
		}
		return null;
	};
	const porAtor = /* @__PURE__ */ new Map();
	const semIdentificar = [];
	for (const tabela of lerTabelas(trechoElenco)) {
		const { colunas, linhas } = tabela;
		const contexto = contextoDoTitulo(tabela.titulo, totalTemporadas);
		if (!contexto.estudio) contexto.estudio = estudioDoTitulo(tabela.titulo);
		const temCabecalho = colunas.some((r) => r.length);
		const norm = colunas.map((r) => normalizarNome(r.join(" ")));
		const base = norm.length && norm[0].startsWith("imag") ? 1 : 0;
		let iPersonagem = norm.findIndex((c) => c.includes("personage"));
		let iOriginal = norm.findIndex((c) => [
			"original",
			"interprete",
			"ator",
			"seiyu",
			"atriz"
		].some((p) => c.includes(p)));
		const iTemporadas = norm.findIndex((c) => c.includes("temporad"));
		if (iPersonagem < 0) iPersonagem = base;
		if (iOriginal < 0) iOriginal = base + 1;
		let colunasDublador = norm.map((c, i) => i !== iPersonagem && i !== iOriginal && /dublad|dublag|\bvoz|vozes/.test(c) ? i : -1).filter((i) => i >= 0);
		if (!colunasDublador.length) colunasDublador = [base + 2];
		let temporadasDoBloco = contexto.temporadas;
		const registros = [];
		let versaoPorAnotacao = false;
		for (const linha of linhas) {
			if (linha.separador !== void 0) {
				if (/temporad/i.test(linha.separador)) temporadasDoBloco = lerTemporadas(linha.separador, totalTemporadas);
				continue;
			}
			const celulas = temCabecalho ? linha : linha.filter((c) => !ehImagem(c || ""));
			const imagemArquivo = arquivoDaImagem(linha.find((c) => ehImagem(c || "")) || "");
			const personagemCelula = limparMarcacao(celulas[iPersonagem] || "").replace(/\s*\n\s*/g, " ");
			if (ehCreditoTecnico(personagemCelula)) continue;
			const personagem = ehNaoCreditado(personagemCelula) ? "" : personagemCelula;
			const originais = separarNomes(celulas[iOriginal] || "");
			const original = originais[0] || "";
			const temporadasLinha = iTemporadas >= 0 ? lerTemporadas(celulas[iTemporadas] || "", totalTemporadas) : [];
			const temporadas = temporadasLinha.length ? temporadasLinha : temporadasDoBloco;
			const dubladores = colunasDublador.flatMap((i, k) => {
				const cabecalho = (colunas[i] || []).join(" ");
				let estudio = canonico(estudioDaColuna(colunas[i] || []) || contexto.estudio) || estudioPorTemporadas(temporadas);
				const versao = versaoDaColuna({
					indice: k,
					total: colunasDublador.length,
					estudio,
					cabecalho
				}, versoesFicha);
				if (!estudio && versao) estudio = estudioDaVersao(versao);
				return separarNomesComNota(celulas[i] || "").filter(({ nome }) => !A_CONFIRMAR.test(nome)).map(({ nome, observacao }) => {
					const d = {
						nome,
						estudio,
						temporadas: [...temporadas],
						observacao,
						versoes: versao ? [versao] : [],
						...imagemArquivo ? { imagemArquivo } : {}
					};
					if (!versao && anotarVersao(d)) versaoPorAnotacao = true;
					return d;
				});
			});
			if (original && dubladores.length) registros.push({
				personagem,
				original,
				originais,
				dubladores
			});
			else if (original && colunasDublador.some((i) => CELULA_POR_IDENTIFICAR.test(limparMarcacao(celulas[i] || "").trim()))) semIdentificar.push({
				personagem,
				original,
				originais
			});
		}
		if (versaoPorAnotacao && versoesFicha.length > 1 && colunasDublador.length === 1) for (const d of registros.flatMap((r) => r.dubladores)) {
			if (d.versoes.length) continue;
			d.versoes = [versoesFicha[0].id];
			d.estudio ||= versoesFicha[0].estudio ? canonico(versoesFicha[0].estudio) : null;
		}
		for (const { personagem, original, originais, dubladores } of registros) {
			const chave = normalizarNome(original);
			const atual = porAtor.get(chave) || {
				personagem,
				original,
				originais,
				dubladores: []
			};
			const outroPersonagem = personagem && atual.personagem && !normalizarNome(atual.personagem).includes(normalizarNome(personagem)) && !normalizarNome(personagem).includes(normalizarNome(atual.personagem));
			for (const d of dubladores) {
				const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(d.nome));
				if (!existente) {
					if (outroPersonagem) d.papel = personagem;
					atual.dubladores.push(d);
					continue;
				}
				existente.temporadas = [.../* @__PURE__ */ new Set([...existente.temporadas, ...d.temporadas])].sort((a, b) => a - b);
				existente.versoes = [.../* @__PURE__ */ new Set([...existente.versoes, ...d.versoes])].sort();
				if (!existente.estudio) existente.estudio = d.estudio;
				if (!existente.imagemArquivo && d.imagemArquivo) existente.imagemArquivo = d.imagemArquivo;
				if (d.observacao && !(existente.observacao || "").includes(d.observacao)) existente.observacao = [existente.observacao, d.observacao].filter(Boolean).join("; ");
			}
			porAtor.set(chave, atual);
		}
	}
	for (const ator of porAtor.values()) for (const d of ator.dubladores) if (!d.estudio) d.estudio = estudioPorTemporadas(d.temporadas);
	const vozesAdicionais = ([
		3,
		4,
		2
	].map((n) => secao(wiki, ["Vozes Adicionais"], n)).find(Boolean) || "").split("\n").filter((l) => /^\s*\*/.test(l)).map((l) => lerVozAdicional(limparMarcacao(l.replace(/^\s*\*+/, "")))).filter((v) => v.nome && !semValor(v.nome));
	const adicionais = vozesAdicionais.map((v) => v.nome);
	const notasAdicionais = notasDasVozes(vozesAdicionais);
	const estudios = [...new Set(estudiosInfobox.map((e) => e.nome))];
	if (!porAtor.size) {
		const dublanet = interpretarFormatoDublanet(wiki);
		if (dublanet) return dublanet;
	}
	const porIdentificar = semIdentificar.filter((l, i, todos) => !porAtor.has(normalizarNome(l.original)) && todos.findIndex((x) => normalizarNome(x.original) === normalizarNome(l.original)) === i);
	return {
		estudios,
		linhas: [...porAtor.values()],
		adicionais,
		notasAdicionais,
		porIdentificar
	};
}
// src/utils/pessoasDaBusca.js
var idTmdb = (v) => Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
function pessoaDaBusca(p = {}) {
	const local = typeof p.local === "string" && p.local ? p.local : String(p.id || "").startsWith("mw-") ? String(p.id) : null;
	return {
		id: local ? null : idTmdb(p.id),
		local,
		nome: String(p.nome || "").trim(),
		foto: p.foto || null,
		obras: Number(p.obras) || 0
	};
}
// src/services/dublagemWiki/textoSimples.js
var CAMPOS_FICHA = /^(est[uú]dios?|m[ií]dias?|dire[cç][aã]o|diretora?|tradu[cç][aã]o|tradutora?|adapta[cç][aã]o|produ[cç][aã]o|t[eé]cnico|mixagem|cliente|distribui[cç][aã]o|ano|vers[aã]o|loca?u[cç][aã]o|locutor|letreiros.*|t[ií]tulos? dados?.*|outras vozes|vozes adicionais|fontes?|cr[eé]ditos?|refer[eê]ncias?|agradecimentos?|colabora[cç][aã]o|colaboradores|pesquisa|revis[aã]o|informa[cç][oõ]es|obs(erva[cç][aã]o|erva[cç][oõ]es|\.)?|notas?)(\s+(de|da|do)\s+dublagem)?$/i;
var pareceWikitexto = (texto) => /\{\{|\{\||^\s*\|-|\[\[/m.test(String(texto || ""));
function separarForaDeParenteses(texto) {
	const partes = [];
	let atual = "";
	let nivel = 0;
	const t = String(texto);
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (c === "(") nivel++;
		if (c === ")") nivel = Math.max(0, nivel - 1);
		const ehE = nivel === 0 && t.slice(i, i + 3) === " e " && i > 0;
		if (nivel === 0 && (c === "/" || c === ";" || c === "," || ehE)) {
			partes.push(atual);
			atual = "";
			if (ehE) i += 2;
			continue;
		}
		atual += c;
	}
	partes.push(atual);
	return partes.map((p) => p.trim()).filter(Boolean);
}
function temporadasDoTexto(texto) {
	const t = String(texto || "");
	const saida = /* @__PURE__ */ new Set();
	if (/temporada/i.test(t)) {
		for (const m of t.matchAll(/(\d{1,2})\s*[ªa]?\s*(?:-|a|até)\s*(\d{1,2})\s*[ªa]/gi)) {
			const [ini, fim] = [Number(m[1]), Number(m[2])];
			if (ini && fim >= ini && fim - ini < 40) for (let n = ini; n <= fim; n++) saida.add(n);
		}
		for (const m of t.matchAll(/(\d{1,2})\s*ª/g)) {
			const depois = t.slice(m.index + m[0].length, m.index + m[0].length + 5);
			if (!/^\s*voz/i.test(depois)) saida.add(Number(m[1]));
		}
	}
	for (const m of t.matchAll(/\b(\d{1,2})\.\d{2}\s*(?:-|a|até)\s*(\d{1,2})\s*ª/gi)) {
		const [ini, fim] = [Number(m[1]), Number(m[2])];
		if (ini && fim >= ini && fim - ini < 40) for (let n = ini; n <= fim; n++) saida.add(n);
	}
	for (const m of t.matchAll(/\b(\d{1,2})\.\d{2}\b/g)) saida.add(Number(m[1]));
	return [...saida].filter((n) => n > 0).sort((a, b) => a - b);
}
function dividirLinha(linha) {
	const pontos = [];
	let nivel = 0;
	for (let i = 0; i < linha.length; i++) if (linha[i] === "(") nivel++;
	else if (linha[i] === ")") nivel = Math.max(0, nivel - 1);
	else if (linha[i] === ":" && nivel === 0) pontos.push(i);
	if (!pontos.length) return null;
	const ultimo = pontos[pontos.length - 1];
	const inicio = pontos.length > 1 ? pontos[pontos.length - 2] + 1 : 0;
	return [
		linha.slice(inicio, ultimo).trim(),
		linha.slice(ultimo + 1).trim(),
		pontos.length > 1 ? linha.slice(0, pontos[0]).trim() : null
	];
}
var semNome = (nome) => !nome || /^\?+$/.test(nome) || /^n[aã]o credit/i.test(nome) || naoEhNomeDePessoa(nome);
function interpretarTextoSimples(texto) {
	const estudios = [];
	const ficha = {
		direcao: null,
		traducao: null,
		midia: null
	};
	const porAtor = /* @__PURE__ */ new Map();
	let campoAberto = null;
	let temporadaSecao = null;
	const adicionais = [];
	const guardarFicha = (campo, valor) => {
		if (/^(outras vozes|vozes adicionais)/i.test(campo)) {
			adicionais.push(valor);
			return;
		}
		const v = String(valor || "").replace(/\*+/g, "").trim().slice(0, 300);
		if (!v) return;
		if (/^(dire[cç][aã]o|diretora?)\b/i.test(campo)) ficha.direcao = ficha.direcao || v;
		else if (/^(tradu[cç][aã]o|tradutora?|adapta[cç][aã]o)\b/i.test(campo)) ficha.traducao = ficha.traducao || v;
		else if (/^m[ií]dia/i.test(campo)) ficha.midia = ficha.midia || v;
	};
	const lerEstudios = (valor) => {
		for (const parte of separarForaDeParenteses(valor)) {
			const limpo = parte.replace(/\s*\(.*?\)\s*/g, " ").replace(/\*+/g, "").trim().replace(/\s*\?+$/, "").trim();
			if (limpo) estudios.push({
				nome: limpo,
				temporadas: temporadasDoTexto(parte)
			});
		}
	};
	for (const bruta of String(texto || "").split(/\r?\n/)) {
		const linha = semMarcacaoDeForum(bruta).replace(/\s+/g, " ").trim().replace(/^(?:[•·▪◦*#]+\s*|[-–—]\s+)/, "");
		if (!linha || /^[.\-–—*]+$/.test(linha)) continue;
		const secao = linha.match(/^(\d{1,2})\s*ª\s*temporada$/i);
		if (secao) {
			temporadaSecao = Number(secao[1]);
			campoAberto = null;
			continue;
		}
		if (!linha.includes(":") && CAMPOS_FICHA.test(linha)) {
			campoAberto = linha;
			continue;
		}
		const semDoisPontos = !linha.includes(":") && !campoAberto && linha.match(/^([^()]+\([^()]+\))\s+(\p{Lu}[^()]{2,})$/u);
		const m = dividirLinha(semDoisPontos ? `${semDoisPontos[1]}: ${semDoisPontos[2]}` : linha);
		if (!m) {
			if (campoAberto && /^est[uú]dio/i.test(campoAberto)) lerEstudios(linha);
			else if (campoAberto) guardarFicha(campoAberto, linha);
			campoAberto = null;
			continue;
		}
		const [esquerda, direita, prefixo] = m;
		if (CAMPOS_FICHA.test((prefixo || esquerda).trim())) {
			if (direita) {
				if (/^est[uú]dio/i.test(esquerda)) lerEstudios(direita);
				else guardarFicha(esquerda, direita);
				campoAberto = null;
			} else campoAberto = esquerda;
			continue;
		}
		campoAberto = null;
		if (!direita) continue;
		const ap = esquerda.match(/^(.+?)\s*\((.+)\)\s*$/) || esquerda.match(/^([^()]+?)\s+[-–—]\s+([^()]+)$/);
		const original = (ap ? ap[1] : esquerda).trim();
		const personagemTexto = ap ? ap[2].trim() : null;
		if (semNome(original) || ehCreditoTecnico(original) || personagemTexto && ehCreditoTecnico(personagemTexto)) continue;
		const personagem = personagemTexto && !ehNaoCreditado(personagemTexto) ? personagemTexto : null;
		const originais = separarForaDeParenteses(original);
		const chave = normalizarNome(original);
		const atual = porAtor.get(chave) || {
			personagem,
			original: originais[0] || original,
			originais,
			dubladores: []
		};
		const outroPersonagem = personagem && atual.personagem && !normalizarNome(atual.personagem).includes(normalizarNome(personagem)) && !normalizarNome(personagem).includes(normalizarNome(atual.personagem));
		if (personagem && !atual.personagem) atual.personagem = personagem;
		for (const parte of separarForaDeParenteses(direita)) {
			const obs = (parte.match(/\((.*)\)/) || [])[1]?.trim() || null;
			const nome = parte.replace(/\s*\(.*$/, "").replace(/\?+$/, "").trim().replace(/(\p{Ll}{3,})\.$/u, "$1");
			if (semNome(nome) || nome.length < 2) continue;
			let temporadas = temporadasDoTexto(obs);
			if (!temporadas.length && temporadaSecao) temporadas = [temporadaSecao];
			const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(nome));
			if (existente) {
				existente.temporadas = [.../* @__PURE__ */ new Set([...existente.temporadas, ...temporadas])].sort((a, b) => a - b);
				if (obs) existente.observacao = [existente.observacao, obs].filter(Boolean).join(" / ").slice(0, 300);
			} else atual.dubladores.push({
				nome,
				estudio: null,
				temporadas,
				observacao: obs,
				...outroPersonagem ? { papel: personagem } : {}
			});
		}
		if (atual.dubladores.length) porAtor.set(chave, atual);
	}
	if (estudios.length > 1) for (const linha of porAtor.values()) for (const d of linha.dubladores) {
		if (!d.temporadas.length) continue;
		const porEstudio = /* @__PURE__ */ new Map();
		for (const t of d.temporadas) {
			const nome = estudios.find((e) => e.temporadas.includes(t))?.nome;
			if (!nome) continue;
			if (!porEstudio.has(nome)) porEstudio.set(nome, []);
			porEstudio.get(nome).push(t);
		}
		if (!porEstudio.size) continue;
		d.estudio = [...porEstudio.keys()][0];
		if (porEstudio.size > 1) d.estudios = [...porEstudio].map(([nome, temporadas]) => ({
			nome,
			temporadas
		}));
	}
	const vozes = vozesDasOutrasVozes(adicionais.join(", "));
	return {
		estudios: [...new Set(estudios.map((e) => e.nome))],
		linhas: [...porAtor.values()],
		adicionais: vozes.map((v) => v.nome),
		notasAdicionais: notasDasVozes(vozes),
		ficha
	};
}
// src/utils/lerECasar.js
var elencoDe = (midia) => [...midia?.elenco || [], ...midia?.elencoSecundario || []];
var numerosTemporadas = (midia) => (midia?.temporadasDetalhes || []).map((t) => t.numero);
var totalDeTemporadas = (midia) => Math.max(0, ...midia?.tipo === "serie" ? numerosTemporadas(midia) : []);
function lerTextoDaFonte(texto, midia) {
	return pareceWikitexto(texto) ? interpretarWikitexto(texto, { totalTemporadas: totalDeTemporadas(midia) }) : interpretarTextoSimples(texto);
}
var completaNomes = (ehWiki, origem) => ehWiki || origem === "anilist";
async function lerECasar(texto, midia, { origem = "ficha", buscarOutrosNomes = null, completarNomes = null } = {}) {
	const ehWiki = pareceWikitexto(texto);
	const lido = lerTextoDaFonte(texto, midia);
	const elenco = elencoDe(midia);
	if (completaNomes(ehWiki, origem)) {
		const linhas = [...lido.linhas, ...lido.porIdentificar || []];
		if (completarNomes) await completarNomes(linhas, elenco);
		else if (buscarOutrosNomes) await completarNomesDoElenco(linhas, elenco, buscarOutrosNomes);
	}
	const casamentos = lido.linhas.map((linha) => casarLinha(linha, elenco, { ficha: !ehWiki }));
	return {
		ehWiki,
		origem: ehWiki ? "wiki" : origem,
		lido,
		elenco,
		casamentos
	};
}
// src/utils/motorDeImportacao.js
function criarMotorDeImportacao(io) {
	let estudiosConhecidos = null;
	async function nomeAtualDoEstudio(nome) {
		if (!semLixoDeModelo(nome)) return null;
		estudiosConhecidos ||= Promise.resolve(io.indiceEstudios?.()).then((doc) => ({
			apelidos: lerApelidosEstudios(doc),
			nomes: new Map((Array.isArray(doc?.estudios) ? doc.estudios : lerIndiceEstudios(doc)).map((e) => [e.id, e.nome]))
		})).catch(() => ({
			apelidos: {},
			nomes: /* @__PURE__ */ new Map()
		}));
		const { apelidos, nomes } = await estudiosConhecidos;
		return estudioCanonico(nome, apelidos, nomes);
	}
	const nomesAtuais = async (lista) => lista?.length ? (await Promise.all(lista.map(nomeAtualDoEstudio))).filter(Boolean) : null;
	const BRASIL = /bra[sz]il|rio de janeiro|s[aã]o paulo|minas gerais|bahia|paran[aá]|pernambuco|cear[aá]|rio grande do sul|santa catarina|goi[aá]s|esp[ií]rito santo|bras[ií]lia|\b(rj|sp|mg|ba|pr|pe|ce|rs|sc|go|es|df)\b/i;
	async function confirmarDublador(pessoaId) {
		const origem = await io.origemDaPessoa(pessoaId);
		if (!origem?.localNascimento) return true;
		return BRASIL.test(origem.localNascimento);
	}
	async function dubladoresDoApp() {
		try {
			return await io.dubladoresDoApp() || [];
		} catch {
			return [];
		}
	}
	async function dubladorNoTmdb({ nome: nomeLido, estudio, estudios, temporadas, observacao, papel, imagem, versoes, divididoDe = null }, validas, { personagens = null, forcar = false } = {}) {
		const nome = corrigirNome(limparNomeDePessoa(nomeLido));
		if (naoEhNomeDePessoa(nome)) return {
			id: null,
			local: null,
			nome: nome || String(nomeLido || ""),
			foto: null,
			desativado: true,
			motivoFora: classeDoNome(nome || String(nomeLido || "")).motivo || "não é nome de pessoa"
		};
		const alvo = normalizarNome(nome);
		const [desativadas, aprendidos, doApp] = await Promise.all([
			Promise.resolve(io.desativadas()).catch(() => ({})),
			Promise.resolve(io.apelidos()).catch(() => ({})),
			dubladoresDoApp()
		]);
		let base = null;
		let conhecida = false;
		const apelido = aprendidos[alvo];
		const separado = apelido?.separado === true;
		if (apelido?.nome && !separado) {
			base = {
				id: apelido.id || null,
				local: apelido.local || null,
				nome: apelido.nome,
				foto: null
			};
			conhecida = true;
		}
		if (!base && !separado) {
			const doAppAchado = dubladorDoApp(nome, doApp, (id) => Boolean(desativadas[String(id)]));
			if (doAppAchado) {
				const p = pessoaDaBusca(doAppAchado);
				base = {
					id: p.id,
					local: p.local,
					nome: p.nome,
					foto: p.foto
				};
				conhecida = Boolean(p.id) || Number(doAppAchado.obras) >= 2;
			}
		}
		const achados = base ? [] : await io.buscarAtores(nome);
		if (!base) {
			for (const p of achados.filter((x) => normalizarNome(x.nome) === alvo && !desativadas[String(x.id)])) if (await confirmarDublador(p.id)) {
				base = {
					id: p.id,
					nome: p.nome,
					foto: p.foto
				};
				conhecida = true;
				break;
			}
		}
		let sugestao = null;
		if (!base && !separado) {
			const provavel = sugestaoDeMesmaPessoa(nome, doApp, (id) => Boolean(desativadas[String(id)]));
			if (provavel) {
				const p = pessoaDaBusca(provavel);
				sugestao = {
					id: p.id,
					local: p.local,
					nome: p.nome,
					foto: p.foto,
					obras: Number(provavel.obras) || 0
				};
			}
		}
		const destino = base ? null : destinoDeNomeDesativado(nome, desativadas, sugestao);
		if (destino?.fora) return {
			id: null,
			local: null,
			nome,
			foto: null,
			desativado: true
		};
		if (destino?.usar) {
			base = {
				id: sugestao.id,
				local: sugestao.local,
				nome: sugestao.nome,
				foto: sugestao.foto
			};
			sugestao = null;
		}
		const classe = classeDoNome(base?.nome || nome, {
			conhecida: conhecida || Boolean(base?.id),
			personagens
		});
		if (!forcar && (classe.classe === "papel" || classe.classe === "lixo")) return {
			id: null,
			local: null,
			nome,
			foto: null,
			desativado: true,
			motivoFora: classe.motivo
		};
		const confira = !forcar && classe.classe === "duvida";
		base ||= {
			id: null,
			nome,
			foto: null
		};
		const corrigidoDe = divididoDe || (normalizarNome(base.nome) !== normalizarNome(nomeLido) ? nomeLido : null);
		return {
			...base,
			corrigidoDe,
			sugestao,
			confira,
			estudio: await nomeAtualDoEstudio(estudio),
			estudios: await nomesAtuais(estudios),
			temporadas: (temporadas || []).filter((t) => validas.includes(t)),
			observacao: observacao || null,
			papel: papel || null,
			imagem: imagem || null,
			versoes: versoes || []
		};
	}
	const completarNomesDoElenco$1 = (linhas, elenco) => completarNomesDoElenco(linhas, elenco, async (id) => (await io.origemDaPessoa(id))?.outrosNomes).finally(() => io.aoAcharNomesLatinos?.(elenco));
	async function casadosNaPagina(wikitexto, midia) {
		const lido = interpretarWikitexto(wikitexto, { totalTemporadas: totalDeTemporadas(midia) });
		const elenco = elencoDe(midia);
		await completarNomesDoElenco$1(lido.linhas, elenco);
		const casamentos = lido.linhas.map((l) => comoCasou(l, elenco).como).filter(Boolean);
		return {
			casados: casamentos.length,
			porNome: casamentos.filter((c) => c === "nome").length,
			linhas: lido.linhas.length
		};
	}
	async function atorForaDoElenco(linha) {
		const nome = String(linha?.original || "").trim();
		if (nome.split(/\s+/).length < 2) return {};
		const alvo = normalizarNome(nome);
		const iguais = (await io.buscarAtores(nome)).filter((p) => normalizarNome(p.nome) === alvo);
		if (!iguais.length) return {};
		const p = iguais[0];
		return {
			ator: {
				id: p.id,
				nome: p.nome,
				foto: p.foto,
				personagem: linha.personagem || "",
				foraDoElenco: true
			},
			como: "nome",
			jeito: iguais.length > 1 ? "homonimo" : "fora-do-elenco",
			noTmdb: null
		};
	}
	async function atorConhecido(linha, atoresConhecidos) {
		const id = Number(atoresConhecidos[normalizarNome(String(linha?.original || ""))]);
		if (!id) return {};
		const p = await io.origemDaPessoa(id);
		return {
			ator: {
				id,
				nome: p?.nome || String(linha.original).trim(),
				foto: p?.foto || null,
				personagem: linha.personagem || "",
				foraDoElenco: true
			},
			como: "nome",
			jeito: "fora-do-elenco",
			noTmdb: null
		};
	}
	async function montarLinhas(wikitexto, midia, existentesDe, { escolhas = {}, origem: origemDaFicha = "ficha", personagemDe = () => null, foraDoElenco = false, soPersonagem = true, atoresConhecidos = null } = {}) {
		const validas = midia?.tipo === "serie" ? numerosTemporadas(midia) : [];
		const { ehWiki, origem, lido, elenco, casamentos } = await lerECasar(wikitexto, midia, {
			origem: origemDaFicha,
			completarNomes: completarNomesDoElenco$1
		});
		if (ehWiki && io.resolverImagens) await io.resolverImagens(lido.linhas);
		const personagens = personagensDaObra$1(elenco, lido.linhas);
		const linhas = await Promise.all(lido.linhas.map(async (linha, i) => {
			let casou = casamentos[i];
			if (!casou.ator) {
				const lembrada = String(escolhas[idDaPendencia(linha)] ?? "");
				const escolhido = ehIdDePersonagem(lembrada) || ehIdLocal(lembrada) && ehLinhaSoDePersonagem(linha) ? personagemDaLinha(linha) : ehIdLocal(lembrada) ? atorLocalDaLinha(linha) : elenco.find((p) => String(p.id) === lembrada);
				if (escolhido) casou = {
					ator: escolhido,
					como: "escolha",
					jeito: escolhido.soPersonagem ? "personagem" : "lembrada",
					noTmdb: null
				};
			}
			if (!casou.ator && atoresConhecidos && !ehLinhaSoDePersonagem(linha)) casou = await atorConhecido(linha, atoresConhecidos);
			if (!casou.ator && foraDoElenco && !ehLinhaSoDePersonagem(linha)) casou = await atorForaDoElenco(linha);
			const automatico = soPersonagem && !casou.ator && ehLinhaSoDePersonagem(linha);
			if (automatico) casou = {
				ator: personagemDaLinha(linha),
				como: "escolha",
				jeito: "personagem",
				noTmdb: null
			};
			const pronta = await linhaDaPrevia({
				id: i,
				linha,
				origem,
				...casou
			}, {
				validas,
				existentesDe,
				personagemDe,
				personagens
			});
			return automatico ? {
				...pronta,
				personagemAutomatico: true
			} : pronta;
		}));
		const infobox = ehWiki ? lerInfoboxObra(wikitexto) : null;
		const ficha = ehWiki ? normalizarFicha(lerFichaDublagem(wikitexto)) : normalizarFicha({ versoes: [{
			...lido.ficha,
			estudio: lido.estudios.join(" / ")
		}] });
		const comDublador = new Set(linhas.filter((l) => l.ator).map((l) => String(l.ator.id)));
		const porIdentificar = [...new Set((lido.porIdentificar || []).map((l) => casarLinha({
			...l,
			dubladores: []
		}, elenco).ator?.id).filter((id) => id && !comDublador.has(String(id)) && !existentesDe(id)?.length).map(String))];
		for (const v of ficha.versoes) if (v.estudio) v.estudio = await nomeAtualDoEstudio(v.estudio);
		return {
			linhas,
			estudios: lido.estudios,
			adicionais: lido.adicionais,
			notasAdicionais: lido.notasAdicionais || {},
			infobox,
			ficha: ficha.versoes.length ? ficha : null,
			porIdentificar,
			personagens: [...personagens]
		};
	}
	async function linhaDaPrevia({ id, linha, origem, ator = null, como = null, jeito = null, noTmdb = null }, { validas, existentesDe, personagemDe = () => null, personagens = null }) {
		const dubladores = ator ? await dubladoresNoTmdb(linha, validas, { personagens }) : unicos(linha.dubladores.map((d) => ({
			id: null,
			nome: corrigirNome(d.nome),
			foto: null,
			estudio: d.estudio || null,
			estudios: d.estudios || null,
			temporadas: [],
			observacao: d.observacao || null,
			papel: d.papel || null,
			imagem: d.imagem || null,
			versoes: d.versoes || []
		})));
		const doPersonagem = idDePersonagem(linha.personagem || linha.original);
		const candidatos = !ator ? [] : ehIdLocal(ator.id) && !ehIdDePersonagem(ator.id) ? [doPersonagem] : [...[linha.original, ator.nome].filter(Boolean).map(idLocalDe), doPersonagem];
		const substitui = [...new Set(candidatos)].filter((id) => id && String(id) !== String(ator?.id) && existentesDe(id).length);
		const doLocal = substitui.flatMap((id) => existentesDe(id));
		const doAtor = ator ? existentesDe(ator.id) : [];
		const existentes = [...doAtor, ...doLocal.filter((d, i) => !doAtor.some((e) => mesmoDublador(e, d)) && doLocal.findIndex((x) => mesmoDublador(x, d)) === i)];
		const novos = dubladores.filter((d) => !existentes.some((e) => mesmoDublador(e, d)));
		const completa = existentes.some((e) => {
			const d = dubladores.find((x) => mesmoDublador(e, x));
			if (!d) return false;
			return !e.estudio && d.estudio || observacaoJunta(e.observacao, d.observacao) !== (e.observacao || null) || !papelDe(e) && d.papel || !e.imagem && d.imagem || !e.versoes?.length && d.versoes?.length || unirTemporadas(e.temporadas, d.temporadas).length > (e.temporadas || []).length;
		});
		let situacao = "novo";
		if (!ator) situacao = "sem-ator";
		else if (existentes.length && !novos.length && !completa) situacao = "igual";
		else if (existentes.length) situacao = "soma";
		const nomeNovo = ator ? nomeDaFicha(linha, ator) : null;
		if (situacao === "igual" && nomeNovo && nomeNovo !== personagemDe(ator.id)) situacao = "soma";
		if (substitui.length && situacao === "igual") situacao = "soma";
		return {
			id,
			linha,
			ator,
			como,
			jeito,
			noTmdb,
			dubladores,
			desativados: dubladores.desativados || [],
			existentes,
			novos,
			situacao,
			origem,
			substitui,
			marcada: (situacao === "novo" || situacao === "soma") && jeito !== "homonimo"
		};
	}
	function escolherAtor(linhaPrevia, ator, midia, existentesDe, personagemDe) {
		const validas = midia?.tipo === "serie" ? numerosTemporadas(midia) : [];
		const escolhido = ator === "local" ? atorLocalDaLinha(linhaPrevia.linha) : ator === "personagem" ? personagemDaLinha(linhaPrevia.linha) : ator;
		const casou = escolhido ? {
			ator: escolhido,
			como: "escolha",
			jeito: ator === "local" || ator === "personagem" ? ator : "manual",
			noTmdb: null
		} : {};
		return linhaDaPrevia({
			id: linhaPrevia.id,
			linha: linhaPrevia.linha,
			origem: linhaPrevia.origem,
			...casou
		}, {
			validas,
			existentesDe,
			personagemDe
		});
	}
	const elencoParaEscolher = (midia) => elencoDe(midia).filter((p, i, todos) => p?.id && todos.findIndex((x) => x.id === p.id) === i);
	const unicos = (lidos) => lidos.filter((d, i) => lidos.findIndex((x) => mesmoDublador(x, d)) === i);
	const dividirNomes = (dubladores = []) => dubladores.flatMap((d) => {
		const partes = partesDoNome(limparNomeDePessoa(d.nome));
		return partes.length ? partes.map((nome) => ({
			...d,
			nome,
			divididoDe: d.nome
		})) : [d];
	});
	async function dubladoresNoTmdb(linha, validas, contexto = {}) {
		const lidos = await Promise.all(dividirNomes(linha.dubladores).map((d) => dubladorNoTmdb(d, validas, contexto)));
		const saida = unicos(lidos.filter((d) => !d.desativado));
		saida.desativados = lidos.filter((d) => d.desativado).map((d) => ({
			nome: d.nome,
			motivo: d.motivoFora || "desativado no app"
		}));
		return saida;
	}
	async function listaDaPendencia(linhaPrevia, midia, estudioPadrao = null) {
		const validas = midia?.tipo === "serie" ? numerosTemporadas(midia) : [];
		const dubladores = await dubladoresNoTmdb(linhaPrevia.linha, validas);
		return listaFinal({
			existentes: [],
			dubladores,
			novos: dubladores,
			origem: linhaPrevia.origem
		}, estudioPadrao);
	}
	async function vozesDaPrevia(nomes = [], origem = "ficha", notas = {}, { personagens = [] } = {}) {
		const contexto = { personagens: new Set(personagens) };
		const pedidos = dividirNomes(nomes.map((nome) => ({ nome }))).map((d) => ({
			...d,
			notaDe: d.divididoDe || d.nome
		}));
		const saida = [];
		saida.fora = [];
		for (let i = 0; i < pedidos.length; i += 6) {
			const parte = pedidos.slice(i, i + 6);
			(await Promise.all(parte.map((p) => dubladorNoTmdb(p, [], contexto).catch(() => ({
				id: null,
				nome: p.nome,
				foto: null
			}))))).forEach((d, j) => {
				if (d.desativado) {
					saida.fora.push({
						nome: d.nome,
						motivo: d.motivoFora || "desativado no app"
					});
					return;
				}
				saida.push({
					id: d.id || null,
					local: d.local || null,
					nome: d.nome,
					foto: d.foto || null,
					corrigidoDe: d.corrigidoDe || null,
					confira: Boolean(d.confira),
					origem,
					nota: notas?.[String(parte[j].notaDe).toLowerCase()] || null
				});
			});
		}
		return saida;
	}
	async function escolherTopicoDaObra(midia, lidas, existentesDe, personagemDe, opcoes = {}) {
		const { topicos, paraLer, fichas } = lidas;
		if (!paraLer.length) return {
			motivo: topicos.length ? "varias-versoes" : "sem-topico",
			topicos
		};
		const lidos = [];
		for (const topico of paraLer) {
			const lido = fichas.get(topico.tid);
			const resultado = await montarLinhas(lido.ficha, midia, existentesDe, {
				...opcoes,
				origem: "dublanet",
				personagemDe
			});
			const seguras = linhasSegurasDoTopico(resultado, topico.anoBate, linhasSeguras);
			lidos.push({
				fonte: fonteDublanet(topico.tid, lido.titulo || topico.titulo),
				topico,
				resultado,
				seguras,
				texto: lido.ficha,
				respostas: lido.respostas || []
			});
		}
		const escolha = escolherTopicoLido(lidos);
		if (escolha.lido) return comForaDoElenco(escolha.lido);
		if (escolha.motivo === "varios-topicos") return {
			motivo: "varios-topicos",
			topicos: lidos.filter((l) => linhasQueBatem(l)).map((l) => l.topico)
		};
		return paraLer.length === 1 ? comForaDoElenco(lidos[0]) : {
			motivo: "nenhum-bateu",
			topicos: paraLer
		};
		async function comForaDoElenco(lido) {
			if (!opcoes.foraDoElencoSeguro || !lido?.resultado || !provadaPeloElenco(lido.resultado, lido.topico?.anoBate)) return lido;
			if (!lido.resultado.linhas?.some((l) => l.situacao === "sem-ator")) return lido;
			const fora = linhasForaDoElencoSeguras(await montarLinhas(lido.texto, midia, existentesDe, {
				...opcoes,
				origem: "dublanet",
				personagemDe,
				foraDoElenco: true
			}), lido.resultado, lido.topico?.anoBate, { dubladores: await dubladoresDoApp() });
			return fora.length ? {
				...lido,
				foraDoElenco: fora,
				seguras: [...lido.seguras || [], ...fora]
			} : lido;
		}
	}
	return {
		dubladorNoTmdb,
		dubladoresNoTmdb,
		completarNomesDoElenco: completarNomesDoElenco$1,
		casadosNaPagina,
		montarLinhas,
		escolherAtor,
		elencoParaEscolher,
		listaDaPendencia,
		vozesDaPrevia,
		escolherTopicoDaObra
	};
}
var episodiosDe = (p) => Number(p?.total_episode_count || p?.episode_count || (p?.roles || []).reduce((t, r) => t + Number(r?.episode_count || 0), 0) || 0);
function ordenarElencoDaSerie(cast = []) {
	const lista = Array.isArray(cast) ? cast.filter(Boolean) : [];
	const maximo = Math.max(0, ...lista.map(episodiosDe));
	const ehDestaque = (p) => Number.isFinite(p?.order) && p.order <= 5 && episodiosDe(p) >= maximo * .2;
	const destaque = lista.filter(ehDestaque).sort((a, b) => a.order - b.order);
	const resto = lista.filter((p) => !ehDestaque(p)).sort((a, b) => episodiosDe(b) - episodiosDe(a) || Number(b?.popularity || 0) - Number(a?.popularity || 0));
	return [...destaque, ...resto];
}
var MAX_ELENCO = 3e3;
function elencoDoTmdb(d, ehSerie) {
	const cast = ehSerie ? ordenarElencoDaSerie(d?.aggregate_credits?.cast || d?.credits?.cast || []) : d?.credits?.cast || [];
	const pessoaElenco = (p) => ({
		id: p.id,
		nome: p.name,
		personagem: personagemPtBr(p.character || papelPrincipal(p.roles) || null),
		foto: p.profile_path ?? null,
		episodios: ehSerie ? Number(p.total_episode_count || p.episode_count || p.roles?.reduce((total, role) => total + Number(role.episode_count || 0), 0) || 0) : null
	});
	return {
		elenco: cast.slice(0, 10).map(pessoaElenco),
		elencoSecundario: cast.slice(10, MAX_ELENCO).map(pessoaElenco)
	};
}
function midiaParaImportacao(d, tipo) {
	const ehSerie = tipo === "serie";
	const data = ehSerie ? d?.first_air_date : d?.release_date;
	return {
		chave: `${tipo}:${d?.id}`,
		tipo,
		id: d?.id,
		titulo: ehSerie ? d?.name : d?.title,
		tituloOriginal: ehSerie ? d?.original_name : d?.original_title,
		ano: data ? String(data).slice(0, 4) : null,
		idioma: d?.original_language || null,
		generoIds: (d?.genres || []).map((g) => g.id),
		temporadasDetalhes: ehSerie ? (d?.seasons || []).filter((s) => Number(s.season_number) > 0).map((s) => ({ numero: s.season_number })) : [],
		...elencoDoTmdb(d, ehSerie)
	};
}
var PROTAGONISTAS = 3;
var NAO_E_PAPEL = /\b(self|himself|herself|themselves|ele mesm[oa]|ela mesma|eles mesmos|si mesm[oa]|archive footage|imagens de arquivo|uncredited|não creditad[oa])\b/i;
function principaisDoElenco(elenco = [], max = 12) {
	return (Array.isArray(elenco) ? elenco : []).filter((a) => a?.id && String(a.personagem || "").trim() && !NAO_E_PAPEL.test(String(a.personagem))).slice(0, max);
}
function completudeDaDublagem(elenco, temVoz) {
	const principais = principaisDoElenco(elenco);
	const faltam = principais.filter((a) => !temVoz(a.id));
	const total = principais.length;
	const com = total - faltam.length;
	const protagonistaSemVoz = principais.slice(0, PROTAGONISTAS).some((a) => faltam.includes(a));
	const incompleta = total > 0 && (com / total < .75 || protagonistaSemVoz);
	return {
		com,
		total,
		faltam: faltam.map(({ id, nome, personagem }) => ({
			id,
			nome,
			personagem
		})),
		incompleta
	};
}
// src/utils/loteDublanet.js
var BALDES_LOTE_DUBLANET = [
	"versao",
	"sem-candidato",
	"ambiguo",
	"portugal",
	"ja-no-app",
	"repetido",
	"falta"
];
var ehDePortugal = (obra) => obra?.idioma === "pt" && (obra?.paises || []).includes("PT");
var CANDIDATOS_POR_BUSCA = 5;
function buscaDoTopico([tid, titulo, forum] = []) {
	const lido = lerTituloDoTopico(titulo);
	let texto = String(titulo || "").trim();
	const sufixo = texto.match(/\s+-\s+([^()]*)$/);
	if (sufixo) texto = texto.slice(0, sufixo.index).trim();
	const dentro = [...texto.matchAll(/\(([^()]*)\)/g)].map((m) => m[1].trim()).filter((t) => !/^(19|20)\d{2}$/.test(t)).flatMap((t) => t.split(/\s+\/\s+/));
	const principal = texto.replace(/\([^()]*\)/g, " ").replace(/\s+/g, " ").trim();
	const tipoForum = FORUNS_DUBLANET[Number(forum)];
	return {
		tid: Number(tid),
		titulo: String(titulo || ""),
		forum: Number(forum) || null,
		versao: lido.versao,
		ano: lido.ano,
		tipos: tipoForum === "filme" || tipoForum === "serie" ? [tipoForum] : ["filme", "serie"],
		consultas: [...new Set([principal, ...dentro].map((t) => t.trim()).filter(Boolean))].slice(0, 3)
	};
}
function midiaDoResultado(r, tipo) {
	const serie = tipo === "serie";
	const data = serie ? r?.first_air_date : r?.release_date;
	return {
		chave: `${tipo}:${r?.id}`,
		tipo,
		id: r?.id,
		titulo: (serie ? r?.name : r?.title) || "",
		tituloOriginal: (serie ? r?.original_name : r?.original_title) || "",
		ano: data ? String(data).slice(0, 4) : null,
		generoIds: Array.isArray(r?.genre_ids) ? r.genre_ids : [],
		popularidade: Number(r?.popularity) || 0,
		idioma: r?.original_language || null,
		paises: Array.isArray(r?.origin_country) ? r.origin_country : [],
		poster: r?.poster_path || null
	};
}
function indicePorNome(entradas = []) {
	const porNome = /* @__PURE__ */ new Map();
	for (const e of entradas) for (const nome of lerTituloDoTopico(e[1]).nomes) {
		if (!porNome.has(nome)) porNome.set(nome, []);
		porNome.get(nome).push(e);
	}
	return { porNome };
}
var entradasParaObra = (entradas, midia) => {
	if (!entradas?.porNome) return entradas;
	return [...new Set([midia.titulo, midia.tituloOriginal].map(paraComparar).filter(Boolean).flatMap((n) => entradas.porNome.get(n) || []))];
};
function daAVolta(entradas, midia, tid) {
	return topicosParaAutomatico(topicosDoTitulo(entradasParaObra(entradas, midia), {
		titulo: midia.titulo,
		tituloOriginal: midia.tituloOriginal,
		ano: midia.ano,
		tipo: midia.tipo,
		animacao: ehAnimacao(midia)
	}, 5)).some((t) => t.tid === Number(tid));
}
function decidirTopico(entradas, busca, candidatos = []) {
	if (busca.versao) return { balde: "versao" };
	const porChave = /* @__PURE__ */ new Map();
	for (const c of candidatos) if (c?.id && !porChave.has(c.chave) && daAVolta(entradas, c, busca.tid)) porChave.set(c.chave, c);
	const voltam = [...porChave.values()];
	if (!voltam.length) return { balde: "sem-candidato" };
	if (voltam.length > 1) return {
		balde: "ambiguo",
		obras: voltam,
		outras: voltam.map((c) => `${c.titulo} (${c.ano || "?"}) ${c.chave}`)
	};
	if (ehDePortugal(voltam[0])) return {
		balde: "portugal",
		obra: voltam[0]
	};
	return {
		balde: null,
		obra: voltam[0]
	};
}
var chaveCurta = (chave) => {
	const [tipo, id] = String(chave || "").split(":");
	return tipo && id ? `${tipo === "serie" ? "s" : "f"}${id}` : "";
};
var lerObrasDubladas = (doc) => new Set(String(doc?.obras || "").split(/\s+/).filter(Boolean));
function funilDoLote(decisoes = [], dubladas = /* @__PURE__ */ new Set(), exemplosPorBalde = 8) {
	const porBalde = Object.fromEntries(BALDES_LOTE_DUBLANET.map((b) => [b, 0]));
	const porForum = {};
	const exemplos = Object.fromEntries(BALDES_LOTE_DUBLANET.map((b) => [b, []]));
	const faltam = [];
	const levadas = /* @__PURE__ */ new Set();
	let candidatas = 0;
	const naFila = (d, obra, extra = {}) => {
		levadas.add(obra.chave);
		faltam.push({
			tid: d.busca.tid,
			titulo: d.busca.titulo,
			forum: d.busca.forum,
			chave: obra.chave,
			obra: `${obra.titulo} (${obra.ano || "?"})`,
			popularidade: obra.popularidade,
			...extra
		});
	};
	for (const d of decisoes) {
		let balde = d.balde;
		if (balde === "ambiguo") for (const obra of d.obras || []) {
			if (dubladas.has(chaveCurta(obra.chave)) || levadas.has(obra.chave)) continue;
			naFila(d, obra, { ambiguo: true });
			candidatas++;
		}
		if (!balde) {
			if (dubladas.has(chaveCurta(d.obra.chave))) balde = "ja-no-app";
			else if (levadas.has(d.obra.chave)) balde = "repetido";
			else {
				balde = "falta";
				naFila(d, d.obra);
			}
		}
		porBalde[balde]++;
		const f = porForum[d.busca.forum || 0] ||= {};
		f[balde] = (f[balde] || 0) + 1;
		if (exemplos[balde].length < exemplosPorBalde) {
			const obra = d.obra ? ` → ${d.obra.titulo} (${d.obra.ano || "?"}) ${d.obra.chave}` : "";
			exemplos[balde].push(`${d.busca.titulo}${obra}${d.outras ? ` → ${d.outras.slice(0, 3).join(" | ")}` : ""}`);
		}
	}
	faltam.sort((a, b) => b.popularidade - a.popularidade || b.tid - a.tid);
	return {
		total: decisoes.length,
		porBalde,
		porForum,
		faltam,
		exemplos,
		candidatasAmbiguas: candidatas
	};
}
function projecaoDoLote(amostra = [], faltam = 0, orcamentoDia = 6e3) {
	const importadas = amostra.filter((a) => a.status === "completado");
	const lidas = amostra.length;
	const taxa = lidas ? importadas.length / lidas : 0;
	const vozesPorObra = importadas.length ? importadas.reduce((s, a) => s + a.vozes, 0) / importadas.length : 0;
	const custoPorObra = importadas.length ? importadas.reduce((s, a) => s + a.custo, 0) / importadas.length : 0;
	const obrasPrevistas = Math.round(faltam * taxa);
	const custoTotal = Math.round(obrasPrevistas * custoPorObra);
	return {
		lidas,
		importariam: importadas.length,
		taxa,
		vozesPorObra,
		custoPorObra,
		obrasPrevistas,
		vozesPrevistas: Math.round(obrasPrevistas * vozesPorObra),
		custoTotal,
		dias: orcamentoDia ? Math.ceil(custoTotal / orcamentoDia) : null
	};
}
var LIMITE_DO_LOTE = 4e4;
var LIMITE_DO_DIA_TODO = 5e4;
var LIMITE_POR_OBRA = 1e4;
var LEITURAS_DO_DIA_TODO = 4e4;
var daChaveCurta = (c) => c?.[0] === "s" ? `serie:${c.slice(1)}` : c?.[0] === "f" ? `filme:${c.slice(1)}` : "";
function montarFila(faltam = [], tentadas = /* @__PURE__ */ new Set()) {
	return faltam.map((f) => `${chaveCurta(f.chave)}.${f.tid}`).filter((item) => !tentadas.has(item.split(".")[0])).join(" ");
}
function lerFila(doc = {}, dia = "") {
	const fila = String(doc.fila || "").split(/\s+/).filter(Boolean).map((item) => {
		const [curta, tid] = item.split(".");
		return tid === "v" ? {
			curta,
			chave: daChaveCurta(curta),
			tid: null,
			versoes: true
		} : {
			curta,
			chave: daChaveCurta(curta),
			tid: Number(tid) || null
		};
	}).filter((f) => f.chave);
	const hoje = doc.hoje?.dia === dia ? {
		dia,
		gravacoes: Number(doc.hoje.gravacoes) || 0
	} : {
		dia,
		gravacoes: 0
	};
	return {
		fila,
		tentadas: new Set(String(doc.tentadas || "").split(/\s+/).filter(Boolean)),
		hoje,
		totais: {
			importadas: 0,
			vozes: 0,
			gravacoes: 0,
			naoImportadas: 0,
			...doc.totais || {}
		},
		lentas: { ...doc.lentas || {} },
		pausado: !!doc.pausado
	};
}
function orcamentoDaRodada({ hojeDoLote = 0, usoDoDia = null } = {}) {
	const doLote = LIMITE_DO_LOTE - hojeDoLote;
	const doDia = usoDoDia == null ? Math.floor(LIMITE_DO_LOTE / 2) - hojeDoLote : LIMITE_DO_DIA_TODO - usoDoDia;
	return Math.max(0, Math.min(doLote, doDia));
}
function anotarNaFila(estado, { curta, status, vozes = 0, gravacoes = 0 }) {
	estado.fila = estado.fila.filter((f) => f.curta !== curta);
	estado.tentadas.add(curta);
	delete estado.lentas[curta];
	estado.hoje.gravacoes += gravacoes;
	if (status === "completado") {
		estado.totais.importadas++;
		estado.totais.vozes += vozes;
		estado.totais.gravacoes += gravacoes;
	} else estado.totais.naoImportadas++;
	return estado;
}
function adiarNaFila(estado, curta) {
	const n = (estado.lentas[curta] || 0) + 1;
	if (n >= 3) {
		anotarNaFila(estado, {
			curta,
			status: "ficha-lenta"
		});
		return true;
	}
	estado.lentas[curta] = n;
	const item = estado.fila.find((f) => f.curta === curta);
	if (item) estado.fila = [...estado.fila.filter((f) => f.curta !== curta), item];
	return false;
}
var filaParaGravar = (estado) => ({
	fila: estado.fila.map((f) => `${f.curta}.${f.versoes ? "v" : f.tid}`).join(" "),
	tentadas: [...estado.tentadas].join(" "),
	hoje: estado.hoje,
	totais: estado.totais,
	lentas: estado.lentas
});
var TOPICOS_DA_OBRA_COM_VERSOES = 8;
var ehTopicoDeVersao = (entrada) => Boolean(lerTituloDoTopico(entrada?.[1]).versao);
function rotuloDaVersao(versao = "") {
	const v = String(versao).trim();
	const n = v.match(/(\d+)\s*[ªaº°o]?\s*dublage/i);
	if (n) return `${n[1]}ª Dublagem`;
	if (/redublage/i.test(v)) return "Redublagem";
	if (/dublagem\s+(original|cl[aá]ssica)/i.test(v)) return "Dublagem original";
	const versaoDe = v.match(/vers[aã]o\s+(?:da\s+|do\s+|de\s+)?(.+)/i);
	if (versaoDe) return `Versão ${versaoDe[1].trim()}`;
	return v || "?";
}
function daAVoltaDaVersao(entradas, midia, tid) {
	return topicosDoTitulo(entradasParaObra(entradas, midia), {
		titulo: midia.titulo,
		tituloOriginal: midia.tituloOriginal,
		ano: midia.ano,
		tipo: midia.tipo,
		animacao: ehAnimacao(midia)
	}, 8).some((t) => t.tid === Number(tid));
}
function decidirTopicoDeVersao(entradas, busca, candidatos = []) {
	const porChave = /* @__PURE__ */ new Map();
	for (const c of candidatos) if (c?.id && !porChave.has(c.chave) && daAVoltaDaVersao(entradas, c, busca.tid)) porChave.set(c.chave, c);
	const voltam = [...porChave.values()];
	if (!voltam.length) return { balde: "sem-candidato" };
	if (voltam.length > 1) return {
		balde: "ambiguo",
		obras: voltam,
		outras: voltam.map((c) => `${c.titulo} (${c.ano || "?"}) ${c.chave}`)
	};
	if (ehDePortugal(voltam[0])) return {
		balde: "portugal",
		obra: voltam[0]
	};
	return {
		balde: null,
		obra: voltam[0]
	};
}
function gruposDeVersoes(decisoes = [], dubladas = /* @__PURE__ */ new Set()) {
	const porBalde = {
		obra: 0,
		"sem-candidato": 0,
		ambiguo: 0,
		portugal: 0
	};
	const porObra = /* @__PURE__ */ new Map();
	const porRotulo = {};
	for (const d of decisoes) {
		if (d.balde) {
			porBalde[d.balde] = (porBalde[d.balde] || 0) + 1;
			continue;
		}
		porBalde.obra++;
		const rotulo = rotuloDaVersao(d.busca.versao);
		porRotulo[rotulo] = (porRotulo[rotulo] || 0) + 1;
		if (!porObra.has(d.obra.chave)) porObra.set(d.obra.chave, {
			chave: d.obra.chave,
			obra: `${d.obra.titulo} (${d.obra.ano || "?"})`,
			popularidade: d.obra.popularidade || 0,
			noApp: dubladas.has(chaveCurta(d.obra.chave)),
			topicos: []
		});
		porObra.get(d.obra.chave).topicos.push({
			tid: d.busca.tid,
			titulo: d.busca.titulo,
			versao: d.busca.versao,
			rotulo
		});
	}
	const obras = [...porObra.values()].sort((a, b) => b.popularidade - a.popularidade);
	const porQuantidade = {};
	for (const o of obras) porQuantidade[o.topicos.length] = (porQuantidade[o.topicos.length] || 0) + 1;
	return {
		topicos: decisoes.length,
		porBalde,
		obras,
		porRotulo,
		porQuantidade,
		noApp: obras.filter((o) => o.noApp).length,
		faltam: obras.filter((o) => !o.noApp).length
	};
}
var VERSAO_DE_CORTE = /integral|estendid|diretor|sem\s+cortes|editad|remasteriz/i;
var ordemDaVersao = (t) => {
	if (!t.versao) return 1;
	const r = rotuloDaVersao(t.versao);
	const n = r.match(/^(\d+)ª/);
	if (n) return Number(n[1]);
	if (r === "Dublagem original") return 0;
	if (r === "Redublagem") return 90;
	return 95;
};
function topicosDaVersaoParaImportar(topicos = []) {
	if (!topicos.some((t) => t.versao && !VERSAO_DE_CORTE.test(t.versao))) return [];
	return topicos.filter((t) => !t.versao || !VERSAO_DE_CORTE.test(t.versao)).map((t, i) => ({
		t,
		i
	})).sort((a, b) => ordemDaVersao(a.t) - ordemDaVersao(b.t) || a.i - b.i).map(({ t }) => t);
}
function linhasSegurasDaVersao(resultado, anoBate) {
	const linhas = resultado?.linhas || [];
	if (!temAtorDoElenco(resultado)) return [];
	if (!anoBate && linhas.filter((l) => l.como === "nome").length < 2) return [];
	const provada = anoBate || paginaProvadaPeloNome(resultado);
	return linhas.filter((l) => l.ator && [
		"novo",
		"soma",
		"igual"
	].includes(l.situacao) && l.jeito !== "parecido" && l.jeito !== "homonimo" && (provada || l.como === "nome"));
}
async function vozesSegurasDoLote(nomes = [], resolver, { atuais = [], notas = {} } = {}) {
	const vistos = new Set((atuais || []).map(pessoaDaVoz));
	const saida = [];
	const lista = (nomes || []).filter((n) => typeof n === "string" && n.trim()).slice(0, 80);
	for (let i = 0; i < lista.length; i += 6) {
		const pedidos = lista.slice(i, i + 6);
		const lote = await Promise.all(pedidos.map((nome) => Promise.resolve(resolver({ nome }, [])).catch(() => null)));
		for (const [j, d] of lote.entries()) {
			if (!d || d.desativado || d.corrigidoDe || d.sugestao) continue;
			const voz = limparVoz({
				id: d.id,
				local: d.local,
				nome: d.nome,
				foto: d.foto,
				origem: "dublanet",
				nota: notas?.[pedidos[j].toLowerCase()]
			});
			if (!voz || vistos.has(pessoaDaVoz(voz))) continue;
			vistos.add(pessoaDaVoz(voz));
			saida.push(voz);
		}
	}
	return saida;
}
var vozesDaVersao = (seguras = []) => seguras.filter((l) => l.situacao === "novo" || l.situacao === "soma" && l.novos?.length).length;
function montarFilaComVersoes(faltam = [], grupos = null, tentadas = /* @__PURE__ */ new Set()) {
	const vistas = /* @__PURE__ */ new Set();
	const itens = [];
	const versoes = grupos?.obras || [];
	for (const o of [...versoes.filter((x) => !x.noApp), ...versoes.filter((x) => x.noApp)]) {
		const curta = chaveCurta(o.chave);
		if (!curta || tentadas.has(curta) || vistas.has(curta)) continue;
		vistas.add(curta);
		itens.push(`${curta}.v`);
	}
	for (const f of faltam) {
		const curta = chaveCurta(f.chave);
		if (!curta || tentadas.has(curta) || vistas.has(curta)) continue;
		vistas.add(curta);
		itens.push(`${curta}.${f.tid}`);
	}
	return itens.join(" ");
}
var TIPOS_DO_MANUAL = [
	"tudo",
	"filme",
	"serie",
	"versoes"
];
var doTipo = (f, tipo) => tipo === "versoes" ? f.versoes : tipo === "filme" ? f.chave?.startsWith("filme:") : tipo === "serie" ? f.chave?.startsWith("serie:") : true;
var proximoDaFila = (estado, tipo = "tudo") => estado.fila.find((f) => doTipo(f, tipo)) || null;
function contarFila(estado) {
	return {
		total: estado.fila.length,
		filmes: estado.fila.filter((f) => doTipo(f, "filme")).length,
		series: estado.fila.filter((f) => doTipo(f, "serie")).length,
		versoes: estado.fila.filter((f) => f.versoes).length
	};
}
function devolverAFila(estado, quantas = 0) {
	const ultimas = [...estado.tentadas].slice(-Math.max(0, quantas));
	const naFila = new Set(estado.fila.map((f) => f.curta));
	const voltam = ultimas.filter((c) => !naFila.has(c) && daChaveCurta(c));
	for (const c of ultimas) estado.tentadas.delete(c);
	estado.fila = [...voltam.map((curta) => ({
		curta,
		chave: daChaveCurta(curta),
		tid: null,
		versoes: true
	})), ...estado.fila];
	return voltam;
}
// src/utils/consumoFirestore.js
var FUSO_DA_COTA = "America/Los_Angeles";
var formatoDia = new Intl.DateTimeFormat("en-CA", {
	timeZone: FUSO_DA_COTA,
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
});
var formatoHora = new Intl.DateTimeFormat("en-US", {
	timeZone: FUSO_DA_COTA,
	hour: "2-digit",
	hourCycle: "h23"
});
var diaDaCota = (ms) => formatoDia.format(new Date(ms));
function meiaNoiteDaCota(dia) {
	const [a, m, d] = dia.split("-").map(Number);
	for (const horas of [7, 8]) {
		const ms = Date.UTC(a, m - 1, d, horas);
		if (diaDaCota(ms) === dia && formatoHora.format(new Date(ms)) === "00") return ms;
	}
	return Date.UTC(a, m - 1, d, 8);
}
new Intl.DateTimeFormat("en-US", {
	timeZone: "America/Los_Angeles",
	hourCycle: "h23",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit"
});
function custoDasGravacoes(caminhos = []) {
	const dubladores = caminhos.filter((c) => String(c).startsWith("dubladores/")).length;
	return caminhos.length + dubladores * 2;
}
function versaoAlvoNaObra(linhas = [], fichaAtual = null, fichaVinda = null) {
	const atuais = normalizarFicha(fichaAtual).versoes;
	const vinda = normalizarFicha(fichaVinda).versoes;
	if (!atuais.length || vinda.length !== 1) return {
		ficha: fichaVinda,
		alvo: null
	};
	const { mapa } = juntarFichas({ versoes: atuais }, { versoes: vinda });
	const destino = mapa[vinda[0].id];
	if (atuais.some((v) => v.id === destino)) return {
		ficha: fichaVinda,
		alvo: destino
	};
	let melhor = null;
	for (const v of atuais) {
		let iguais = 0;
		let comVoz = 0;
		for (const l of linhas) {
			if (!l?.ator || !l.existentes?.length || !l.dubladores?.length) continue;
			const naVersao = l.existentes.filter((e) => versoesDoDublador(e, atuais).includes(v.id));
			if (!naVersao.length) continue;
			comVoz++;
			if (naVersao.some((e) => l.dubladores.some((d) => mesmoDublador(e, d)))) iguais++;
		}
		if (iguais >= 3 && iguais / comVoz >= .7 && (!melhor || iguais > melhor.iguais)) melhor = {
			v,
			iguais
		};
	}
	if (!melhor) return {
		ficha: fichaVinda,
		alvo: null
	};
	const { id, ...resto } = vinda[0];
	return {
		ficha: { versoes: [{
			...resto,
			id,
			estudio: melhor.v.estudio,
			ano: melhor.v.ano || resto.ano
		}] },
		alvo: melhor.v.id
	};
}
function semDivergenciasNaVersao(seguras = [], alvo = null, fichaAtual = null) {
	if (!alvo) return seguras;
	const atuais = normalizarFicha(fichaAtual).versoes;
	return seguras.filter((l) => l.situacao !== "soma" || !l.existentes?.some((e) => versoesDoDublador(e, atuais).includes(alvo)));
}
// src/utils/semMudanca.js
var ehMapa = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
function igual(a, b) {
	if (a === b) return true;
	if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => igual(x, b[i]));
	if (ehMapa(a) && ehMapa(b)) {
		const ka = Object.keys(a);
		return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && igual(a[k], b[k]));
	}
	return false;
}
function mudaAlgo(atual, valor, { ehApagar = () => false, ignorar = ["atualizadoEm"] } = {}) {
	if (!ehMapa(atual)) return true;
	const pular = new Set(ignorar);
	const muda = (velho, novo) => {
		for (const [k, v] of Object.entries(novo)) {
			if (pular.has(k)) continue;
			const tem = Object.hasOwn(velho, k);
			if (ehApagar(v)) {
				if (tem) return true;
				continue;
			}
			if (!tem) return true;
			if (ehMapa(v) && ehMapa(velho[k])) {
				if (muda(velho[k], v)) return true;
				continue;
			}
			if (!igual(velho[k], v)) return true;
		}
		return false;
	};
	return muda(atual, valor);
}
exports.CANDIDATOS_POR_BUSCA = CANDIDATOS_POR_BUSCA;
exports.FUSO_AGENDA = FUSO;
exports.GENERO_ANIMACAO = GENERO_ANIMACAO;
exports.LEITURAS_DO_DIA_TODO = LEITURAS_DO_DIA_TODO;
exports.LEMBRETE_ANTES_MS = LEMBRETE_ANTES_MS;
exports.LIMITE_DO_DIA_TODO = LIMITE_DO_DIA_TODO;
exports.LIMITE_DO_LOTE = LIMITE_DO_LOTE;
exports.LIMITE_POR_OBRA = LIMITE_POR_OBRA;
exports.MAXIMO_PARTE_CREDITOS = MAXIMO_PARTE_CREDITOS;
exports.MAXIMO_POR_ARQUIVO = MAXIMO_POR_ARQUIVO;
exports.MAX_AMOSTRAS = MAX_AMOSTRAS;
exports.MAX_GRUPOS = MAX_GRUPOS;
exports.MAX_MARCANTES = MAX_MARCANTES;
exports.MAX_MEMBROS = MAX_MEMBROS;
exports.MAX_PAGINAS = MAX_PAGINAS;
exports.MINIMO_TITULOS_ESTUDIO = MINIMO_TITULOS_ESTUDIO;
exports.NOME_SITE = NOME_SITE;
exports.OBRAS_POR_PARTE = OBRAS_POR_PARTE;
exports.PAGINAS_FIXAS = PAGINAS_FIXAS;
exports.PREMIOS = PREMIOS;
exports.PRIMEIRO_ANO = PRIMEIRO_ANO;
exports.PROVA_PELO_NOME = PROVA_PELO_NOME;
exports.RANKING_GERAL = RANKING_GERAL;
exports.REGISTRO_DE_PARTES = REGISTRO_DE_PARTES;
exports.SITE = SITE;
exports.TIPOS_DO_MANUAL = TIPOS_DO_MANUAL;
exports.TOPICOS_DA_OBRA_COM_VERSOES = TOPICOS_DA_OBRA_COM_VERSOES;
exports.VERSAO_INDICE_ESTUDIOS = VERSAO_INDICE_ESTUDIOS;
exports.adiarNaFila = adiarNaFila;
exports.agruparPorDocumento = agruparPorDocumento;
exports.algumGenerico = algumGenerico;
exports.analisarPersonagem = analisarPersonagem;
exports.anoDaDublagem = anoDaDublagem;
exports.anosDoPremio = anosDoPremio;
exports.anotarNaFila = anotarNaFila;
exports.aplicarFichaNoIndice = aplicarFichaNoIndice;
exports.aplicarNoIndiceEstudios = aplicarNoIndiceEstudios;
exports.aplicarNoIndicePendencias = aplicarNoIndicePendencias;
exports.aplicarPlano = aplicarPlano;
exports.arquivoDoCaminho = arquivoDoCaminho;
exports.arquivosDoMapa = arquivosDoMapa;
exports.audiosQueSairam = audiosQueSairam;
exports.avisoDoDia = avisoDoDia;
exports.buscaDoTopico = buscaDoTopico;
exports.caminhoDaEntrada = caminhoDaEntrada;
exports.caminhoDaObra = caminhoDaObra;
exports.caminhoDaPessoa = caminhoDaPessoa;
exports.caminhoDasPartesDoDublador = caminhoDasPartesDoDublador;
exports.caminhoDoDocumento = caminhoDoDocumento;
exports.caminhoDoEstudio = caminhoDoEstudio;
exports.caminhoDoIndice = caminhoDoIndice;
exports.caminhoDoPersonagem = caminhoDoPersonagem;
exports.caminhosDasColecoes = caminhosDasColecoes;
exports.caminhosDasPessoas = caminhosDasPessoas;
exports.caminhosDosEstudios = caminhosDosEstudios;
exports.caminhosDosTitulos = caminhosDosTitulos;
exports.camposDoFirestore = camposDoFirestore;
exports.canonicalDe = canonicalDe;
exports.categoriaDe = categoriaDe;
exports.chaveCurta = chaveCurta;
exports.chaveFotoPersonagem = chaveFotoPersonagem;
exports.chaveTmdb = chaveTmdb;
exports.comPagina = comPagina;
exports.compactarIndiceDublador = compactarIndiceDublador;
exports.completudeDaDublagem = completudeDaDublagem;
exports.contarFila = contarFila;
exports.creditosDaObra = creditosDaObra;
exports.criarMotorDeImportacao = criarMotorDeImportacao;
exports.custoDasGravacoes = custoDasGravacoes;
exports.daAVolta = daAVolta;
exports.daAVoltaDaVersao = daAVoltaDaVersao;
exports.decidirTopico = decidirTopico;
exports.decidirTopicoDeVersao = decidirTopicoDeVersao;
exports.descricaoDaColecao = descricaoDaColecao;
exports.descricaoDaObra = descricaoDaObra;
exports.descricaoDaPessoa = descricaoDaPessoa;
exports.descricaoDaTemporada = descricaoDaTemporada;
exports.descricaoDaVoz = descricaoDaVoz;
exports.descricaoDoEpisodio = descricaoDoEpisodio;
exports.descricaoDoEstudio = descricaoDoEstudio;
exports.descricaoDoPersonagem = descricaoDoPersonagem;
exports.descricaoDosDubladoresDoAtor = descricaoDosDubladoresDoAtor;
exports.devolverAFila = devolverAFila;
exports.diaDaCota = diaDaCota;
exports.diaEm = diaEm;
exports.divergenciasDoTopico = divergenciasDoTopico;
exports.dividirIndiceBusca = dividirIndiceBusca;
exports.documentoPublico = documentoPublico;
exports.dubladorExpandido = dubladorExpandido;
exports.dublagemParaHtml = dublagemParaHtml;
exports.ehAnimacao = ehAnimacao;
exports.ehDePortugal = ehDePortugal;
exports.ehDia = ehDia;
exports.ehRespostaDaBorda = ehRespostaDaBorda;
exports.ehTopicoDeVersao = ehTopicoDeVersao;
exports.entradaExpandida = entradaExpandida;
exports.entradaParaGravar = entradaParaGravar;
exports.entradasDaImportacao = entradasDaImportacao;
exports.entradasDoIndiceDublanet = entradasDoIndice;
exports.enxugarDetalhes = enxugarDetalhes;
exports.escaparHtml = escaparHtml;
exports.esquemaColecao = esquemaColecao;
exports.esquemaEpisodio = esquemaEpisodio;
exports.esquemaEstudio = esquemaEstudio;
exports.esquemaObra = esquemaObra;
exports.esquemaPersonagem = esquemaPersonagem;
exports.esquemaPessoa = esquemaPessoa;
exports.esquemaTemporada = esquemaTemporada;
exports.estudiosUsados = estudiosUsados;
exports.fechamentoDoBolao = fechamentoDoBolao;
exports.fichaDoArquivoDublanet = fichaDoArquivoDublanet;
exports.filaParaGravar = filaParaGravar;
exports.fotoDaPessoa = fotoDaPessoa;
exports.fotoExibidaDaPessoa = fotoExibidaDaPessoa;
exports.fundoDoEspecial = fundoDoEspecial;
exports.funilDoLote = funilDoLote;
exports.gerarCodigoGrupo = gerarCodigoGrupo;
exports.grafo = grafo;
exports.gruposDeVersoes = gruposDeVersoes;
exports.horaEm = horaEm;
exports.horarioDoDia = horarioDoDia;
exports.horarioValido = horarioValido;
exports.htmlDaColecao = htmlDaColecao;
exports.htmlDaObra = htmlDaObra;
exports.htmlDaPessoa = htmlDaPessoa;
exports.htmlDaTemporada = htmlDaTemporada;
exports.htmlDoEpisodio = htmlDoEpisodio;
exports.htmlDoEstudio = htmlDoEstudio;
exports.htmlDoPersonagem = htmlDoPersonagem;
exports.idDoVideoYoutube = idDoVideoYoutube;
exports.idLocalDe = idLocalDe;
exports.idParteBusca = idParteBusca;
exports.idParteCreditos = idParteCreditos;
exports.idValidoDublagem = idValidoDublagem;
exports.imagemCompleta = imagemCompleta;
exports.indiceDeMapas = indiceDeMapas;
exports.indicePorNome = indicePorNome;
exports.indicePublico = indicePublico;
exports.instanteDoPost = instanteDoPost;
exports.jaLancou = jaLancou;
exports.juntarPartes = juntarPartes;
exports.lerCodigoGrupo = lerCodigoGrupo;
exports.lerEdicao = lerEdicao;
exports.lerFila = lerFila;
exports.lerIndiceBusca = lerIndiceBusca;
exports.lerObrasDubladas = lerObrasDubladas;
exports.ligacoesDaObra = ligacoesDaObra;
exports.limparAmostras = limparAmostras;
exports.limparNomeDePessoa = limparNomeDePessoa;
exports.limparNomeEstudio = limparNomeEstudio;
exports.limparNomeGrupo = limparNomeGrupo;
exports.limparPalpites = limparPalpites;
exports.linhaDaColecao = linhaDaColecao;
exports.linhasSegurasDaVersao = linhasSegurasDaVersao;
exports.marcaDeFalecimento = marcaDeFalecimento;
exports.marcantesDoEstudio = marcantesDoEstudio;
exports.mediaDasNotas = mediaDasNotas;
exports.meiaNoiteDaCota = meiaNoiteDaCota;
exports.mensagemLembrete = mensagemLembrete;
exports.mensagemResultado = mensagemResultado;
exports.midiaDoResultado = midiaDoResultado;
exports.midiaParaImportacao = midiaParaImportacao;
exports.migalhas = migalhas;
exports.montarEdicao = montarEdicao;
exports.montarFila = montarFila;
exports.montarFilaComVersoes = montarFilaComVersoes;
exports.montarGravacoesDublagem = montarGravacoesDublagem;
exports.montarIndiceBusca = montarIndiceBusca;
exports.montarIndiceEstudios = montarIndiceEstudios;
exports.montarIndiceLigacoes = montarIndiceLigacoes;
exports.montarRanking = montarRanking;
exports.motivoDoNomeSuspeito = motivoDoNomeSuspeito;
exports.mudaAlgo = mudaAlgo;
exports.naoEhNomeDePessoa = naoEhNomeDePessoa;
exports.nomeComAno = nomeComAno;
exports.nomeDaFranquia = nomeDaFranquia;
exports.nomeDoEpisodio = nomeDoEpisodio;
exports.nomeGenerico = nomeGenerico;
exports.nomesDoEstudio = nomesDoEstudio;
exports.normalizarFicha = normalizarFicha;
exports.obraDoTmdb = obraDoTmdb;
exports.obrasDaEdicao = obrasDaEdicao;
exports.obrasEVozesDoEstudio = obrasEVozesDoEstudio;
exports.obrasParaConferir = obrasParaConferir;
exports.orcamentoDaRodada = orcamentoDaRodada;
exports.ordenarPorDestaque = ordenarPorDestaque;
exports.paginaProvadaPeloNome = paginaProvadaPeloNome;
exports.papelPrincipal = papelPrincipal;
exports.parteDaLista = parteDaLista;
exports.parteDaObra = parteDaObra;
exports.partesDe = partesDe;
exports.partesDoIndice = partesDoIndice;
exports.partesDoRegistro = partesDoRegistro;
exports.partesDosDocs = partesDosDocs;
exports.partesPara = partesPara;
exports.pedidoDetalhesTmdb = pedidoDetalhesTmdb;
exports.periodoDe = periodoDe;
exports.personagemDeDestaque = personagemDeDestaque;
exports.personagensDaObra = personagensDaObra;
exports.personagensDaVoz = personagensDaVoz;
exports.pesoDoPersonagem = pesoDoPersonagem;
exports.pessoasDaFicha = pessoasDaFicha;
exports.planejarPendencias = planejarPendencias;
exports.podeAgendar = podeAgendar;
exports.precisaLembrete = precisaLembrete;
exports.preloadDaFoto = preloadDaFoto;
exports.preloadDoTopo = preloadDoTopo;
exports.premioDe = premioDe;
exports.projecaoDoLote = projecaoDoLote;
exports.proximoDaFila = proximoDaFila;
exports.resumir = resumir;
exports.robotsDoEstudio = robotsDoEstudio;
exports.rotaPersonagem = rotaPersonagem;
exports.rotearGravacoesDoDublador = rotearGravacoesDoDublador;
exports.rotuloDaVersao = rotuloDaVersao;
exports.scriptDadosIniciais = scriptDadosIniciais;
exports.semDivergenciasNaVersao = semDivergenciasNaVersao;
exports.situacaoDoBolao = situacaoDoBolao;
exports.slugEstudio = slugEstudio;
exports.slugPersonagem = slugPersonagem;
exports.soSomou = soSomou;
exports.suspeitosDeCasamento = suspeitosDeCasamento;
exports.textoDasDivergencias = textoDasDivergencias;
exports.textoDoPeriodo = textoDoPeriodo;
exports.textosDoTikTok = textosDoTikTok;
exports.tipoDeVoz = tipoDeVoz;
exports.tituloDaColecao = tituloDaColecao;
exports.tituloDaObra = tituloDaObra;
exports.tituloDaPessoa = tituloDaPessoa;
exports.tituloDaTemporada = tituloDaTemporada;
exports.tituloDoEpisodio = tituloDoEpisodio;
exports.tituloDoEstudio = tituloDoEstudio;
exports.tituloDoPersonagem = tituloDoPersonagem;
exports.topicosDaVersaoParaImportar = topicosDaVersaoParaImportar;
exports.topicosDoTitulo = topicosDoTitulo;
exports.topicosParaAutomatico = topicosParaAutomatico;
exports.unidadeDosTitulos = unidadeDosTitulos;
exports.urlArquivoDublanet = urlArquivoDublanet;
exports.urlDoTopicoDublanet = urlDoTopicoDublanet;
exports.urlset = urlset;
exports.vencedoresDaEdicao = vencedoresDaEdicao;
exports.versaoAlvoNaObra = versaoAlvoNaObra;
exports.versoesTrocadas = versoesTrocadas;
exports.vozesDaDublagem = vozesDaDublagem;
exports.vozesDaVersao = vozesDaVersao;
exports.vozesDoAtor = vozesDoAtor;
exports.vozesOficiais = vozesOficiais;
exports.vozesSegurasDoLote = vozesSegurasDoLote;
