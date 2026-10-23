Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
var slugPessoa = (nome) => String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
function resumoDoNome(texto) {
	let h = 2166136261;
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
//#endregion
//#region src/utils/origemDublagem.js
var ORIGENS_DUBLAGEM = [
	"manual",
	"ficha",
	"sugestao",
	"wiki"
];
var origemValida = (origem) => ORIGENS_DUBLAGEM.includes(origem) ? origem : null;
//#endregion
//#region src/utils/temporadas.js
function limparTemporadas(valor) {
	if (!Array.isArray(valor)) return [];
	return [...new Set(valor.map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= 200))].sort((a, b) => a - b);
}
//#endregion
//#region src/utils/nomeEstudio.js
function limparNomeEstudio(nome) {
	const limpo = String(nome || "").replace(/\[\[([^\]|]*)\|?[^\]]*\]\]/g, "$1").split("|")[0].replace(/[[\]{}]/g, "").replace(/\s*[-–—]\s*(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\s*$/, "").replace(/\s+/g, " ").trim().replace(/\s*\((?=[^)]*(?:\d+\s*[ªº°]|temporad|em diante))[^)]*\)\s*$/i, "").replace(/\s*\(\s*T?\d+(?:\s*(?:[-–]|a|e)\s*\d+)*\s*\)\s*$|\s+T?\d+\s*[-–]\s*\d+\s*$/i, "").replace(/\s+\d+\s*[ªº°](?:\s*[-–]\s*\d+\s*[ªº°]?)?(?:\s.*)?$|\s+temporadas?\b.*$|\s+em diante\b.*$/i, "").slice(0, 120);
	if (!limpo || limpo.startsWith("?") || limpo.normalize("NFD").replace(/[^a-z0-9]/gi, "").length < 2) return null;
	if (/^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO|rio de janeiro|s[aã]o paulo|brasil|portugal|eua)$/i.test(limpo)) return null;
	return limpo;
}
var slugDe = (texto) => String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
var slugEstudio = (nome) => slugDe(limparNomeEstudio(nome) || nome);
//#endregion
//#region src/utils/estudiosDublagem.js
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
//#endregion
//#region src/dados/correcoesDeNomes.js
var CORRECOES_DE_NOMES = {
	"Leonardo \"Léo\" Rabelo": "Léo Rabelo",
	"Sylvia Salusti": "Sylvia Salustti",
	"Tatiane Kelpmair": "Tatiane Keplmair",
	"Tai Keplmair": "Tatiane Keplmair",
	"Júlio Cezar Barreiros": "Julio Cesar",
	"Luis Manuel": "Luís Manuel"
};
//#endregion
//#region src/utils/corrigirNome.js
var chaveDoNome = (nome) => String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
var MAPA = new Map(Object.entries(CORRECOES_DE_NOMES).map(([errado, certo]) => [chaveDoNome(errado), certo]));
function corrigirNome(nome) {
	const limpo = String(nome || "").trim();
	return MAPA.get(chaveDoNome(limpo)) || limpo;
}
//#endregion
//#region src/utils/pessoasDaFicha.js
var chave = (nome) => String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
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
var ID_VALIDO = /^v\d{1,2}$/;
function comIds(versoes = []) {
	const usados = /* @__PURE__ */ new Set();
	const livre = () => {
		let n = 1;
		while (usados.has(`v${n}`)) n++;
		return `v${n}`;
	};
	return versoes.map((v) => {
		let id = ID_VALIDO.test(v?.id) && !usados.has(v.id) ? v.id : null;
		if (!id && Number(v?.numero) > 0 && !usados.has(`v${Number(v.numero)}`)) id = `v${Number(v.numero)}`;
		id ||= livre();
		usados.add(id);
		return {
			...v,
			id
		};
	});
}
var limparVersoesDoDublador = (lista) => [...new Set((Array.isArray(lista) ? lista : []).filter((id) => ID_VALIDO.test(id)))].slice(0, 6);
//#endregion
//#region src/utils/fichaDublagem.js
var CAMPOS = [
	"estudio",
	"ano",
	"direcao",
	"traducao",
	"midia"
];
var LIMITES = {
	estudio: 120,
	ano: 20,
	direcao: 300,
	traducao: 300,
	midia: 300
};
var texto = (v, max) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
function limparVersao(v) {
	const saida = {};
	for (const c of CAMPOS) {
		const valor = texto(v?.[c], LIMITES[c]);
		if (valor) saida[c] = valor;
	}
	return saida;
}
var temConteudo = (v) => CAMPOS.some((c) => v[c]);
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
//#endregion
//#region src/utils/indiceCompacto.js
var CAMPOS_OPCIONAIS = [
	"personagem",
	"atorFoto",
	"poster",
	"ano",
	"estudio",
	"estudios",
	"temporadas",
	"observacao",
	"origem"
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
function compactarIndiceDublador(dados = {}) {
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
		obras[chave] = limpa;
	}
	return {
		obras,
		foto,
		mudou
	};
}
//#endregion
//#region src/utils/nomeDePessoa.js
var semAcento = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
var MARCADORES = /* @__PURE__ */ new Set([
	"a identificar",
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
	"original"
]);
function naoEhNomeDePessoa(nome) {
	const texto = semAcento(nome).replace(/[\s.,;:!?'"()[\]{}*/\\–—-]+/g, " ").trim();
	if (!texto) return true;
	if ((texto.match(/\p{L}/gu) || []).length < 2) return true;
	if (/^(s\d+\s*e\d+|ep\s*\d+|epis[oó]dio\s*\d+|\d+\s*x\s*\d+|temporada\s*\d+|\d+\s*temporada|parte\s*\d+)$/.test(texto)) return true;
	return MARCADORES.has(texto);
}
//#endregion
//#region src/utils/gravacoesDublagem.js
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
			observacao: textoDublagem(d?.observacao, 80),
			versoes: limparVersoesDoDublador(d?.versoes),
			origem: origemValida(d?.origem)
		};
	}).filter((d) => d.nome && !naoEhNomeDePessoa(d.nome)).slice(0, 10);
	if (limpa.length === 1) limpa[0].temporadas = [];
	return limpa;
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
	const versoesObra = normalizarFicha(extras.ficha).versoes.length ? normalizarFicha(extras.ficha).versoes : normalizarFicha({ versoes: extras.versoesDaObra }).versoes;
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
	for (const { ator, lista, anteriores = [] } of entradas) {
		const atorId = idValidoDublagem(ator?.id);
		if (!atorId) continue;
		const limpa = limparListaDublagem(lista, tipo);
		if (!limpa.length && !anteriores.length) continue;
		const chaveIndice = chaveIndiceDublagem(chave, atorId);
		atores[String(atorId)] = limpa.length ? {
			lista: limpa,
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
				atorNome: String(nomeDoAtor(ator)).slice(0, 120),
				atorFoto: textoDublagem(ator.foto, 300),
				personagem: textoDublagem(ator.personagem, 200),
				...estudiosNoIndice(d),
				temporadas: d.temporadas,
				observacao: d.observacao,
				origem: d.origem,
				atualizadoEm: agora,
				...idsAnteriores.has(idIndice) ? {} : { adicionadoEm: agora }
			}, deleteField);
		}
		porAtor.set(atorId, {
			nome: String(ator.nome || "").slice(0, 120),
			obras: { [String(chave)]: limpa.length ? {
				...dadosObra,
				personagem: textoDublagem(ator.personagem, 200),
				lista: limpa,
				atualizadoEm: agora
			} : deleteField() }
		});
	}
	const gravacoes = [];
	const docObra = {
		chave: String(chave),
		atores
	};
	if (extras.fonte?.url) docObra.fonte = limparFonte({
		...extras.fonte,
		anoObra: extras.fonte.anoObra || obra?.ano
	}, agora);
	const fichaNova = normalizarFicha(extras.ficha);
	if (fichaNova.versoes.length) docObra.ficha = fichaNova;
	if (REVISOES.includes(extras.revisao)) docObra.revisao = {
		status: extras.revisao,
		em: agora
	};
	if (extras.autoImport?.status) docObra.autoImport = {
		status: String(extras.autoImport.status),
		pagina: textoDublagem(extras.autoImport.pagina, 300),
		em: agora
	};
	gravacoes.push([`dublagens/${chave}`, docObra]);
	for (const [id, dados] of porDublador) {
		const valor = { obras: dados.obras };
		if (dados.nome) Object.assign(valor, {
			id: /^\d+$/.test(String(id)) ? Number(id) : id,
			nome: dados.nome
		});
		if (dados.foto) valor.foto = dados.foto;
		gravacoes.push([`dubladores/${id}`, valor]);
	}
	for (const [id, dados] of porAtor) gravacoes.push([`atoresDublados/${id}`, {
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
//#endregion
//#region src/utils/youtube.js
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
//#endregion
//#region src/utils/indiceBusca.js
var MAX_ESTUDIOS = 2;
var MAX_TITULOS = 2;
var MAX_TITULO = 40;
var compactarFoto = (foto) => {
	const m = /^\/([A-Za-z0-9_-]+)\.jpg$/.exec(String(foto || ""));
	return m ? m[1] : foto || null;
};
var cortar = (texto, max) => {
	const t = String(texto || "").trim();
	return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};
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
	}
	return pessoas;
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
//#endregion
//#region src/utils/vozes.js
var PREFIXO = {
	filme: "f",
	serie: "s"
};
function chaveCurta(chave) {
	const [tipo, id] = String(chave || "").split(":");
	return PREFIXO[tipo] && /^\d+$/.test(id || "") ? `${PREFIXO[tipo]}${id}` : null;
}
function hashTexto(texto) {
	let h = 2166136261;
	for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619) >>> 0;
	return h;
}
//#endregion
//#region src/utils/creditosFicha.js
var chaveDeNome = (nome) => String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
var parteDoNome = (chave, partes) => partes > 1 ? hashTexto(chave) % partes : 0;
//#endregion
//#region src/utils/creditosFichaIndice.js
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
	const curta = chaveCurta(chave);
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
//#endregion
exports.MAXIMO_PARTE_CREDITOS = MAXIMO_PARTE_CREDITOS;
exports.aplicarFichaNoIndice = aplicarFichaNoIndice;
exports.compactarIndiceDublador = compactarIndiceDublador;
exports.creditosDaObra = creditosDaObra;
exports.dividirIndiceBusca = dividirIndiceBusca;
exports.entradaParaGravar = entradaParaGravar;
exports.idDoVideoYoutube = idDoVideoYoutube;
exports.idLocalDe = idLocalDe;
exports.idParteBusca = idParteBusca;
exports.idParteCreditos = idParteCreditos;
exports.idValidoDublagem = idValidoDublagem;
exports.limparNomeEstudio = limparNomeEstudio;
exports.montarGravacoesDublagem = montarGravacoesDublagem;
exports.montarIndiceBusca = montarIndiceBusca;
exports.normalizarFicha = normalizarFicha;
exports.pessoasDaFicha = pessoasDaFicha;
exports.slugEstudio = slugEstudio;
