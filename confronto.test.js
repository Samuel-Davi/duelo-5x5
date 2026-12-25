const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const C = require("./confronto.js");
const { novoId, lerResposta } = require("./rede.js");

const s = R.sortear("BR", Math.random);
const EU = novoId(), BIA = novoId(), LEO = novoId();
const time = (nome, id, tempo = 50000) => ({ ...R.montarComputador(s.ids, "normal", Math.random), nome, id, tempo });
// Registro pronto, com o resultado escolhido.
const jogo = (rival, v, t, d = v.repeat(5)) => ({ duelo: novoId(), resposta: novoId(), papel: "a", rival, nome: rival === BIA ? "Bia" : "Leo", t, v, p: [[...d].filter((x) => x === "a").length, [...d].filter((x) => x === "b").length], d });

test("código do jogador vai e volta no link; link antigo continua valendo", () => {
  const a = time("Ana", EU), b = time("Bia", BIA);
  const d = R.decodificar(R.codificar({ ids: s.ids, reserva: s.reserva, a, b }));
  assert.equal(d.a.id, EU);
  assert.equal(d.b.id, BIA);
  const antigo = R.codificar({ ids: s.ids, reserva: s.reserva, a: { ...a, id: undefined } });
  assert.equal("id" in R.decodificar(antigo).a, false);
  assert.equal(lerResposta({ codigo: antigo }, R.codificar({ ids: s.ids, reserva: s.reserva, a, b })).b.id, BIA);
  assert.equal("id" in R.decodificar(R.codificar({ ids: s.ids, reserva: s.reserva, a: { ...a, id: "<b>x</b>" } })).a, false);
});
test("os dois lados do mesmo duelo contam o mesmo placar, espelhado", () => {
  const a = time("Ana", EU), b = time("Bia", BIA), duelo = novoId(), resposta = novoId();
  const [x] = C.incluir([], { duelo, resposta, papel: "a", eu: a, rival: b, meuId: EU, agora: 1 });
  const [y] = C.incluir([], { duelo, resposta, papel: "b", eu: b, rival: a, meuId: BIA, agora: 2 });
  const troca = (t) => t.replace(/[ab]/g, (q) => (q === "a" ? "b" : "a"));
  assert.equal(x.v, troca(y.v));
  assert.equal(x.d, troca(y.d));
  assert.deepEqual(x.p, [...y.p].reverse());
});
test("não conta repetido, nem contra si mesmo, nem rival sem código", () => {
  const base = { duelo: novoId(), resposta: novoId(), papel: "a", eu: time("Ana", EU), meuId: EU, agora: 1 };
  const uma = C.incluir([], { ...base, rival: time("Bia", BIA) });
  assert.equal(uma.length, 1);
  assert.equal(C.incluir(uma, { ...base, rival: time("Bia", BIA) }).length, 1);
  assert.equal(C.incluir([], { ...base, rival: time("Eu", EU) }).length, 0);
  assert.equal(C.incluir([], { ...base, rival: time("Antigo", undefined) }).length, 0);
});
test("resumo: vitórias, empates, sequência e posições", () => {
  const l = [jogo(BIA, "a", 1, "aabb-"), jogo(LEO, "b", 9), jogo(BIA, "-", 2, "-----"), jogo(BIA, "b", 4, "bbbab"), jogo(BIA, "b", 3, "babbb")];
  const c = C.resumir(l, BIA);
  assert.deepEqual([c.eu, c.ele, c.empates, c.jogos.length], [1, 2, 1, 4]);
  assert.deepEqual(c.sequencia, { quem: "b", vezes: 2 });
  assert.deepEqual(c.jogos.map((e) => e.t), [4, 3, 2, 1]);
  assert.deepEqual(c.vagas, [{ vaga: "GOL", eu: 1, ele: 2 }, { vaga: "DEF", eu: 2, ele: 1 }, { vaga: "MEI", eu: 1, ele: 5 }, { vaga: "ATA", eu: 0, ele: 2 }]);
  assert.deepEqual(C.rivais(l).map((x) => x.nome), ["Leo", "Bia"]);
  assert.equal(C.resumir(l, novoId()), null);
});
test("quem troca de nome continua sendo a mesma pessoa", () => {
  const l = [jogo(BIA, "a", 1), { ...jogo(BIA, "a", 2), nome: "Beatriz" }];
  assert.equal(C.rivais(l).length, 1);
  assert.equal(C.resumir(l, BIA).nome, "Beatriz");
});
test("histórico estragado não derruba a tela", () => {
  for (const x of [null, 3, "x", {}, [null, 1, {}, { rival: BIA }]]) assert.deepEqual(C.rivais(x), []);
});

test("notas mudaram depois do duelo: vale o placar guardado", () => {
  const s = R.sortear("BR", () => 0.4), eu = { ...R.montarComputador(s.ids, "dificil", () => 0.3), id: "a".repeat(22) }, rival = { nome: "Bia", tempo: 1, time: [], id: "b".repeat(22) };
  const x = { duelo: "d".repeat(22), resposta: "r".repeat(22), eu, rival };
  const lista = C.incluir([], { ...x, papel: "a", meuId: eu.id, agora: 1 });
  assert.equal(lista.length, 1);
  assert.equal(C.mudou(lista, x), null);
  assert.deepEqual(C.mudou([{ ...lista[0], v: "b", p: [2, 3] }], x).p, [2, 3]);
  assert.equal(C.mudou([], x), null);
});
