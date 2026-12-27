const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const M = require("./maletas.js");
const PESSOAS = require("./ferramentas/corpo/pessoas.json");

function sorte(semente) {
  let x = semente;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}
const nova = (n, mais = {}) => M.criar({ tema: "messi", disputa: "forca", nivel: "normal", rng: sorte(n), ...mais });

test("temas: ids e títulos únicos, e gente de sobra em cada posição", () => {
  assert.ok(M.temas.size >= 30);
  assert.equal(new Set([...M.temas.values()].map((t) => t.titulo)).size, M.temas.size);
  for (const t of M.temas.values()) {
    for (const [v, n] of Object.entries({ GOL: 5, DEF: 7, MEI: 12, ATA: 7 })) assert.ok(t.gente.filter((x) => x.j.vagas.includes(v)).length >= n, `${t.id}: ${v}`);
    const quem = t.gente.map(({ s, j }) => (PESSOAS[j.de.s] || {})[j.de.n]);
    assert.ok(quem.every(Boolean), t.id);
    assert.equal(new Set(quem).size, quem.length, `${t.id}: pessoa repetida`);
    assert.equal(new Set(t.gente.map((x) => R.normalizar(x.n))).size, t.gente.length, `${t.id}: nome repetido`);
  }
});
test("temas: ninguém é companheiro de si mesmo, e a lista bate com fatos conhecidos", () => {
  const tem = (t, n) => M.temas.get(t).gente.some((x) => x.n === n);
  assert.ok(!tem("messi", "Messi"));
  assert.ok(!tem("cristiano", "Cristiano Ronaldo"));
  for (const n of ["Xavi", "Iniesta", "Neymar", "Mbappé", "Ronaldinho Gaúcho", "Di María", "Henry"]) assert.ok(tem("messi", n), n);
  // Mesmo clube, mas nunca ao mesmo tempo.
  for (const n of ["Rivaldo", "Romário", "Figo", "Lewandowski", "Cavani", "Raphinha", "Kluivert"]) assert.ok(!tem("messi", n), n);
  for (const n of ["Zidane", "Beckham", "Figo", "Mbappé"]) assert.ok(!tem("cristiano", n), n);
  for (const n of ["Kaká", "Rooney", "Marcelo", "Buffon", "Modrić"]) assert.ok(tem("cristiano", n), n);
});
test("cada tema enche 25 maletas sem repetir ninguém, cada uma na sua posição", () => {
  for (const id of M.temas.keys()) for (let n = 1; n <= 40; n++) {
    const m = nova(n * 7919, { tema: id });
    assert.equal(new Set(m.maletas.flat().map((x) => x.join("|"))).size, 25, id);
    assert.ok(m.maletas.every((l, i) => l.length === 5 && l.every(([s, nome]) => R.clubes.get(s).jogadores.get(nome).vagas.includes(R.FORMACAO[i]))), id);
  }
});
test("a ordem: quem começa escolhe a posição e abre, o outro abre na mesma, e na seguinte inverte", () => {
  const m = nova(5);
  m.primeiro = "a";
  assert.deepEqual(M.vez(m), { quem: "a", acao: "vaga" });
  assert.equal(M.abrir(m, "a", 0), false);
  assert.equal(M.escolherVaga(m, "b", 1), false);
  assert.ok(M.escolherVaga(m, "a", 1));
  assert.equal(M.abrir(m, "b", 0), false);
  assert.ok(M.abrir(m, "a", 2));
  assert.deepEqual(M.vez(m), { quem: "a", acao: "decidir" });
  assert.ok(M.ficar(m, "a"));
  // O outro não pode abrir a mesma maleta.
  assert.equal(M.abrir(m, "b", 2), false);
  assert.ok(M.abrir(m, "b", 3));
  assert.ok(M.ficar(m, "b"));
  assert.equal(M.vez(m).acao, "mostrar");
  assert.ok(M.proxima(m));
  assert.deepEqual(M.vez(m), { quem: "b", acao: "vaga" });
  assert.equal(M.escolherVaga(m, "b", 1), false);
});
test("a troca vale uma vez na partida, e a maleta trocada fica fora", () => {
  const m = nova(9);
  m.primeiro = "a";
  M.escolherVaga(m, "a", 0);
  M.abrir(m, "a", 0);
  assert.equal(M.trocar(m, "a", 0), false);
  assert.ok(M.trocar(m, "a", 4));
  assert.equal(M.abrir(m, "b", 0), false);
  assert.equal(M.abrir(m, "b", 4), false);
  M.abrir(m, "b", 1);
  M.ficar(m, "b");
  assert.deepEqual(M.time(m, "a"), [M.jogador(m, 0, 4)]);
  M.proxima(m);
  M.escolherVaga(m, "b", 1);
  M.abrir(m, "b", 0);
  M.ficar(m, "b");
  // Sem troca, abrir já encerra a vez.
  M.abrir(m, "a", 1);
  assert.equal(M.vez(m).acao, "mostrar");
  assert.equal(M.trocar(m, "a", 2), false);
});
const LIMITE = 60;
function partida(n, nivel, disputa, eu) {
  const rng = sorte(n), m = nova(n, { nivel, disputa, tema: [...M.temas.keys()][n % M.temas.size] });
  for (let i = 0; i < LIMITE; i++) {
    const v = M.vez(m);
    if (v.acao === "fim") return m;
    assert.ok(M.valida(JSON.parse(JSON.stringify(m))));
    if (v.acao === "mostrar") M.proxima(m);
    else if (v.quem === "b") assert.ok(M.computador(m, rng));
    else { assert.equal(M.computador(m, rng), null); eu(m, v.acao, rng); }
  }
  assert.fail("a partida não acabou");
}
const semPensar = (m, acao, rng) => {
  if (acao === "vaga") return M.escolherVaga(m, "a", M.vagasQueFaltam(m)[0]);
  if (acao === "decidir") return M.ficar(m, "a");
  while (!M.abrir(m, "a", Math.floor(rng() * 5)));
};
test("toda partida acaba com dois times completos, em qualquer nível e disputa", () => {
  for (const nivel of ["facil", "normal", "dificil"]) for (const disputa of Object.keys(R.DISPUTAS)) for (let n = 1; n <= 40; n++) {
    const m = partida(n * 104729, nivel, disputa, semPensar), [a, b] = [M.time(m, "a"), M.time(m, "b")];
    for (const t of [a, b]) assert.equal(R.vagasLivres(t).length, 0);
    assert.equal(new Set([...a, ...b].map((j) => `${j.s}|${j.n}`)).size, 10);
    assert.ok(m.rodadas.filter((r) => r.b.length > 1).length <= 1);
    const r = R.comparar({ time: a, tempo: 0 }, { time: b, tempo: 0 }, disputa);
    assert.ok(r.duelos.every((d) => d.a && d.b));
    assert.notEqual(r.motivo, "tempo");
  }
});
test("quanto mais difícil, mais o computador ganha de quem não pensa", () => {
  const ganha = (nivel) => { let g = 0; for (let n = 1; n <= 1200; n++) { const m = partida(n * 7727, nivel, "forca", semPensar), r = R.comparar({ time: M.time(m, "a"), tempo: 0 }, { time: M.time(m, "b"), tempo: 0 }); g += r.vencedor === "b" ? 1 : r.vencedor ? 0 : 0.5; } return g / 1200; };
  const [f, n, d] = ["facil", "normal", "dificil"].map(ganha);
  assert.ok(f < n && n < d + 0.02, `${f} ${n} ${d}`);
  assert.ok(d > 0.54 && d < 0.75, String(d));
});
test("partida guardada estragada não volta", () => {
  const boa = nova(3);
  assert.ok(M.valida(boa));
  for (const x of [null, 5, {}, { ...boa, tema: "nada" }, { ...boa, nivel: "constructor" }, { ...boa, disputa: "caro" }, { ...boa, maletas: [] }, { ...boa, rodadas: [] }, { ...boa, rodadas: [{ vaga: 0, a: [1], b: [1], ok: { a: true, b: true } }] },
    { ...boa, rodadas: [{ vaga: 9, a: [], b: [], ok: { a: false, b: false } }] }, { ...boa, maletas: boa.maletas.map((l) => l.map(() => ["bar00", "Fulano"])) }]) assert.equal(M.valida(x), false);
});
