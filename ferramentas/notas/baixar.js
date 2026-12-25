// Baixa os fatos da Wikidata (CC0) e grava fatos.json. O jogo não carrega nada daqui.
// Uso: node ferramentas/notas/baixar.js   (repita até aparecer "pronto"; o que já veio fica guardado)
// BRUTO=<pasta> escolhe onde guardar as respostas brutas.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const R = require("../../regras.js");

// QID fixo, conferido pelo título na Wikipédia em português. Busca por nome de clube erra.
const CLUBES = {
  "Flamengo": ["Clube de Regatas do Flamengo", "Q17479"],
  "Santos": ["Santos Futebol Clube", "Q80955"],
  "Cruzeiro": ["Cruzeiro Esporte Clube", "Q188277"],
  "Internacional": ["Sport Club Internacional", null],
  "Palmeiras": ["Sociedade Esportiva Palmeiras", null],
  "Grêmio": ["Grêmio Foot-Ball Porto Alegrense", null],
  "Corinthians": ["Sport Club Corinthians Paulista", null],
  "Atlético-MG": ["Clube Atlético Mineiro", null],
  "São Paulo": ["São Paulo Futebol Clube", null],
  "Fluminense": ["Fluminense Football Club", null],
  "Real Madrid": ["Real Madrid Club de Fútbol", null],
  "Milan": ["Associazione Calcio Milan", "Q1543"],
  "Manchester City": ["Manchester City Football Club", null],
  "Liverpool": ["Liverpool Football Club", null],
  "PSG": ["Paris Saint-Germain Football Club", "Q483020"],
  "Bayern": ["FC Bayern München", null],
  "Barcelona": ["Futbol Club Barcelona", "Q7156"],
  "Manchester United": ["Manchester United Football Club", null],
};

const GOLEIRO = "Q201330";

// `lista`: [{ q, nomes: Set, posicoes: Set, passagens: [{ i, f, jogos }] }] de um clube.
function casar(nome, vagas, epoca, lista) {
  const chave = R.normalizar(nome);
  // Sem datas na passagem, o ano de nascimento tira treinadores e jogadores de outro século.
  const idadePossivel = (p) => !p.nasc || (epoca[1] - p.nasc >= 15 && epoca[0] - p.nasc <= 42);
  const naEpoca = lista.filter(idadePossivel).filter((p) => p.passagens.some((x) => (!x.i || x.i <= epoca[1]) && x.f >= epoca[0]));
  let achados = naEpoca.filter((p) => p.nomes.has(chave));
  if (!achados.length) achados = naEpoca.filter((p) => [...p.nomes].some((n) => chave.split(" ").every((w) => n.split(" ").includes(w))));
  if (!achados.length) return { motivo: "não achado" };
  if (achados.length > 1) return { motivo: "ambíguo" };
  const p = achados[0];
  if (p.posicoes.size && p.posicoes.has(GOLEIRO) !== (vagas[0] === "GOL")) return { motivo: "posição incompatível" };
  return { p, exato: p.nomes.has(chave) };
}

// `itens`: [{ nome, r }] de um sorteio. "Marinho" não pode virar o David Luiz Moreira Marinho do mesmo elenco.
function tirarTomados(itens) {
  const tomados = new Set(itens.filter((x) => x.r.exato).map((x) => x.r.p.q));
  return itens.map((x) => (x.r.p && !x.r.exato && tomados.has(x.r.p.q) ? { nome: x.nome, r: { motivo: "outro nome do sorteio" } } : x));
}

module.exports = { CLUBES, casar, tirarTomados };

// ---------- Rede ----------
const BRUTO = process.env.BRUTO || path.join(os.tmpdir(), "fatos-brutos");
const CABECALHOS = { "User-Agent": "coleta-de-fatos-abertos/1.0 (script de uso unico)", "Accept": "application/json" };
const PRAZO = Date.now() + 50000;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
class Continua extends Error {}

async function pedir(arquivo, url) {
  const destino = path.join(BRUTO, arquivo);
  if (fs.existsSync(destino)) return JSON.parse(fs.readFileSync(destino, "utf8"));
  for (;;) {
    if (Date.now() > PRAZO) throw new Continua("tempo do comando");
    const r = await fetch(url, { headers: CABECALHOS, signal: AbortSignal.timeout(60000) });
    await pausa(1000);
    if (r.ok) {
      const texto = await r.text();
      const dados = JSON.parse(texto);
      if (dados.error) throw new Error(`${arquivo}: ${dados.error.code}`);
      fs.writeFileSync(destino, texto);
      return dados;
    }
    if (r.status !== 429 && r.status !== 503) throw new Error(`${arquivo}: HTTP ${r.status}`);
    const espera = (Number(r.headers.get("retry-after")) || 10) * 1000;
    console.log("servidor pediu espera de", espera / 1000, "s");
    if (Date.now() + espera > PRAZO) throw new Continua("Retry-After");
    await pausa(espera);
  }
}

