// Gera corpo.js (altura e ano de nascimento) a partir da Wikidata (CC0). O jogo não carrega nada desta pasta.
// Uso: node ferramentas/corpo/gerar.js
const fs = require("node:fs");
const path = require("node:path");
const { SORTEIOS } = require("../../dados.js"), { CLUBES } = require("../../clubes.js");
const PESSOAS = require("./pessoas.json"), CORRECOES = require("./correcoes.json");

const LOTE = 250;
const nomesDe = (s) => Object.values(s.jogadores).flatMap((l) => l.split(", ")).map((t) => /^(.+) \d\d(?:\+\d)?(?:\/[A-Z]{3})*$/.exec(t)[1]);

async function consultar(qs) {
  const query = `SELECT ?p ?h ?n WHERE { VALUES ?p { ${qs.map((q) => "wd:" + q).join(" ")} }
    OPTIONAL { ?p p:P2048/psn:P2048/wikibase:quantityAmount ?h } OPTIONAL { ?p wdt:P569 ?n } }`;
  const r = await fetch("https://query.wikidata.org/sparql", { method: "POST", body: new URLSearchParams({ query, format: "json" }),
    headers: { "User-Agent": "coleta-de-fatos-abertos/1.0 (script de uso unico)" }, signal: AbortSignal.timeout(50000) });
  if (!r.ok) throw new Error(`Wikidata: HTTP ${r.status}. Espere um minuto e rode de novo.`);
  return (await r.json()).results.bindings;
}

async function gerar() {
  const ids = [...new Set(Object.values(PESSOAS).flatMap((p) => Object.values(p)).filter(Boolean))], fatos = {};
  for (let i = 0; i < ids.length; i += LOTE) {
    for (const x of await consultar(ids.slice(i, i + LOTE))) {
      const f = (fatos[x.p.value.split("/").pop()] ||= { altura: null, ano: null });
      const cm = x.h && Math.round(Number(x.h.value) * 100);
      if (cm >= 150 && cm <= 215) f.altura ??= cm;
      if (x.n && /^\d{4}/.test(x.n.value)) f.ano ??= Number(x.n.value.slice(0, 4));
    }
  }
  const sem = [];
  const linhas = [...SORTEIOS, ...CLUBES].map((s) => {
    const itens = nomesDe(s).map((nome) => {
      const q = PESSOAS[s.id]?.[nome], f = { ...(fatos[q] || {}), ...(CORRECOES[q] || {}) };
      if (!f.altura || !f.ano) sem.push(`${s.id}|${nome}`);
      return `${nome} ${f.altura || "?"} ${f.ano || "?"}`;
    });
    return `  ${s.id}: ${JSON.stringify(itens.join(", "))},`;
  });
  fs.writeFileSync(path.join(__dirname, "../../corpo.js"), `// Altura em centímetros e ano de nascimento, na ordem de dados.js e clubes.js. "?" é o que falta. Fonte: Wikidata (CC0).
// Para corrigir alguém, mude ferramentas/corpo/correcoes.json e rode ferramentas/corpo/gerar.js.
const CORPO = {
${linhas.join("\n")}
};

if (typeof module !== "undefined") module.exports = { CORPO };
`);
  console.log(`${ids.length} pessoas. Falta altura ou ano em ${sem.length}: ${sem.join("; ")}`);
}

gerar().catch((e) => { console.error(e.message); process.exitCode = 1; });
