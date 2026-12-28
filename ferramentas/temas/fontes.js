// Busca e guarda o que gerar.js e fama.js usam. Nada daqui vai para o jogo.
//   passagens: clubes de cada pessoa na Wikidata (CC0);
//   fichas: anos, clubes, empréstimos e jogos do quadro da Wikipédia em inglês (só os fatos, nenhum texto);
//   visitas: visitas de 60 dias na Wikipédia em português.
// O que já veio fica em BRUTO e não é pedido de novo. Uso: BRUTO=/alguma/pasta node ferramentas/temas/fontes.js (adianta só as fichas; gerar.js e fama.js pedem o que faltar)
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const R = require("../../regras.js"), PESSOAS = require("../corpo/pessoas.json");
const BRUTO = process.env.BRUTO || path.join(os.tmpdir(), "temas-brutos");
const CABECALHOS = { "User-Agent": "coleta-de-fatos-abertos/1.0 (script de uso unico)" };
const pausa = (ms) => new Promise((f) => setTimeout(f, ms));
const lotes = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
const itens = (l) => l.map((q) => "wd:" + q).join(" ");
const lerJson = (nome, padrao) => { const f = path.join(BRUTO, nome); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : padrao; };
const guardar = (nome, x) => { fs.mkdirSync(BRUTO, { recursive: true }); fs.writeFileSync(path.join(BRUTO, nome), JSON.stringify(x)); };

