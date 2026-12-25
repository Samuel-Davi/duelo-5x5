const test = require("node:test");
const assert = require("node:assert/strict");
const { casar, tirarTomados } = require("./baixar.js");

const p = (q, nomes, i, f, pos = []) => ({ q, nomes: new Set(nomes), posicoes: new Set(pos), passagens: [{ i, f, jogos: 1 }] });
const epoca = [2010, 2013];

test("casa pelo nome inteiro, só entre quem esteve no clube na época", () => {
  const lista = [p("Q1", ["neymar"], 2009, 2013), p("Q2", ["neymar"], 1990, 1995)];
  assert.equal(casar("Neymar", ["ATA"], epoca, lista).p.q, "Q1");
});

test("sem nome igual, aceita quem tem todas as palavras", () => {
  assert.equal(casar("Ganso", ["MEI"], epoca, [p("Q3", ["paulo henrique ganso"], 2008, 2012)]).p.q, "Q3");
});

test("dois candidatos: não escolhe", () => {
  const lista = [p("Q1", ["alex silva"], 2010, 2011), p("Q2", ["alex souza"], 2012, 2013)];
  assert.equal(casar("Alex", ["MEI"], epoca, lista).motivo, "ambíguo");
  assert.equal(casar("Zico", ["MEI"], epoca, lista).motivo, "não achado");
});

test("goleiro só casa com goleiro, e jogador de linha nunca com goleiro", () => {
  const goleiro = p("Q1", ["felipe"], 2010, 2012, ["Q201330"]);
  assert.equal(casar("Felipe", ["DEF"], epoca, [goleiro]).motivo, "posição incompatível");
  assert.equal(casar("Felipe", ["GOL"], epoca, [goleiro]).p.q, "Q1");
  assert.equal(casar("Felipe", ["GOL"], epoca, [p("Q2", ["felipe"], 2010, 2012, ["Q193592"])]).motivo, "posição incompatível");
});

test("quem tem idade impossível para a época não é candidato", () => {
  const antigo = { ...p("Q9", ["ramon platero"], 0, 9999), nasc: 1894 };
  assert.equal(casar("Ramon", ["DEF"], epoca, [antigo]).motivo, "não achado");
  const atual = { ...p("Q10", ["ramon"], 2010, 2012), nasc: 1990 };
  assert.equal(casar("Ramon", ["DEF"], epoca, [antigo, atual]).p.q, "Q10");
});

test("no mesmo sorteio, o casamento parcial não toma o registro de quem casou pelo nome inteiro", () => {
  const r = tirarTomados([
    { nome: "David Luiz", r: { p: { q: "Q1" }, exato: true } },
    { nome: "Marinho", r: { p: { q: "Q1" }, exato: false } },
    { nome: "Fred", r: { p: { q: "Q2" }, exato: false } },
  ]);
  assert.deepEqual(r.map((x) => x.r.motivo || x.r.p.q), ["Q1", "outro nome do sorteio", "Q2"]);
});
