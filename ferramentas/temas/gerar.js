// Gera temas.js (modo Maletas) a partir da Wikidata (CC0). O jogo não carrega nada desta pasta.
// Uso: BRUTO=/alguma/pasta node ferramentas/temas/gerar.js   (o que já veio fica guardado em BRUTO e não é pedido de novo)
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const R = require("../../regras.js"), PESSOAS = require("../corpo/pessoas.json");

// Companheiros de clube de cada craque: [id do tema, título, item da pessoa na Wikidata].
const CRAQUES = [
  ["messi", "Companheiros do Messi", "Q615"], ["cristiano", "Companheiros do Cristiano Ronaldo", "Q11571"], ["neymar", "Companheiros do Neymar", "Q142794"],
  ["ronaldinho", "Companheiros do Ronaldinho Gaúcho", "Q39444"], ["ronaldo", "Companheiros do Ronaldo Fenômeno", "Q529207"], ["rivaldo", "Companheiros do Rivaldo", "Q483577"],
  ["romario", "Companheiros do Romário", "Q178649"], ["robinho", "Companheiros do Robinho", "Q58441"], ["edmundo", "Companheiros do Edmundo", "Q445541"],
  ["marcelinho", "Companheiros do Marcelinho Carioca", "Q378101"], ["cafu", "Companheiros do Cafu", "Q178683"], ["danialves", "Companheiros do Daniel Alves", "Q172720"],
  ["torres", "Companheiros do Fernando Torres", "Q42731"], ["thiagosilva", "Companheiros do Thiago Silva", "Q210453"], ["casemiro", "Companheiros do Casemiro", "Q616664"],
  ["coutinho", "Companheiros do Philippe Coutinho", "Q311872"], ["zidane", "Companheiros do Zidane", "Q1835"], ["mbappe", "Companheiros do Mbappé", "Q21621995"],
  ["haaland", "Companheiros do Haaland", "Q28967995"], ["ibra", "Companheiros do Ibrahimović", "Q46896"], ["lewa", "Companheiros do Lewandowski", "Q151269"],
  ["henry", "Companheiros do Henry", "Q45901"], ["etoo", "Companheiros do Eto'o", "Q1255625"], ["beckham", "Companheiros do Beckham", "Q10520"],
  ["rooney", "Companheiros do Rooney", "Q266613"], ["ramos", "Companheiros do Sergio Ramos", "Q483309"], ["buffon", "Companheiros do Buffon", "Q68060"],
  ["pirlo", "Companheiros do Pirlo", "Q43926"], ["robben", "Companheiros do Robben", "Q43913"], ["debruyne", "Companheiros do De Bruyne", "Q357984"],
];
const SELECOES = [
  ["brasil", "Jogaram pela Seleção Brasileira", "Q83459"], ["argentina", "Jogaram pela Argentina", "Q79800"], ["italia", "Jogaram pela Itália", "Q676899"],
  ["espanha", "Jogaram pela Espanha", "Q42267"], ["franca", "Jogaram pela França", "Q47774"], ["alemanha", "Jogaram pela Alemanha", "Q43310"], ["inglaterra", "Jogaram pela Inglaterra", "Q47762"],
];
// Só entra quem a pessoa tem chance de conhecer, e no máximo tantos por posição.
const NOTA_MINIMA = { GOL: 68, DEF: 74, MEI: 74, ATA: 74 }, TETO = { GOL: 16, DEF: 28, MEI: 36, ATA: 28 };

// Cinco maletas por vaga, e cada pessoa aparece uma vez só.
const MINIMO = { GOL: 5, DEF: 7, MEI: 12, ATA: 7 };

// Passagens que estão erradas na Wikidata: "pessoa clube ano de início".
const ERRADAS = new Set(["Q315043 Q8682 2011"]); // César Sánchez não voltou ao Real Madrid

