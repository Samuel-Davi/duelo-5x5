const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("./base.js");

const HOJE = 20900; // o arquivo foi exportado neste dia, que ainda não acabou
const dia = (volta, mais = {}) => ({ volta, ...mais });
// O Firebase troca { 0: 5, 1: 2 } por [5, 2] ao exportar.
const taxa = (r, linha, coluna = "todas") => r.linhas.find((l) => l.id === linha).valores[coluna];

test("lê o que o Firebase exporta, com o nó sozinho ou dentro do banco", () => {
  const nó = { 20898: dia({ amigo: [3, 1] }) };
  assert.deepEqual(B.ler(JSON.stringify(nó)), nó);
  assert.deepEqual(B.ler(JSON.stringify({ medida: nó, outra: { x: 1 } })), nó);
  for (const ruim of ["", "null", "{}", "[]", "7", '{"usuarios":{"a":1}}', "não é json"]) assert.throws(() => B.ler(ruim), /medida/, ruim);
});

test("a volta compara quem voltou com quem chegou naquele dia, sem o dia que não acabou", () => {
  const dados = {
    20897: dia({ amigo: [100], direto: [100] }),
    20898: dia({ amigo: [60, 30], direto: [0, 10] }),
    20899: dia({ amigo: [500, 12] }),
    20900: dia({ amigo: [9, 400] }),
  };
  const r = B.resumo(dados, HOJE);
  // Chegaram de 20897 a 20899. Quem chegou em 20899 ainda não teve um dia seguinte completo.
  assert.equal(r.chegaram.todas, 760);
  assert.deepEqual([r.chegaram.amigo, r.chegaram.direto, r.chegaram.divulgacao], [660, 100, 0]);
  assert.deepEqual([taxa(r, "d1").parte, taxa(r, "d1").total], [52, 260]);
  assert.equal(taxa(r, "d1").taxa, 0.2);
  assert.deepEqual([taxa(r, "d1", "amigo").parte, taxa(r, "d1", "amigo").total], [42, 160]);
  assert.equal(taxa(r, "d7").motivo, "cedo");
  assert.equal(taxa(r, "d1", "divulgacao").motivo, "ninguem");
});

test("abaixo de 50 chegadas não mostra porcentagem", () => {
  const r = (n) => taxa(B.resumo({ 20890: dia({ amigo: [n] }), 20891: dia({ amigo: { 1: 5 } }) }, HOJE), "d1");
  assert.equal(r(49).motivo, "poucos");
  assert.equal(r(50).taxa, 0.1);
});

test("a margem é a de 95%", () => {
  const r = B.resumo({ 20890: dia({ direto: [500] }), 20891: dia({ direto: { 1: 110 } }) }, HOJE);
  assert.equal(Math.round(taxa(r, "d1").margem * 1000), 36);
});

test("dia sem nenhum dado conta como zero voltas", () => {
  const r = B.resumo({ 20890: dia({ direto: [80] }), 20897: dia({ direto: { 7: 4 } }) }, HOJE);
  assert.equal(taxa(r, "d1").taxa, 0);
  assert.equal(taxa(r, "d7").taxa, 0.05);
});

test("primeira partida: começou e terminou, de quem chegou", () => {
  const r = B.resumo({ 20890: dia({ amigo: [100] }, { primeira: { amigo: { comecou: 80, terminou: 60 } } }), 20900: dia({}, { primeira: { amigo: { terminou: 9 } } }) }, HOJE);
  assert.equal(taxa(r, "comecou").taxa, 0.8);
  assert.equal(taxa(r, "terminou").taxa, 0.6);
});

test("o período corta pela chegada, e a volta pode ser depois", () => {
  const dados = { 20800: dia({ direto: [100] }), 20892: dia({ direto: [100] }), 20893: dia({ direto: { 1: 50 } }), 20801: dia({ direto: { 1: 10 } }) };
  assert.equal(taxa(B.resumo(dados, HOJE), "d1").taxa, 0.3);
  assert.equal(taxa(B.resumo(dados, HOJE, 30), "d1").taxa, 0.5);
  assert.equal(B.resumo(dados, HOJE, 30).chegaram.todas, 100);
});

test("partidas por tipo, das mais jogadas às menos, e os dias do mais novo ao mais velho", () => {
  const r = B.resumo({ 20898: { ativos: 5, volta: { amigo: [2] }, partidas: { pc: 3, dia: 9 } }, 20899: { ativos: 8, partidas: { pc: 4 } }, 20900: { ativos: 1, partidas: { pc: 90 } } }, HOJE);
  assert.deepEqual(r.partidas.slice(0, 2).map((p) => [p.id, p.n]), [["dia", 9], ["pc", 7]]);
  assert.equal(r.partidas.length, 7);
  assert.deepEqual(r.dias.map((d) => [d.dia, d.chegaram, d.ativos, d.partidas]), [[20899, 0, 8, 4], [20898, 2, 5, 12]]);
  assert.equal(r.ultimo, 20899);
});

test("avisa quando os números não fecham ou dão um salto", () => {
  const avisos = (d) => B.resumo(d, HOJE).avisos.join("\n");
  assert.equal(avisos({ 20890: dia({ amigo: [10] }), 20891: dia({ amigo: [12, 3] }) }), "");
  assert.equal(avisos({ 20890: dia({ amigo: [1] }), 20891: dia({ amigo: { 1: 2 } }) }), "", "uma chegada que se perdeu na rede não é fraude");
  assert.match(avisos({ 20890: dia({ amigo: [10] }), 20891: dia({ amigo: { 1: 21 } }) }), /mais voltas do que chegadas/);
  assert.match(avisos({ 20890: dia({ amigo: [10] }, { primeira: { amigo: { terminou: 21 } } }) }), /mais primeiras partidas do que chegadas/);
  const calmos = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [20880 + n, dia({ direto: [20] })]));
  assert.match(avisos({ ...calmos, 20888: dia({ direto: [400] }) }), /salto/);
  assert.equal(avisos({ ...calmos, 20888: dia({ direto: [45] }) }), "");
});

test("número estragado vira zero", () => {
  const r = B.resumo({ 20890: { ativos: "x", volta: { amigo: [null, -3], xis: [900] }, partidas: null }, abc: { ativos: 9 } }, HOJE);
  assert.equal(r.chegaram.todas, 0);
  assert.deepEqual(r.dias.map((d) => d.ativos), [0]);
});

test("a data por extenso é a do dia de Brasília", () => {
  assert.equal(B.data(require("../../dia.js").numero(Date.UTC(2027, 0, 4, 2, 30))), "03/01/2027");
});

test("o relatório não vai para o site", () => {
  assert.match(require("node:fs").readFileSync(require("node:path").join(__dirname, "../../_config.yml"), "utf8"), /- ferramentas\/medicao\//);
});
