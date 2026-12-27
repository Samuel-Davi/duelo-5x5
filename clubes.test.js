// O jogo "Só o clube": um sorteio por clube, com jogadores de qualquer época.
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const Dia = require("./dia.js");
const { SORTEIOS } = require("./dados.js");
const { CLUBES } = require("./clubes.js");
const PESSOAS = require("./ferramentas/corpo/pessoas.json");

const acaso = (n) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const item = (v, s, n) => ({ v, s, n });
const crus = (s) => Object.entries(s.jogadores).flatMap(([vaga, l]) => l.split(", ").map((t) => {
  const m = /^(.+) (\d\d)(?:\+(\d))?((?:\/[A-Z]{3})*)$/.exec(t);
  return { nome: m[1], forca: Number(m[2]) + Number(m[3] || 0), vagas: [vaga, ...m[4].split("/").filter(Boolean)] };
}));

test("todo clube da base tem um sorteio só dele, e o id não se confunde com o de uma época", () => {
  assert.deepEqual([...R.clubes.values()].map((c) => c.clube).sort(), [...new Set(SORTEIOS.map((s) => s.clube))].sort());
  for (const c of R.clubes.values()) {
    assert.match(c.id, /^[a-z]{3}00$/);
    assert.ok(!R.sorteios.has(c.id));
    assert.equal(c.epoca, null);
    assert.equal(c.pacote, SORTEIOS.find((s) => s.clube === c.clube).pacote);
    for (const [v, n] of [["GOL", 6], ["DEF", 20], ["MEI", 20], ["ATA", 20]]) {
      assert.ok([...c.jogadores.values()].filter((j) => j.vagas.includes(v)).length >= n, `${c.id} ${v}`);
    }
  }
});

test("ídolos: escrita certa, notas na escala, sem repetir e todos com pessoa conferida", () => {
  for (const c of CLUBES) {
    const vistos = new Set();
    for (const j of crus(c)) {
      assert.ok(j.forca >= 60 && j.forca <= 99, `${c.id} ${j.nome}`);
      assert.ok(!vistos.has(R.normalizar(j.nome)), `${c.id} ${j.nome} repetido`);
      assert.match(PESSOAS[c.id][j.nome] || "", /^Q\d+$/, `${c.id} ${j.nome}`);
      if (j.vagas.includes("GOL")) assert.equal(j.vagas.length, 1, j.nome);
      vistos.add(R.normalizar(j.nome));
    }
    assert.equal(Object.keys(PESSOAS[c.id]).length, vistos.size, c.id);
  }
});

test("cada pessoa aparece uma vez no clube, com a melhor fase e todas as posições", () => {
  for (const c of R.clubes.values()) {
    const por = new Map();
    for (const s of [CLUBES.find((x) => x.id === c.id), ...SORTEIOS.filter((x) => x.clube === c.clube)]) {
      for (const j of crus(s)) { const q = PESSOAS[s.id][j.nome] || `${s.id}|${j.nome}`; por.set(q, [...(por.get(q) || []), j]); }
    }
    const vistos = new Set();
    for (const j of c.jogadores.values()) {
      const q = PESSOAS[j.de.s][j.de.n] || `${j.de.s}|${j.de.n}`, fases = por.get(q);
      assert.ok(!vistos.has(q), `${c.id} ${j.nome} duas vezes`);
      vistos.add(q);
      assert.equal(j.forca, Math.max(...fases.map((f) => f.forca)), `${c.id} ${j.nome}`);
      assert.deepEqual([...j.vagas].sort(), [...new Set(fases.flatMap((f) => f.vagas))].sort(), `${c.id} ${j.nome}`);
    }
  }
});

test("dois jogadores de mesmo nome no clube: a posição escrita separa os dois", () => {
  assert.equal(R.avaliar([], "cor00", "Felipe").jogador.vagas[0], "DEF");
  assert.deepEqual(R.avaliar([], "cor00", "Felipe (goleiro)").vagas, ["GOL"]);
  assert.ok(R.buscar("felipe", 20, true).includes("Felipe (goleiro)"));
  assert.ok(!R.buscar("felipe", 20).includes("Felipe (goleiro)"));
});

