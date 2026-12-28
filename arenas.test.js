const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("./arenas-tela.js");

const resumo = (trofeus, pico) => A.caminho(trofeus, pico).map((a) => `${a.nome}:${a.estado}:${a.faltam}`);

test("com 0 troféus, a Várzea é a atual e o resto está bloqueado", () => {
  assert.deepEqual(resumo(0), ["Várzea:atual:0", "Estadual:bloqueada:100", "Nacional:bloqueada:200", "Continental:bloqueada:350", "Mundial:bloqueada:500", "Lenda:bloqueada:700"]);
});

test("com 130, a Várzea fica alcançada, a Estadual é a atual e faltam 70 para a Nacional", () => {
  assert.deepEqual(resumo(130), ["Várzea:alcancada:0", "Estadual:atual:0", "Nacional:bloqueada:70", "Continental:bloqueada:220", "Mundial:bloqueada:370", "Lenda:bloqueada:570"]);
});

test("a arena começa no número exato", () => {
  assert.equal(resumo(99)[0], "Várzea:atual:0");
  assert.deepEqual(resumo(350).slice(2, 5), ["Nacional:alcancada:0", "Continental:atual:0", "Mundial:bloqueada:150"]);
});

test("com 700 ou mais, a Lenda é a atual e nada fica bloqueado", () => {
  for (const n of [700, 915]) assert.deepEqual(A.caminho(n).map((a) => a.estado), ["alcancada", "alcancada", "alcancada", "alcancada", "alcancada", "atual"]);
});

test("a arena não cai no mês: vale o pico, e o que falta conta dos troféus de agora", () => {
  assert.deepEqual(resumo(80, 360).slice(2, 5), ["Nacional:alcancada:0", "Continental:atual:0", "Mundial:bloqueada:420"]);
});

test("grupo mostrado: o pedido; sem pedido, o de mais troféus", () => {
  const grupos = [{ gid: "a", trofeus: 30 }, { gid: "b", trofeus: 130 }, { gid: "c", trofeus: 130 }];
  assert.equal(A.escolher(grupos, "a").gid, "a");
  assert.equal(A.escolher(grupos).gid, "b");
  assert.equal(A.escolher(grupos, "saiu").gid, "b");
  assert.equal(A.escolher([]), null);
});
