const test = require("node:test");
const assert = require("node:assert/strict");
const Dia = require("./dia.js"), Grupos = require("./grupos.js"), R = require("./regras.js");

test("o dia vira à meia-noite de Brasília e a semana, na segunda", () => {
  assert.equal(Dia.numero(Date.UTC(2026, 11, 25, 2, 59)), 20811); // 23h59 do dia 24 em Brasília
  assert.equal(Dia.numero(Date.UTC(2026, 11, 25, 3, 0)), 20812);
  assert.equal(Dia.semana(20811), Dia.semana(20812));
  assert.notEqual(Dia.semana(20814), Dia.semana(20815)); // domingo e segunda
});
test("todo dia tem um sorteio válido, sempre igual, alternando os pacotes", () => {
  const vistos = new Set();
  for (let d = 20812; d < 20812 + 400; d++) {
    const s = Dia.sorteio(d);
    assert.deepEqual(s, Dia.sorteio(d));
    assert.equal(s.pacote, d % 2 ? "EU" : "BR");
    assert.ok(R.decodificar(R.codificar({ ...s, a: { nome: "Ana", time: [], tempo: 0 } })));
    vistos.add(s.ids.join());
  }
  assert.ok(vistos.size > 390);
});
test("times novos entram no desafio do dia só a partir da estreia", () => {
  const novos = (d) => Dia.sorteio(d).ids.some((id) => Dia.ESTREIA.ids.includes(id));
  for (let d = Dia.ESTREIA.dia - 60; d < Dia.ESTREIA.dia; d++) assert.ok(!novos(d));
  assert.ok(Array.from({ length: 10 }, (_, i) => Dia.ESTREIA.dia + i).some(novos));
  for (const id of Dia.ESTREIA.ids) assert.ok(R.sorteios.has(id), id);
  // O que o site no ar já sorteou não pode mudar.
  assert.deepEqual(Dia.sorteio(20812), {"pacote":"BR","ids":["int06","cor09","cru13","fla19","san10"],"reserva":"flu20"});
});
const gente = (...n) => Object.fromEntries(n.map((nome, i) => [`u${i}`, { nome, em: i }]));
test("contam os cinco melhores dias; com sete jogados, os dois piores saem", () => {
  const dias = Object.fromEntries([400, 300, 410, 420, 100, 430, 390].map((f, i) => [i, { f, t: 10 * (i + 1) }]));
  assert.deepEqual(Dia.classificar({ u0: dias }, gente("Ana")), [{ uid: "u0", nome: "Ana", pontos: 2050, tempo: 10 + 30 + 40 + 60 + 70, dias: 7, posicao: 1 }]);
});
test("empate: menor tempo; se continuar, a mesma posição", () => {
  const r = Dia.classificar({ u0: { 1: { f: 400, t: 9 } }, u1: { 1: { f: 400, t: 5 } }, u2: { 1: { f: 400, t: 9 } }, u3: { 1: { f: 10, t: 1 } } }, gente("Caio", "Bia", "Ana", "Davi"));
  assert.deepEqual(r.map((x) => [x.nome, x.posicao]), [["Bia", 1], ["Ana", 2], ["Caio", 2], ["Davi", 4]]);
});
test("quem saiu, dado estragado e nomes repetidos não atrapalham o ranking", () => {
  const membros = { ...gente("Ana", "ana", "<b>"), u9: null };
  const r = Dia.classificar({ u0: { 1: { f: 1, t: 1 } }, u1: { 1: { f: 2, t: 1 } }, u2: { 1: { f: "9", t: 1 }, 2: null }, saiu: { 1: { f: 500, t: 1 } }, u9: 3 }, membros);
  assert.deepEqual(r.map((x) => x.nome), ["ana (2)", "Ana"]);
  assert.deepEqual(Dia.classificar(null, null), []);
});

const p = () => ({ uid: "ana", nome: "Ana" });
const falso = (respostas) => { const pedidos = []; return { pedidos, ler: async (c) => { pedidos.push(c); return respostas.ler ? respostas.ler(c) : { ok: true, valor: null }; }, gravar: async (m) => { pedidos.push(m); return respostas.gravar ? respostas.gravar(m) : { ok: true }; } }; };
test("sem internet, nada finge que deu certo", async () => {
  const fora = { ok: false, tentarDepois: true }, g = Grupos.criar(falso({ ler: () => fora, gravar: () => fora }), p);
  for (const f of [() => g.meus(), () => g.criarGrupo("Turma"), () => g.entrar("a".repeat(22)), () => g.abrir("x", 1), () => g.sair("x"), () => g.comecarDia(1), () => g.enviarDia({ dia: 1, codigo: "x", f: 1, t: 1, grupos: ["x"] })]) await assert.rejects(f(), { motivo: "rede" });
});
test("um grupo que recusa não tira o time dos outros, e envio repetido conta como feito", async () => {
  const b = falso({ gravar: (m) => ({ ok: Object.keys(m).every((c) => c.includes("/bom/")), tentarDepois: false }), ler: (c) => ({ ok: true, valor: c.includes("/repetido/") ? { f: 1, t: 1 } : null }) });
  assert.equal(await Grupos.criar(b, p).enviarDia({ dia: 20812, codigo: "WzEs", f: 1, t: 1, grupos: ["bom", "saiu", "repetido"] }), 2);
});
test("nome vazio e convite malformado param antes do banco", async () => {
  const b = falso({}), g = Grupos.criar(b, p);
  await assert.rejects(g.criarGrupo(" <> "), { motivo: "nome" });
  await assert.rejects(g.entrar("../grupos"), { motivo: "convite" });
  assert.deepEqual(b.pedidos, []);
});