test("a mesma pessoa não entra por dois clubes, e homônimos entram", () => {
  const time = [item("ATA", "fla00", "Romário")];
  assert.equal(R.avaliar(time, "vas00", "Romário").erro, "repetido");
  const ids = [...R.clubes.keys()];
  const por = new Map(ids.map((id) => [id, new Map([...R.clubes.get(id).jogadores.values()].map((j) => [R.normalizar(j.de.n), j]))]));
  for (const a of ids) for (const b of ids) if (a < b) {
    for (const [chave, x] of por.get(a)) {
      const y = por.get(b).get(chave);
      const qx = PESSOAS[x.de.s][x.de.n], qy = y && PESSOAS[y.de.s][y.de.n];
      if (qx && qy) assert.equal(R.mesmaPessoa(x.nome, a, y.nome, b), qx === qy, `${x.nome} ${a} ${b}`);
    }
  }
});

test("busca: ídolo de clube não aparece no jogo com época", () => {
  assert.equal(R.buscar("Pelé", 5, true)[0], "Pelé");
  assert.ok(!R.buscar("Pelé").includes("Pelé"));
  assert.equal(R.buscar("Garrincha").length, 0);
});

test("sorteio: cinco clubes e uma troca, sem misturar com época, e o desafio do dia continua com época", () => {
  for (let i = 1; i < 60; i++) for (const pacote of ["BR", "EU"]) {
    const s = R.sortear(pacote, acaso(i), [], [], true), ids = [...s.ids, s.reserva];
    assert.equal(new Set(ids).size, 6);
    assert.ok(ids.every((id) => R.clubes.get(id)?.pacote === pacote));
    assert.ok(R.soClube(s.ids));
    const e = R.sortear(pacote, acaso(i));
    assert.ok([...e.ids, e.reserva].every((id) => R.sorteios.has(id)) && !R.soClube(e.ids));
  }
  for (let d = 20000; d < 21000; d++) assert.ok(Dia.sorteio(d).ids.every((id) => R.sorteios.has(id)));
});

test("link: vai e volta, e recusa mistura com época e o modo mais velho", () => {
  const ids = ["fla00", "san00", "cru00", "int00", "pal00"], reserva = "gre00";
  const a = { nome: "Ana", tempo: 30000, time: [item("GOL", "cru00", "Dida"), item("MEI", "fla00", "Zico"), item("ATA", "san00", "Pelé")] };
  const volta = R.decodificar(R.codificar({ ids, reserva, a }));
  assert.deepEqual(volta.ids, ids);
  assert.deepEqual(volta.a.time, a.time);
  assert.equal(R.decodificar(R.codificar({ ids, reserva, a, disputa: "alto" })).disputa, "alto");
  assert.equal(R.decodificar(R.codificar({ ids, reserva, a, disputa: "velho" })), null);
  assert.equal(R.decodificar(R.codificar({ ids, reserva: "gre16", a })), null);
  assert.equal(R.decodificar(R.codificar({ ids: ["fla19", ...ids.slice(1)], reserva, a: { ...a, time: [] } })), null);
});

test("computador: monta time de clube em todos os níveis e fica mais forte a cada nível", () => {
  for (const disputa of ["forca", "alto", "baixo"]) {
    const media = {};
    for (const nivel of ["facil", "normal", "dificil"]) {
      let soma = 0, n = 0;
      for (let i = 1; i < 250; i++) {
        const rng = acaso(i * 7), { ids, reserva } = R.sortear(i % 2 ? "BR" : "EU", rng, [], [], true);
        const c = R.montarComputador(ids, nivel, rng, disputa);
        assert.ok(R.decodificar(R.codificar({ ids, reserva, a: c, disputa })), nivel);
        for (const j of c.time) { soma += R.ficha(j, disputa).valor * R.DISPUTAS[disputa].melhor; n++; }
      }
      media[nivel] = soma / n;
    }
    assert.ok(media.facil < media.normal && media.normal < media.dificil, JSON.stringify([disputa, media]));
  }
});

test("altura: valores plausíveis, e poucos ídolos sem o dado", () => {
  let total = 0, faltam = 0;
  for (const c of R.clubes.values()) for (const j of c.jogadores.values()) {
    total++;
    if (j.altura === null) faltam++;
    else assert.ok(j.altura >= 155 && j.altura <= 205, `${c.id} ${j.nome} ${j.altura}`);
  }
  assert.ok(faltam / total < 0.06, `${faltam} de ${total}`);
});
