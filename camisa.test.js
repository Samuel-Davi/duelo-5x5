const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("./camisa.js");
const R = require("./regras.js");

const SORTEIOS = [...R.sorteios.values()];
const luzes = (v) => (!v.padrao || ["peito", "mangas"].includes(v.padrao.tipo) ? [v.base] : [v.base, v.cores[v.padrao.b ?? v.padrao.a]]);

test("todo padrão é de um clube que existe e só usa as cores dele", () => {
  for (const [clube, p] of Object.entries(C.PADROES)) {
    const s = SORTEIOS.find((x) => x.clube === clube);
    assert.ok(s, clube);
    for (const k of ["a", "b", "fina"]) if (p[k] !== undefined) assert.ok(s.cores[p[k]], `${clube} ${k}`);
  }
});

test("o número aparece em qualquer camisa: contraste com o tecido ou com o quadro atrás dele", () => {
  for (const s of SORTEIOS) for (const goleiro of [false, true]) {
    const v = C.vestir(s, goleiro), onde = `${s.clube}${goleiro ? " goleiro" : ""}`;
    const tecido = v.quadro ? [v.quadro] : luzes(v);
    assert.ok(Math.min(...tecido.map((f) => C.contraste(v.numero, f))) >= 3, onde);
    assert.ok(C.contraste(v.nome, v.placa) >= 4.5, `${onde}: nome nas costas`);
  }
});

test("o goleiro não usa a mesma camisa do time", () => {
  for (const s of SORTEIOS) assert.notEqual(C.vestir(s, true).base, C.vestir(s).base, s.clube);
});

test("todos os números se desenham, centrados e na altura pedida", () => {
  for (const n of ["0", "1", "3", "8", "10", "20", "?", "98765432"]) {
    const pontos = C.numeroEm(n, 50, 60, 40).flat(), ys = pontos.filter((_, i) => i % 2), xs = pontos.filter((_, i) => i % 2 === 0);
    assert.ok(pontos.length && pontos.every(Number.isFinite), n);
    assert.equal(Math.min(...ys), 40);
    assert.equal(Math.max(...ys), 80);
    assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 50) < 2, n);
  }
});
