const test = require("node:test"), assert = require("node:assert/strict");
const { lerFicha } = require("./fontes.js"), { ehClube, temporadas } = require("./gerar.js");

test("ficha: anos, clubes, empréstimo e jogos, nos dois jeitos de escrever", () => {
  const f = lerFicha(`{{Infobox football biography
| years1 = 2015–2019
| clubs1 = [[C.F. Pachuca|Pachuca]]
| caps1 = 25<!-- só liga -->
| years2 = 2016–2017 | clubs2 = → [[Club León|León]] (loan) | caps2 = 43
| years3 = 2022– | clubs3 = [[Fluminense FC|Fluminense]] | caps3 = 1,172
| nationalyears1 = 2009–2010 | nationalteam1 = [[Brazil national under-17 football team|Brazil U17]] | nationalcaps1 = 3
}}`);
  assert.deepEqual(f.clubes, [{ c: "C.F. Pachuca", i: 2015, f: 2019, e: false, j: 25 }, { c: "Club León", i: 2016, f: 2017, e: true, j: 43 }, { c: "Fluminense FC", i: 2022, f: null, e: false, j: 1172 }]);
  assert.equal(f.selecoes[0].c, "Brazil national under-17 football team");
});
test("nome do clube: várias grafias valem, homônimos não", () => {
  for (const [id, n] of [["fla00", "Clube de Regatas Flamengo"], ["rma00", "Real Madrid Club de Fútbol"], ["mun00", "Manchester United FC"], ["cor00", "S.C. Corinthians Paulista"], ["inm00", "Internazionale Milano F.C."], ["psg00", "Paris Saint Germain F.C."]]) assert.ok(ehClube(id, n), n);
  for (const [id, n] of [["bar00", "FC Barcelona Atlètic"], ["rma00", "Real Madrid Castilla"], ["bot00", "Botafogo FC (SP)"], ["bot00", "Botafogo Futebol Clube (SP)"], ["fla00", "Esporte Clube Flamengo"], ["bay00", "FC Bayern Munich II"], ["san00", "Santos Laguna"], ["int00", "Inter Milan"]]) assert.ok(!ehClube(id, n), n);
});
test("temporadas: passagem aberta, empréstimo, menor de idade e zero jogos", () => {
  const p = (c, i, f, mais) => ({ c, i, f, e: false, j: null, ...mais }), no = (c) => c === "X", l = (s) => [...s];
  const ficha = { abertaVale: true }, wikidata = { abertaVale: false };
  assert.deepEqual(l(temporadas([p("X", 2023, null)], no, 1990, ficha)), [2023, 2024, 2025]);
  // O caso do Cano: sem data de saída na Wikidata, não vale nenhuma.
  assert.deepEqual(l(temporadas([p("X", 2019, null)], no, 1988, wikidata)), []);
  assert.deepEqual(l(temporadas([p("X", 2018, 2022), p("Y", 2019, 2020, { e: true })], no, 1990, ficha)), [2018, 2020, 2021]);
  // Sem marca de empréstimo, a passagem mais curta é a do empréstimo.
  assert.deepEqual(l(temporadas([p("X", 2018, 2022), p("Y", 2019, 2020)], no, 1990, wikidata)), [2018, 2020, 2021]);
  assert.deepEqual(l(temporadas([p("Y", 2018, 2022), p("X", 2019, 2020)], no, 1990, wikidata)), [2019]);
  assert.deepEqual(l(temporadas([p("X", 2010, 2014)], no, 1994, ficha)), [2012, 2013]);
  assert.deepEqual(l(temporadas([p("X", 2010, 2014, { j: 0 })], no, 1980, ficha)), []);
});
