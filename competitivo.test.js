const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const Dia = require("./dia.js");
const V = require("./vivo.js");
const K = require("./competitivo.js");

const rng = (texto) => Dia.gerador(V.sementeDe(texto));
const sementes = (n, prefixo = "s") => Array.from({ length: n }, (_, i) => K.semente(`${prefixo}${i}`, i + 1, 1798000000000 + i));

test("o teto do robô sobe com os troféus e para em 100", () => {
  assert.deepEqual([0, 9, 10, 50, 100, 200, 350, 500, 700, 899, 900, 5000].map(K.teto), [10, 10, 11, 15, 20, 30, 45, 60, 80, 99, 100, 100]);
});

test("o nível da partida fica entre o teto menos 10 e o teto, com os dois extremos", () => {
  for (const trofeus of [0, 5, 50, 140, 905]) {
    const teto = K.teto(trofeus), saiu = new Set();
    const sorte = rng(`nivel${trofeus}`);
    for (let i = 0; i < 600; i++) saiu.add(K.nivelDaPartida(sorte, trofeus));
    assert.deepEqual([...saiu].sort((a, b) => a - b), Array.from({ length: 11 }, (_, i) => teto - 10 + i), `${trofeus} troféus`);
  }
  assert.equal(K.nivelDaPartida(() => 0, 50), 5);
  assert.equal(K.nivelDaPartida(() => 0.999999, 50), 15);
});

test("o sorteio traz todos os tipos e disputas, nunca maletas, e velho só em clube e época", () => {
  const vistos = new Set();
  for (const s of sementes(1500)) {
    const m = K.modoDe(s);
    assert.ok(["epoca", "clube", "letra"].includes(m.tipo), m.tipo);
    assert.ok(["forca", "alto", "baixo", "velho"].includes(m.disputa), m.disputa);
    if (m.disputa === "velho") assert.equal(m.tipo, "epoca");
    if (m.tipo === "letra") assert.equal(m.pacote, undefined);
    else assert.ok(["BR", "EU"].includes(m.pacote));
    vistos.add(`${m.tipo}:${m.disputa}:${m.pacote || "-"}`);
  }
  // clube e época: 4 disputas x 2 pacotes; só o clube: 3 x 2; letra: 3.
  assert.equal(vistos.size, 8 + 6 + 3);
});

test("a mesma semente dá a mesma partida em qualquer aparelho, sem usar o acaso do navegador", () => {
  const original = Math.random;
  Math.random = () => assert.fail("usou Math.random");
  try {
    for (const s of sementes(60, "rep")) assert.deepEqual(K.partidaDe(s, 140), K.partidaDe(s, 140));
  } finally { Math.random = original; }
  assert.notDeepEqual(K.partidaDe(K.semente("ana", 1, 5), 140), K.partidaDe(K.semente("ana", 2, 5), 140));
});

test("a partida respeita o modo sorteado, o nível dos troféus e tem um robô da lista", () => {
  for (const s of sementes(200, "p")) {
    const p = K.partidaDe(s, 50), m = K.modoDe(s);
    assert.equal(p.disputa, m.disputa);
    assert.equal(R.tipoDe(p.ids), m.tipo);
    if (m.pacote) assert.equal(R.sorteioDe(p.ids[0]).pacote, m.pacote);
    assert.equal(p.ids.length, 5);
    assert.ok(!p.ids.includes(p.reserva));
    assert.ok(p.nivel >= 5 && p.nivel <= 15, String(p.nivel));
    assert.ok(K.ROBOS.includes(p.rival.nome), p.rival.nome);
  }
});

test("todo modo sorteado passa por codificar e decodificar", () => {
  for (const s of sementes(600, "cod")) {
    const p = K.partidaDe(s, 900);
    const c = R.codificar({ ids: p.ids, reserva: p.reserva, disputa: p.disputa, a: p.rival, b: p.rival });
    assert.ok(c.length < 2400, String(c.length));
    const d = R.decodificar(c);
    assert.ok(d, `${s} ${p.disputa} ${p.ids}`);
    assert.deepEqual(d.b, p.rival);
    assert.deepEqual([d.ids, d.reserva, R.disputaDe(d.disputa)], [p.ids, p.reserva, p.disputa]);
  }
});

test("a força média do robô cresce com o nível", () => {
  const media = (nivel) => {
    let soma = 0;
    for (const s of sementes(300, "f")) {
      const p = K.partidaDe(s, 0);
      soma += R.resumo(K.robo(p.ids, nivel, rng(s), "forca").time, "forca").valor;
    }
    return soma / 300;
  };
  const [fraco, medio, forte] = [0, 50, 100].map(media);
  assert.ok(fraco + 30 < medio && medio + 30 < forte, `${fraco} ${medio} ${forte}`);
});

test("robô de nível 100 lembra em toda rodada e é rápido; o de nível 0 às vezes deixa a vaga vazia e é lento", () => {
  let vazias = 0;
  for (const s of sementes(200, "n")) {
    const p = K.partidaDe(s, 0);
    const craque = K.robo(p.ids, 100, rng(s), p.disputa), novato = K.robo(p.ids, 0, rng(s), p.disputa);
    assert.equal(craque.time.length, 5, s);
    assert.ok(craque.tempo >= 5 * 4000 && craque.tempo <= 5 * 11000, String(craque.tempo));
    vazias += 5 - novato.time.length;
    assert.ok(novato.tempo >= 5 * 12000 && novato.tempo <= 5 * 20000, String(novato.tempo));
  }
  // Nível 0 não lembra de ninguém em metade das rodadas.
  assert.ok(vazias > 400 && vazias < 600, String(vazias));
});

test("vitória soma 30, derrota tira 25 sem passar de zero e empate não muda", () => {
  assert.deepEqual([K.aplicar(140, "v"), K.aplicar(140, "d"), K.aplicar(10, "d"), K.aplicar(0, "d"), K.aplicar(140, "e")], [170, 115, 0, 0, 140]);
});

test("a semente junta a pessoa, o número da partida e o horário do servidor", () => {
  assert.equal(K.semente("ana", 7, 1798000000000), "ana:7:1798000000000");
});
