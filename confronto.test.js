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

// ---------- Retrospecto na conta ----------
const k = (e) => `${e.duelo}_${e.resposta}`;
const nuvem = (...l) => Object.fromEntries(l.map((e) => [k(e), JSON.stringify(e)]));
test("juntar: soma os dois lados, sem repetir, e envia só o que falta", () => {
  const a = jogo(BIA, "a", 1), b = jogo(LEO, "b", 3), c = jogo(BIA, "-", 2);
  const { lista, enviar } = C.juntar([b, a], nuvem(a, c));
  assert.deepEqual(lista, [a, c, b]);
  assert.deepEqual(Object.keys(enviar), [k(b)]);
  assert.deepEqual(JSON.parse(enviar[k(b)]), b);
});
test("juntar duas vezes dá o mesmo resultado", () => {
  const local = [jogo(BIA, "a", 1), jogo(LEO, "b", 3)], remoto = nuvem(jogo(BIA, "-", 2));
  const um = C.juntar(local, remoto), dois = C.juntar(um.lista, { ...remoto, ...um.enviar });
  assert.deepEqual(dois.lista, um.lista);
  assert.deepEqual(dois.enviar, {});
  // Ordem dos aparelhos não importa.
  assert.deepEqual(C.juntar([], { ...remoto, ...um.enviar }).lista, um.lista);
});
test("juntar: o mesmo duelo com placares diferentes fica com o do banco", () => {
  const a = jogo(BIA, "a", 1), outro = { ...a, v: "b", p: [2, 3] };
  const { lista, enviar } = C.juntar([outro], nuvem(a));
  assert.deepEqual([lista, enviar], [[a], {}]);
});
test("juntar: registro remoto estragado é ignorado, e o local o conserta", () => {
  const a = jogo(BIA, "a", 1), b = jogo(BIA, "a", 2);
  const ruins = { [k(a)]: "{lixo", [k(jogo(BIA, "a", 3))]: JSON.stringify(b), x: "{}", y: 5, z: null, [`${novoId()}_${novoId()}`]: "null", w: { a: 1 } };
  assert.deepEqual(C.juntar([a], ruins), { lista: [a], enviar: nuvem(a) });
  for (const x of [null, undefined, 5, "x", []]) assert.deepEqual(C.juntar([a], x).lista, [a]);
  assert.deepEqual(C.juntar(null, null), { lista: [], enviar: {} });
  for (const x of [{ papel: "c" }, { rival: [BIA] }, { t: null }, { p: [1, "2"] }, { d: "aaaa" }, { nome: 5 }]) assert.deepEqual(C.juntar([], nuvem({ ...a, ...x })).lista, [], JSON.stringify(x));
});
test("juntar: nome remoto chega limpo e campo a mais não passa", () => {
  const a = jogo(BIA, "a", 1);
  const [e] = C.juntar([], nuvem({ ...a, nome: "<b>Bia\u202e</b>", x: 1 })).lista;
  assert.doesNotMatch(e.nome, /[<>\u202e]/);
  assert.equal("x" in e, false);
  assert.equal(C.juntar([], nuvem({ ...a, nome: "<>" })).lista[0].nome, "Rival");
});
test("juntar: o que vai para o banco sempre cabe nas regras", () => {
  const a = { ...jogo(BIA, "a", 1), nome: "ç\"".repeat(300), extra: "x".repeat(500) };
  const [[chave, texto]] = Object.entries(C.juntar([a], {}).enviar);
  assert.match(chave, /^[a-z0-9]{22}_[a-z0-9]{22}$/);
  assert.ok(texto.length <= 400);
  assert.match(texto, /^[{].*[}]$/);
  const n = 9e15, cheio = { ...jogo(BIA, "a", n), nome: "😀".repeat(12), p: [-n, -n] };
  assert.ok(Object.values(C.juntar([cheio], {}).enviar)[0].length <= 400);
});
test("juntar: guarda no aparelho os 1000 mais recentes, mas envia todos", () => {
  const local = Array.from({ length: 700 }, (_, i) => jogo(BIA, "a", i)), remoto = nuvem(...Array.from({ length: 700 }, (_, i) => jogo(LEO, "a", 700 + i)));
  const { lista, enviar } = C.juntar(local, remoto);
  assert.equal(lista.length, 1000);
  assert.deepEqual([lista[0].t, lista[999].t], [400, 1399]);
  assert.equal(Object.keys(enviar).length, 700);
});

test("disputas: o placar segue o modo, e o modo vai e volta na conta", () => {
  const alto = { ...time("Ana", EU), time: [{ v: "DEF", s: "bay10", n: "Van Buyten" }] }, baixo = { ...time("Bia", BIA), time: [{ v: "DEF", s: "fla19", n: "Rafinha" }] };
  const base = { papel: "a", eu: alto, rival: baixo, meuId: EU, agora: 1 }, x = { duelo: novoId(), resposta: novoId() };
  const [a] = C.incluir([], { ...base, ...x, disputa: "alto" }), [b] = C.incluir([], { ...base, ...x, disputa: "baixo" }), [f] = C.incluir([], { ...base, ...x });
  assert.deepEqual([a.v, a.m, b.v, b.m, "m" in f], ["a", "alto", "b", "baixo", false]);
  assert.equal(C.mudou([b], { ...x, eu: alto, rival: baixo, disputa: "baixo" }), null);
  const { enviar } = C.juntar([b], null);
  assert.equal(C.juntar([], enviar).lista[0].m, "baixo");
  assert.deepEqual(C.limpar([{ ...a, m: "caro" }, { ...a, m: "forca" }, { ...a, m: 3 }]), []);
});