// Um pedido por vez, no máximo 9 por minuto: é o limite da Wikimedia para quem não se identifica. Se pedirem para esperar, espera.
let ultimo = 0;
async function pedir(url, opcoes = {}) {
  for (let vez = 0; vez < 6; vez++) {
    await pausa(Math.max(0, ultimo + 6700 - Date.now()));
    ultimo = Date.now();
    const r = await fetch(url, { ...opcoes, headers: CABECALHOS, signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (r && r.ok) return r.json();
    if (r && r.status < 500 && r.status !== 429) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    await pausa((Number(r && r.headers.get("retry-after")) || 15 * (vez + 1)) * 1000);
  }
  throw new Error("Sem resposta. Rode de novo mais tarde: o que já veio está guardado.");
}
async function sparql(nome, query) {
  const antes = lerJson(nome);
  if (antes) return antes;
  const linhas = (await pedir("https://query.wikidata.org/sparql", { method: "POST", body: new URLSearchParams({ query, format: "json" }) }))
    .results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace(/^.*\/entity\//, "")])));
  guardar(nome, linhas);
  return linhas;
}
// Título da página de cada pessoa em uma Wikipédia.
async function titulos(ids, lingua) {
  const t = {};
  for (const [i, l] of lotes(ids, 400).entries()) for (const x of await sparql(`titulos-${lingua}-${i}-${ids.length}.json`,
    `SELECT ?p ?t WHERE { VALUES ?p { ${itens(l)} } ?a schema:about ?p; schema:isPartOf <https://${lingua}.wikipedia.org/>; schema:name ?t }`)) t[x.p] = x.t;
  return t;
}
const api = (lingua, x) => pedir(`https://${lingua}.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", maxlag: "5", ...x })}`);
// Os nomes voltam corrigidos ("Fulano_de_Tal" vira "Fulano de Tal") ou redirecionados: refaz o caminho.
const caminho = (q) => { const m = new Map([...(q.normalized || []), ...(q.redirects || [])].map((x) => [x.from, x.to])); return (t) => { for (let i = 0; i < 4 && m.has(t); i++) t = m.get(t); return t; }; };

// "| years5 = 2018–2022 | clubs5 = → [[FC Barcelona|Barcelona]] (loan) | caps5 = 76" vira { c: "FC Barcelona", i: 2018, f: 2022, e: empréstimo, j: 76 }. Sem saída, `f` é null.
function lerFicha(texto) {
  const limpo = texto.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, ""), campos = {};
  for (const m of limpo.matchAll(/\|\s*(years|clubs|caps|national_?years|national_?team|national_?caps)(\d+)\s*=[ \t]*((?:\[\[[^\]]*\]\]|\{\{[^}]*\}\}|[^|\n])*)/g)) campos[m[1].replace("_", "") + m[2]] = m[3].trim();
  const linha = (anos, time, jogos) => {
    const a = /(\d{4})(?:\s*(–|-|—|&ndash;|\{\{ndash\}\}|\{\{en dash\}\})\s*(\d{4})?)?/.exec(anos || ""), alvo = /\[\[([^\]|#]+)/.exec(time || "");
    if (!a || !(alvo || (time || "").trim())) return null;
    const j = /\d+/.exec((jogos || "").replace(/,/g, ""));
    return { c: (alvo ? alvo[1] : time).replace(/_/g, " ").trim(), i: +a[1], f: a[3] ? +a[3] : a[2] ? null : +a[1], e: /→|loan/i.test(time), j: j ? +j[0] : null };
  };
  const lista = (y, c, n) => Array.from({ length: 40 }, (_, k) => k + 1).map((k) => linha(campos[y + k], campos[c + k], campos[n + k])).filter(Boolean);
  return { clubes: lista("years", "clubs", "caps"), selecoes: lista("nationalyears", "nationalteam", "nationalcaps") };
}
async function fichas(ids) {
  const feitas = lerJson("fichas.json", {}), faltam = ids.filter((q) => !(q in feitas));
  if (!faltam.length) return feitas;
  const t = await titulos(faltam, "en");
  for (const q of faltam) if (!t[q]) feitas[q] = null;
  const fila = lotes(faltam.filter((q) => t[q]), 50);
  for (const [i, l] of fila.entries()) {
    const { query } = await api("en", { prop: "revisions", rvprop: "content", rvslots: "main", rvsection: "0", titles: l.map((q) => t[q]).join("|") });
    const certo = caminho(query), por = new Map(query.pages.map((p) => [p.title, p.revisions && p.revisions[0].slots.main.content]));
    for (const q of l) { const w = por.get(certo(t[q])); feitas[q] = w ? lerFicha(w) : null; }
    guardar("fichas.json", feitas);
    console.log(`fichas ${i + 1}/${fila.length}`);
  }
  return feitas;
}
// Total de 60 dias. A resposta vem aos pedaços: segue o `continue` até acabar.
async function visitas(ids) {
  const feitas = lerJson("visitas.json", {}), faltam = ids.filter((q) => !(q in feitas));
  if (!faltam.length) return feitas;
  const t = await titulos(faltam, "pt");
  for (const q of faltam) if (!t[q]) feitas[q] = 0;
  const fila = lotes(faltam.filter((q) => t[q]), 50);
  for (const [i, l] of fila.entries()) {
    let mais = {}, soma = new Map(), certo;
    do {
      const r = await api("pt", { prop: "pageviews", pvipdays: "60", titles: l.map((q) => t[q]).join("|"), ...mais });
      certo = caminho(r.query);
      for (const p of r.query.pages) if (p.pageviews) soma.set(p.title, Object.values(p.pageviews).reduce((a, b) => a + (b || 0), 0));
      mais = r.continue;
    } while (mais);
    for (const q of l) feitas[q] = soma.get(certo(t[q])) || 0;
    guardar("visitas.json", feitas);
    console.log(`visitas ${i + 1}/${fila.length}`);
  }
  return feitas;
}

const itemDe = (j) => (PESSOAS[j.de.s] || {})[j.de.n];
module.exports = { guardar, sparql, fichas, visitas, lerFicha, lotes, itens, itemDe };
if (require.main === module) {
  // Quem pode entrar em algum tema: os de nota boa, mais os próprios craques.
  const { NOTA_MINIMA, CRAQUES } = require("./gerar.js");
  const ids = [...CRAQUES.map((c) => c[2]), ...[...R.clubes.values()].flatMap((c) => [...c.jogadores.values()].filter((j) => j.nota >= NOTA_MINIMA[j.vagas[0]]).map(itemDe))];
  fichas([...new Set(ids.filter(Boolean))].sort()).then((x) => console.log("pronto:", Object.keys(x).length), (e) => { console.error(e.message); process.exitCode = 1; });
}