const sparql = async (arquivo, q) =>
  (await pedir(arquivo, "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q)))
    .results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
const qid = (url) => url.split("/").pop();
const arquivoDe = (clube) => R.normalizar(clube).replace(/ /g, "-");

async function baixar() {
  fs.mkdirSync(BRUTO, { recursive: true });

  // 1. Confere (ou descobre) o QID de cada clube.
  const titulos = Object.values(CLUBES).map(([t]) => `"${t}"@pt`).join(" ");
  const linhas = await sparql("clubes.json", `SELECT ?t ?c WHERE { VALUES ?t { ${titulos} } ?a schema:name ?t; schema:isPartOf <https://pt.wikipedia.org/>; schema:about ?c. }`);
  const achados = Object.fromEntries(linhas.map((x) => [x.t, qid(x.c)]));
  const ids = {};
  for (const [clube, [titulo, fixo]] of Object.entries(CLUBES)) {
    if (!achados[titulo] && !fixo) throw new Error(`sem QID para ${clube} (${titulo})`);
    if (fixo && achados[titulo] && fixo !== achados[titulo]) throw new Error(`QID de ${clube} mudou: ${fixo} != ${achados[titulo]}`);
    ids[clube] = fixo || achados[titulo];
  }

  // 2. Uma consulta por clube.
  const porClube = {};
  for (const clube of new Set([...R.sorteios.values()].map((s) => s.clube))) {
    const dados = await sparql(`clube-${arquivoDe(clube)}.json`, `SELECT ?p ?s ?ini ?fim ?jogos (MIN(YEAR(?n)) AS ?nasc)
      (GROUP_CONCAT(DISTINCT ?nome; separator="|") AS ?nomes) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?pos), "entity/"); separator="|") AS ?posicoes)
      WHERE { ?p p:P54 ?s. ?s ps:P54 wd:${ids[clube]}.
        OPTIONAL { ?s pq:P580 ?ini } OPTIONAL { ?s pq:P582 ?fim } OPTIONAL { ?s pq:P1350 ?jogos } OPTIONAL { ?p wdt:P413 ?pos } OPTIONAL { ?p wdt:P569 ?n }
        ?p rdfs:label|skos:altLabel|wdt:P1449 ?nome. FILTER(lang(?nome) IN ("mul", "en", "pt", "pt-br", "es", "it", "fr"))
        FILTER(!BOUND(?fim) || YEAR(?fim) >= 2002) }
      GROUP BY ?p ?s ?ini ?fim ?jogos`);
    const pessoas = new Map();
    for (const x of dados) {
      const p = pessoas.get(x.p) || { q: qid(x.p), nomes: new Set(), posicoes: new Set(), passagens: new Map() };
      if (x.nasc) p.nasc = Number(x.nasc);
      for (const n of x.nomes.split("|")) if (R.normalizar(n)) p.nomes.add(R.normalizar(n));
      for (const q of (x.posicoes || "").split("|")) if (q) p.posicoes.add(q);
      p.passagens.set(x.s + x.ini + x.fim + x.jogos, { i: Number((x.ini || "0").slice(0, 4)), f: Number((x.fim || "9999").slice(0, 4)), jogos: x.jogos === undefined ? null : Number(x.jogos) });
      pessoas.set(x.p, p);
    }
    porClube[clube] = [...pessoas.values()].map((p) => ({ ...p, passagens: [...p.passagens.values()] }));
    console.log(clube, porClube[clube].length, "pessoas");
  }

  // 3. Casa os nomes.
  const fatos = {}, faltam = [], motivos = {}, parciais = [];
  for (const s of R.sorteios.values()) {
    const itens = [...s.jogadores.values()].map((j) => ({ nome: j.nome, r: casar(j.nome, j.vagas, s.epoca, porClube[s.clube]) }));
    for (const { nome, r } of tirarTomados(itens)) {
      const chave = `${s.id}|${nome}`;
      if (!r.p) { faltam.push(chave); motivos[chave] = r.motivo; continue; }
      const comJogos = r.p.passagens.filter((x) => x.jogos !== null);
      fatos[chave] = { q: r.p.q, linguas: null, jogos: comJogos.length ? comJogos.reduce((t, x) => t + x.jogos, 0) : null, posicoes: [...r.p.posicoes].sort() };
      if (!r.exato) parciais.push(`${chave} -> ${r.p.q} (${[...r.p.nomes][0]})`);
    }
  }

  // 4. Em quantas línguas há artigo na Wikipédia (os outros projetos ficam fora).
  const todos = [...new Set(Object.values(fatos).map((f) => f.q))].sort((a, b) => a.slice(1) - b.slice(1));
  const linguas = {};
  const FORA = /^(commons|species|meta|wikidata|sources|mediawiki|incubator|outreach|wikimania|foundation)wiki$/;
  for (let i = 0; i < todos.length; i += 50) {
    const lote = todos.slice(i, i + 50).join("|");
    const dados = await pedir(`sitelinks-${createHash("sha1").update(lote).digest("hex").slice(0, 12)}.json`, `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&ids=${lote}`);
    for (const [q, e] of Object.entries(dados.entities)) linguas[q] = Object.keys(e.sitelinks || {}).filter((w) => w.endsWith("wiki") && !FORA.test(w)).length;
  }
  for (const f of Object.values(fatos)) {
    if (linguas[f.q] === undefined) throw new Error(`sem línguas para ${f.q}`);
    f.linguas = linguas[f.q];
  }

  const corpo = Object.entries(fatos).map(([k, f]) => `    ${JSON.stringify(k)}: ${JSON.stringify(f)}`).join(",\n");
  const em = fs.statSync(path.join(BRUTO, "clubes.json")).mtime.toISOString().slice(0, 10);
  fs.writeFileSync(path.join(__dirname, "fatos.json"), `{\n  "em": "${em}",\n  "fatos": {\n${corpo}\n  },\n  "faltam": ${JSON.stringify(faltam)}\n}\n`);
  fs.writeFileSync(path.join(BRUTO, "conferir.json"), JSON.stringify({ motivos, parciais }, null, 1));
  const total = Object.keys(fatos).length + faltam.length;
  console.log("pronto:", Object.keys(fatos).length, "de", total, `(${(100 * Object.keys(fatos).length / total).toFixed(1)}%)`);
}

if (require.main === module) {
  baixar().catch((e) => {
    console.log(e instanceof Continua ? `interrompido (${e.message}): rode de novo` : String(e));
    process.exitCode = 1;
  });
}
