const test = require("node:test"), assert = require("node:assert/strict");
const Som = require("./som.js");

function aparelho(inicial = {}) {
  const guardado = { ...inicial }, vibrou = [];
  let contextos = 0, notas = 0;
  const no = () => ({ connect: (x) => x, frequency: {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, start() { notas++; }, stop() {} });
  const opcoes = { ler: (k, p) => guardado[k] ?? p, guardar: (k, v) => { guardado[k] = v; }, vibrar: (x) => vibrou.push(x), pode: () => true,
    contexto: () => { contextos++; return { currentTime: 0, state: "running", createOscillator: no, createGain: no, destination: {} }; } };
  return { guardado, vibrou, opcoes, conta: () => ({ contextos, notas }) };
}

test("som vem ligado, usa um contexto só e vibra no acerto", () => {
  const a = aparelho(), som = Som.criar(a.opcoes);
  assert.equal(som.ligado(), true);
  som.toque(); som.acerto();
  assert.deepEqual(a.conta(), { contextos: 1, notas: 4 });
  assert.equal(a.vibrou.length, 1);
});

test("desligado não toca nem vibra, e a escolha fica guardada", () => {
  const a = aparelho(), som = Som.criar(a.opcoes);
  assert.equal(som.mudar(), false);
  som.vitoria(); som.giro(1400);
  assert.deepEqual(a.conta(), { contextos: 0, notas: 0 });
  assert.equal(a.vibrou.length, 0);
  assert.equal(Som.criar(a.opcoes).ligado(), false);
});

test("antes do primeiro toque na tela, ou sem áudio no aparelho, o jogo segue sem erro", () => {
  const a = aparelho();
  Som.criar({ ...a.opcoes, pode: () => false }).acerto();
  assert.equal(a.conta().contextos, 0);
  assert.doesNotThrow(() => Som.criar({ ...a.opcoes, contexto: () => { throw new Error("sem áudio"); } }).acerto());
});