const BRUTO = process.env.BRUTO || path.join(os.tmpdir(), "temas-brutos");
async function pedir(nome, query) {
  const arquivo = path.join(BRUTO, nome);
  if (fs.existsSync(arquivo)) return JSON.parse(fs.readFileSync(arquivo, "utf8"));
  const r = await fetch("https://query.wikidata.org/sparql", { method: "POST", body: new URLSearchParams({ query, format: "json" }),
    headers: { "User-Agent": "coleta-de-fatos-abertos/1.0 (script de uso unico)" }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Wikidata: HTTP ${r.status}. Espere um minuto e rode de novo.`);
  const linhas = (await r.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace(/^.*\/entity\//, "")])));
  fs.writeFileSync(arquivo, JSON.stringify(linhas));
  await new Promise((f) => setTimeout(f, 700));
  return linhas;
}
const lotes = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
const itens = (l) => l.map((q) => "wd:" + q).join(" ");
const ano = (s) => (s && /^\d{4}/.test(s) ? Number(s.slice(0, 4)) : null);

async function gerar() {
  fs.mkdirSync(BRUTO, { recursive: true });
  const todos = [...new Set(Object.values(PESSOAS).flatMap((p) => Object.values(p)).filter(Boolean))].sort(), passagens = new Map();
  for (const [i, l] of lotes(todos, 150).entries()) {
    for (const x of await pedir(`passagens-${i}.json`, `SELECT ?p ?c ?i ?f WHERE { VALUES ?p { ${itens(l)} } ?p p:P54 ?s. ?s ps:P54 ?c. MINUS { ?s wikibase:rank wikibase:DeprecatedRank }
      OPTIONAL { ?s pq:P580 ?i } OPTIONAL { ?s pq:P582 ?f } }`)) {
      if (!ERRADAS.has(`${x.p} ${x.c} ${ano(x.i)}`)) passagens.set(x.p, [...(passagens.get(x.p) || []), { c: x.c, i: ano(x.i), f: ano(x.f) }]);
    }
  }
  const times = [...new Set([...passagens.values()].flat().map((x) => x.c))].sort(), nomes = {};
  for (const [i, l] of lotes(times, 500).entries()) for (const x of await pedir(`times-${i}.json`, `SELECT ?c ?n WHERE { VALUES ?c { ${itens(l)} } ?c rdfs:label ?n FILTER(lang(?n) = "en") }`)) nomes[x.c] = x.n;
  // Seleção não tira ninguém do clube. Time B e base não são o clube, mas quem estava neles não estava no elenco principal.
  const selecao = (c) => /national/i.test(nomes[c] || "");
  const paralelo = (c) => /national| (B|C|II|U-?\d+|Youth|Academy|Reserves?)\b|Atl[eè]tic$|Castilla|Juvenil/i.test(nomes[c] || "");
  const de = (q) => passagens.get(q) || [];

  const clubes = [...R.clubes.values()].map((c) => {
    const gente = [...c.jogadores.values()].map((j) => ({ s: c.id, j, q: (PESSOAS[j.de.s] || {})[j.de.n] })).filter((x) => x.q), conta = {};
    for (const { q } of gente) for (const k of new Set(de(q).map((x) => x.c))) if (!paralelo(k)) conta[k] = (conta[k] || 0) + 1;
    return { gente, time: Object.entries(conta).sort((a, b) => b[1] - a[1])[0][0] };
  });

  // Uma temporada inteira juntos: os dois no clube, já profissionais, e nenhum emprestado a outro time nesse ano. Sem data, não entra.
  // A Wikidata às vezes conta os anos de base como passagem pelo clube: por isso os 18 anos.
  const nasceu = new Map(clubes.flatMap((c) => c.gente.map((x) => [x.q, x.j.nasc])));
  const noClube = (q, time, a) => nasceu.get(q) && a - nasceu.get(q) >= 18 && de(q).some((x) => x.c === time && x.i && x.i <= a && (x.f ? x.f >= a + 1 : x.i >= 2019))
    && !de(q).some((x) => x.c !== time && !selecao(x.c) && x.i && x.i <= a && (x.f || x.i + 1) >= a + 1);
  const juntos = (p, q, time) => Array.from({ length: 90 }, (_, k) => 1937 + k).some((a) => a < 2026 && noClube(p, time, a) && noClube(q, time, a));

  function montar(id, titulo, serve) {
    const quem = new Map();
    for (const c of clubes) for (const x of c.gente) if (x.j.nota >= NOTA_MINIMA[x.j.vagas[0]] && serve(x, c) && !(quem.get(x.q)?.j.forca >= x.j.forca)) quem.set(x.q, x);
    const ficam = new Set(), nomes = new Set();
    // Dois jogadores com o mesmo nome confundem: fica o de nota maior.
    const lista = [...quem.values()].sort((a, b) => b.j.nota - a.j.nota).filter((x) => { const n = R.normalizar(x.j.nome); return !nomes.has(n) && nomes.add(n); });
    for (const v of Object.keys(TETO)) lista.filter((x) => x.j.vagas.includes(v)).slice(0, TETO[v]).forEach((x) => ficam.add(x));
    const por = {};
    for (const x of ficam) (por[x.s] ||= []).push(x.j.nome);
    const falta = Object.entries(MINIMO).filter(([v, n]) => [...ficam].filter((x) => x.j.vagas.includes(v)).length < n);
    if (falta.length) throw new Error(`${titulo}: gente de menos em ${falta.map(([v]) => v).join(", ")}. Tire o tema ou mude a nota mínima.`);
    console.log(titulo, Object.keys(TETO).map((v) => [...ficam].filter((x) => x.j.vagas.includes(v)).length).join("/"));
    return `  { id: ${JSON.stringify(id)}, titulo: ${JSON.stringify(titulo)}, quem: {\n${Object.entries(por).map(([s, l]) => `    ${s}: ${JSON.stringify(l.sort((a, b) => a.localeCompare(b, "pt")).join(", "))},`).join("\n")}\n  } },`;
  }
  const temas = [
    ...CRAQUES.map(([id, titulo, q]) => montar(id, titulo, (x, c) => x.q !== q && c.gente.some((y) => y.q === q) && juntos(q, x.q, c.time))),
    ...SELECOES.map(([id, titulo, time]) => montar(id, titulo, (x) => de(x.q).some((y) => y.c === time))),
  ];
  fs.writeFileSync(path.join(__dirname, "../../temas.js"), `// Temas do modo Maletas: quem entra em cada um, pelo clube de clubes.js cuja camisa e nota valem.
// Companheiros: uma temporada inteira no mesmo clube, sem empréstimo, pelas datas da Wikidata (CC0). Para mudar, veja ferramentas/temas/LEIA.md.
const TEMAS = [
${temas.join("\n")}
];

if (typeof module !== "undefined") module.exports = { TEMAS };
`);
}

gerar().catch((e) => { console.error(e.message); process.exitCode = 1; });
