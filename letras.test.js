const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const { numeroEm } = require("./camisa.js");

function sorte(semente) {
  let x = semente;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}
const VAGAS = ["GOL", "DEF", "MEI", "ATA"];
const melhor = (id, time = []) => [...R.sorteioDe(id).jogadores.values()].sort((a, b) => b.forca - a.forca).find((j) => !R.avaliar(time, id, j.nome).erro);
const montar = (ids) => ids.reduce((t, id) => [...t, { v: R.sorteioDe(id).vaga, s: id, n: melhor(id, t).nome }], []);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

test("só entram letras com gente em todas as posições, e as raras ficam fora", () => {
  const { lista } = R.letras();
  assert.ok(lista.length >= 12);
  for (const l of ["Q", "X", "Y", "U"]) assert.ok(!lista.includes(l), l);
  for (const l of lista) for (const v of VAGAS) {
    const s = R.sorteioDe(`${l}-${v}`);
    assert.ok(s.jogadores.size >= 10, `${l}-${v}`);
    for (const j of s.jogadores.values()) { assert.equal(R.normalizar(j.nome)[0].toUpperCase(), l); assert.deepEqual(j.vagas, [v]); }
  }
  assert.equal(R.sorteioDe("Q-DEF"), undefined);
});
test("toda letra do sorteio tem desenho na camisa", () => {
  for (const l of R.letras().lista) assert.ok(numeroEm(l, 0, 0, 100).length, l);
});
test("sorteio: cinco letras e a de troca sem repetir, uma para cada vaga do time", () => {
  let antes = [];
  for (let n = 1; n <= 300; n++) {
    const { ids, reserva } = R.sortearLetras(sorte(n * 7919), antes);
    assert.equal(new Set([...ids, reserva].map((x) => x[0])).size, 6);
    assert.deepEqual(ids.map((id) => R.sorteioDe(id).vaga).sort(), [...R.FORMACAO].sort());
    for (const id of ids) assert.ok(R.sorteioDe(R.reservaPara(reserva, id)).vaga === R.sorteioDe(id).vaga);
    antes = [...ids, reserva];
  }
  assert.equal(R.reservaPara("fla00", "san00"), "fla00");
});
test("cada pessoa aparece com a melhor fase, e vale pelo nome da lista", () => {
  assert.equal(R.avaliar([], "M-ATA", "Messi").jogador.forca, 99);
  assert.equal(R.avaliar([], "L-ATA", "Messi").erro, "clube");
  assert.equal(R.avaliar([], "M-GOL", "Messi").erro, "clube");
  assert.equal(R.tipoDe(["M-ATA"]), "letra");
});
test("a lista de nomes só abre com quatro letras, para não dar a resposta", () => {
  assert.deepEqual(R.buscar("rom", 5, "letra").filter((n) => R.normalizar(n) !== "rom"), []);
  assert.ok(R.buscar("roma", 5, "letra").includes("Romário"));
  assert.ok(R.buscar("Raí", 5, "letra").includes("Raí"));
  assert.ok(R.buscar("rom", 5).length > 0);
});
test("o computador completa o time em qualquer nível, na posição certa", () => {
  for (const nivel of ["facil", "normal", "dificil"]) for (const disputa of ["forca", "alto", "baixo"]) for (let n = 1; n <= 60; n++) {
    const { ids } = R.sortearLetras(sorte(n * 104729)), c = R.montarComputador(ids, nivel, sorte(n), disputa);
    for (const j of c.time) { assert.ok(ids.includes(j.s)); assert.equal(R.sorteioDe(j.s).vaga, j.v); assert.ok(R.sorteioDe(j.s).jogadores.has(j.n)); }
    if (nivel === "dificil") assert.equal(c.time.length, 5);
  }
});
test("link: vai e volta, com troca e disputa, e o placar é o mesmo", () => {
  for (let n = 1; n <= 60; n++) {
    const { ids, reserva } = R.sortearLetras(sorte(n * 31)), trocados = ids.map((id, i) => (i === 2 ? R.reservaPara(reserva, id) : id));
    const a = { nome: "Ana", tempo: 30000, time: montar(trocados) }, b = { nome: "Bia", tempo: 20000, time: montar(ids) };
    for (const disputa of ["forca", "alto"]) {
      const d = R.decodificar(R.codificar({ ids, reserva, a, b, disputa }));
      assert.deepEqual([d.ids, d.reserva, d.a.time, d.b.time], [ids, reserva, a.time, b.time]);
      assert.deepEqual(R.comparar(d.a, d.b, disputa).placar, R.comparar(a, b, disputa).placar);
    }
  }
});
test("link adulterado é recusado", () => {
  const ids = ["A-GOL", "B-DEF", "C-MEI", "D-MEI", "F-ATA"], lado = (time = []) => ["Ana", 1000, time], bom = [1, ids, "G-GOL", lado()];
  assert.ok(R.decodificar(b64(bom)));
  for (const x of [
    [1, ["A-GOL", "A-DEF", "C-MEI", "D-MEI", "F-ATA"], "G-GOL", lado()], // letra repetida
    [1, ["A-GOL", "B-GOL", "C-MEI", "D-MEI", "F-ATA"], "G-GOL", lado()], // dois goleiros
    [1, ids, "A-DEF", lado()], [1, ids, "Q-GOL", lado()], [1, ids, "fla00", lado()], [1, ["fla00", ...ids.slice(1)], "G-GOL", lado()],
    [1, ids, "G-GOL", lado(), "velho"], [1, ids, "G-GOL", lado(), "antigo"],
    [1, ids, "G-GOL", lado([["ATA", "A-GOL", melhor("A-GOL").nome, 0]])], // goleiro no ataque
    [1, ids, "G-GOL", lado([["DEF", "G-MEI", melhor("G-MEI").nome, 0]])],
  ]) assert.equal(R.decodificar(b64(x)), null, JSON.stringify(x));
});
