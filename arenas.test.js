const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("./arenas-tela.js");

const resumo = (trofeus, pico) => A.caminho(trofeus, pico).map((a) => `${a.nome}:${a.estado}:${a.faltam}`);

test("com 0 troféus, a Várzea é a atual e o resto está bloqueado", () => {
  assert.deepEqual(resumo(0), ["Várzea:atual:0", "Estadual:bloqueada:400", "Nacional:bloqueada:800", "Continental:bloqueada:1200", "Mundial:bloqueada:1600", "Lenda:bloqueada:2000"]);
});

test("com 430, a Várzea fica alcançada, a Estadual é a atual e faltam 370 para a Nacional", () => {
  assert.deepEqual(resumo(430), ["Várzea:alcancada:0", "Estadual:atual:0", "Nacional:bloqueada:370", "Continental:bloqueada:770", "Mundial:bloqueada:1170", "Lenda:bloqueada:1570"]);
});

test("a arena começa no número exato", () => {
  assert.equal(resumo(399)[0], "Várzea:atual:0");
  assert.deepEqual(resumo(1200).slice(2, 5), ["Nacional:alcancada:0", "Continental:atual:0", "Mundial:bloqueada:400"]);
});

test("com 2000 ou mais, a Lenda é a atual e nada fica bloqueado", () => {
  for (const n of [2000, 2915]) assert.deepEqual(A.caminho(n).map((a) => a.estado), ["alcancada", "alcancada", "alcancada", "alcancada", "alcancada", "atual"]);
});

test("a arena cai junto com os troféus do competitivo", () => {
  assert.deepEqual(resumo(380).slice(0, 3), ["Várzea:atual:0", "Estadual:bloqueada:20", "Nacional:bloqueada:420"]);
});
