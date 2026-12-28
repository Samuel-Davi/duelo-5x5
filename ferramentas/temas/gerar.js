// Gera temas.js (modo Maletas) cruzando a Wikidata (CC0) com as fichas da Wikipédia em inglês (só anos, clubes e jogos).
// O jogo não carrega nada desta pasta. Uso: BRUTO=/alguma/pasta node ferramentas/temas/gerar.js
const fs = require("node:fs"), path = require("node:path");
const R = require("../../regras.js"), F = require("./fontes.js");

// Companheiros de clube de cada craque: [id do tema, título, item da pessoa na Wikidata].
const CRAQUES = [
  ["messi", "Companheiros do Messi", "Q615"], ["cristiano", "Companheiros do Cristiano Ronaldo", "Q11571"], ["neymar", "Companheiros do Neymar", "Q142794"],
  ["ronaldinho", "Companheiros do Ronaldinho Gaúcho", "Q39444"], ["ronaldo", "Companheiros do Ronaldo Fenômeno", "Q529207"], ["rivaldo", "Companheiros do Rivaldo", "Q483577"],
  ["romario", "Companheiros do Romário", "Q178649"], ["robinho", "Companheiros do Robinho", "Q58441"], ["edmundo", "Companheiros do Edmundo", "Q445541"],
 ["cafu", "Companheiros do Cafu", "Q178683"], ["danialves", "Companheiros do Daniel Alves", "Q172720"],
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

// Passagens que estão erradas nas fontes: "pessoa clube ano de início".
const ERRADAS = new Set(["Q315043 Q8682 2011"]); // César Sánchez não voltou ao Real Madrid

// Como a Wikipédia em inglês chama cada clube do jogo nas fichas. A grafia varia ("Santos FC", "Santos F.C.", "Santos Futebol Clube"):
// compara sem acento, sem ponto e sem as palavras que só dizem que é um clube. Botafogo-SP, Barcelona B e parecidos não podem passar.
const NA_FICHA = {
  fla00: "flamengo", san00: "santos", cru00: "cruzeiro", int00: "internacional", pal00: "palmeiras", gre00: "gremio|gremio porto alegrense", cor00: "corinthians|corinthians paulista", sao00: "sao paulo",
  cam00: "atletico mineiro", flu00: "fluminense", vas00: "vasco da gama", bot00: "botafogo", rma00: "real madrid", mil00: "milan", mci00: "manchester city", liv00: "liverpool", psg00: "paris saint germain",
  bay00: "bayern munich", bar00: "barcelona", mun00: "manchester united", che00: "chelsea", inm00: "inter milan|internazionale milano", juv00: "juventus", ars00: "arsenal", atm00: "atletico madrid", bvb00: "borussia dortmund",
};
const simples = (s) => s.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toLowerCase().replace(/-/g, " ").replace(/\b(clube?|futebol|football|foot ball|futbol|regatas|esporte|sport|esportiva|sociedade|fc|cf|cr|ec|sc|se|ac|fr|fbpa|de|do|e)\b/g, " ").replace(/\s+/g, " ").trim();
const ehClube = (id, nome) => NA_FICHA[id].split("|").includes(simples(nome)) && !HOMONIMOS.test(nome);
const HOMONIMOS = /\((?!Rio de Janeiro|RJ)|^(Esporte Clube|FC|Sport Club) (Flamengo|Cruzeiro|São Paulo)$|^(Esporte Clube|FC) Internacional$|^Esporte Clube Corinthians$|^Botafogo (Sport Club|FC|Futebol Clube)$|^Liverpool Fútbol Club$|^Barcelona (Futebol Clube|SC|S\.C\.)$/;
const SELECAO_NA_FICHA = { brasil: "Brazil(ian)?", argentina: "Argentin(a|e)", italia: "Ital(y|ian)", espanha: "Spain", franca: "France", alemanha: "(West )?Germany", inglaterra: "England" };
const ano = (s) => (s && /^\d{4}/.test(s) ? Number(s.slice(0, 4)) : null);

// ---------- O filtro ----------
// Passagem: { c: clube, i: ano de entrada, f: ano de saída ou null (sem data), e: emprestado, j: jogos ou null }.
// Uma temporada são dois anos seguidos no clube (2020 e 2021 valem a temporada que começa em 2020), já com 18 anos.
// Quem está emprestado a outro time nesse ano não estava no clube.
const HOJE = 2026;
function temporadas(passagens, noClube, nasc, { abertaVale, paralelo = () => false }) {
  const fim = (x) => x.f ?? (abertaVale ? HOJE : x.i), anos = new Set();
  for (const x of passagens) if (noClube(x.c) && x.i && x.j !== 0) for (let a = x.i; a < fim(x); a++) {
    if (nasc && a - nasc < 18) continue;
    // A Wikidata não marca empréstimo: entre duas passagens ao mesmo tempo, a mais curta é a do empréstimo.
    const emprestimo = (y) => (abertaVale ? !x.e && y.e : y.f !== null && y.f - y.i < fim(x) - x.i);
    const fora = passagens.some((y) => !noClube(y.c) && !paralelo(y.c) && y.i && y.i <= a && emprestimo(y) && (y.f ?? y.i + 1) >= a + 1);
    if (!fora) anos.add(a);
  }
  return anos;
}
const cruzam = (a, b) => [...a].some((x) => b.has(x));

async function gerar() {
  const base = [...new Set([...R.clubes.values()].flatMap((c) => [...c.jogadores.values()].map(F.itemDe)).filter(Boolean))].sort(), passagens = new Map();
  for (const [i, l] of F.lotes(base, 150).entries()) {
    for (const x of await F.sparql(`passagens-${i}.json`, `SELECT ?p ?c ?i ?f ?j WHERE { VALUES ?p { ${F.itens(l)} } ?p p:P54 ?s. ?s ps:P54 ?c. MINUS { ?s wikibase:rank wikibase:DeprecatedRank }
      OPTIONAL { ?s pq:P580 ?i } OPTIONAL { ?s pq:P582 ?f } OPTIONAL { ?s pq:P1350 ?j } }`)) {
      // Zero jogos na Wikidata costuma ser falta de dado, não gente que não jogou: não conta contra.
      if (!ERRADAS.has(`${x.p} ${x.c} ${ano(x.i)}`)) passagens.set(x.p, [...(passagens.get(x.p) || []), { c: x.c, i: ano(x.i), f: ano(x.f), e: false, j: Number(x.j) || null }]);
    }
  }
  const times = [...new Set([...passagens.values()].flat().map((x) => x.c))].sort(), nomes = {};
  for (const [i, l] of F.lotes(times, 500).entries()) for (const x of await F.sparql(`times-${i}.json`, `SELECT ?c ?n WHERE { VALUES ?c { ${F.itens(l)} } ?c rdfs:label ?n FILTER(lang(?n) = "en") }`)) nomes[x.c] = x.n;
  // Seleção não tira ninguém do clube. Time B e base não são o clube, mas quem estava neles não estava no elenco principal.
  const selecao = (c) => /national/i.test(nomes[c] || "");
  const paralelo = (c) => /national| (B|C|II|U-?\d+|Youth|Academy|Reserves?)\b|Atl[eè]tic$|Castilla|Juvenil/i.test(nomes[c] || "");
  const de = (q) => passagens.get(q) || [];
  const aptos = [...new Set([...CRAQUES.map((c) => c[2]), ...[...R.clubes.values()].flatMap((c) => [...c.jogadores.values()].filter((j) => j.nota >= NOTA_MINIMA[j.vagas[0]]).map(F.itemDe))].filter(Boolean))].sort();
  const fichas = await F.fichas(aptos);

  const clubes = [...R.clubes.values()].map((c) => {
    const gente = [...c.jogadores.values()].map((j) => ({ s: c.id, j, q: F.itemDe(j) })).filter((x) => x.q), conta = {};
    for (const { q } of gente) for (const k of new Set(de(q).map((x) => x.c))) if (!paralelo(k)) conta[k] = (conta[k] || 0) + 1;
    return { id: c.id, gente, time: Object.entries(conta).sort((a, b) => b[1] - a[1])[0][0] };
  });
  const nasceu = new Map(clubes.flatMap((c) => c.gente.map((x) => [x.q, x.j.nasc])));

  // Só valem companheiros que as duas fontes confirmam, uma temporada inteira juntos.
  // Wikipédia: a ficha é mantida em dia, então passagem sem saída é de quem ainda está lá.
  // Wikidata: passagem sem saída não prova nada (o Cano ficou "no Vasco" para sempre), então só não pode desmentir.
  const guardadas = new Map(), lembrar = (k, f) => { if (!guardadas.has(k)) guardadas.set(k, f()); return guardadas.get(k); };
  const naFicha = (q, c) => lembrar(`f ${q} ${c.id}`, () => (fichas[q] && fichas[q].clubes.length ? temporadas(fichas[q].clubes, (n) => ehClube(c.id, n), nasceu.get(q), { abertaVale: true }) : null));
  const naWikidata = (q, c) => lembrar(`w ${q} ${c.id}`, () => {
    const p = de(q), la = p.filter((x) => x.c === c.time);
    return { anos: temporadas(p, (k) => k === c.time, nasceu.get(q), { abertaVale: false, paralelo: selecao }), completa: la.length > 0 && la.every((x) => x.i && x.f) };
  });
  const motivos = {};
  function juntos(p, q, c) {
    const fp = naFicha(p, c), fq = naFicha(q, c), wp = naWikidata(p, c), wq = naWikidata(q, c), naW = cruzam(wp.anos, wq.anos);
    const diz = (m, r) => { motivos[m] = motivos[m] || []; motivos[m].push([p, q, c.id]); return r; };
    if (!fp || !fq) return naW ? diz("só Wikidata, sem ficha: fica de fora", false) : false;
    if (!cruzam(fp, fq)) return naW ? diz("ficha desmente a Wikidata: fica de fora", false) : false;
    if (naW) return diz("as duas confirmam", true);
    // Com as datas dos dois completas na Wikidata, a discordância derruba.
    return wp.completa && wq.completa ? diz("Wikidata desmente a ficha: fica de fora", false) : diz("ficha confirma, Wikidata sem data", true);
  }
  // Seleção: está na lista da Wikidata e a ficha mostra pelo menos um jogo pela principal.
  const jogouPela = (q, id, time) => de(q).some((y) => y.c === time) && Boolean(fichas[q]) && fichas[q].selecoes.some((y) => new RegExp(`^${SELECAO_NA_FICHA[id]} (men's )?national (football|soccer) +team$`, "i").test(y.c) && y.j !== 0);

  const faltou = [];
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
    if (falta.length) faltou.push(`${titulo}: gente de menos em ${falta.map(([v]) => v).join(", ")}. Tire o tema ou mude a nota mínima.`);
    console.log(titulo, Object.keys(TETO).map((v) => [...ficam].filter((x) => x.j.vagas.includes(v)).length).join("/"));
    return `  { id: ${JSON.stringify(id)}, titulo: ${JSON.stringify(titulo)}, quem: {\n${Object.entries(por).map(([s, l]) => `    ${s}: ${JSON.stringify(l.sort((a, b) => a.localeCompare(b, "pt")).join(", "))},`).join("\n")}\n  } },`;
  }
  const temas = [
    ...CRAQUES.map(([id, titulo, q]) => montar(id, titulo, (x, c) => x.q !== q && c.gente.some((y) => y.q === q) && juntos(q, x.q, c))),
    ...SELECOES.map(([id, titulo, time]) => montar(id, titulo, (x) => jogouPela(x.q, id, time))),
  ];
  for (const [m, l] of Object.entries(motivos)) console.log(`${l.length} pares: ${m}`);
  F.guardar("motivos.json", motivos);
  if (faltou.length) throw new Error(faltou.join("\n"));
  fs.writeFileSync(path.join(__dirname, "../../temas.js"), `// Temas do modo Maletas: quem entra em cada um, pelo clube de clubes.js cuja camisa e nota valem.
// Companheiros: uma temporada inteira no mesmo clube, sem empréstimo, confirmada pelas datas da Wikidata e da Wikipédia. Para mudar, veja ferramentas/temas/LEIA.md.
const TEMAS = [
${temas.join("\n")}
];

if (typeof module !== "undefined") module.exports = { TEMAS };
`);
}

module.exports = { NOTA_MINIMA, CRAQUES, ehClube, temporadas };
if (require.main === module) gerar().catch((e) => { console.error(e.message); process.exitCode = 1; });
