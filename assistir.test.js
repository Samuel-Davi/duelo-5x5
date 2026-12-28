const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("./assistir.js");
const Chamadas = require("./chamadas.js");

const G = "g".repeat(22), S1 = "s".repeat(22), S2 = "t".repeat(22);
const partida = (extra = {}) => ({ estado: "jogando", grupo: G, disputa: "alto", pacote: "BR", clube: false, criada: 1,
  jogadores: { a: { nome: "Ana", em: 1 }, b: { nome: "Bia", em: 2 } }, rodadas: [{ inicio: 10 }, { inicio: 40 }], ...extra });

// Banco de mentira: `dados` é caminho -> valor. Anota o que foi lido e gravado.
function falso(dados = {}) {
  const lidos = [], gravados = [];
  return {
    dados, lidos, gravados,
    ler: async (c) => { lidos.push(c); const v = dados[c]; return v && v.erro ? { ok: false, tentarDepois: v.erro === "rede" } : { ok: true, valor: v === undefined ? null : v }; },
    gravar: async (m) => { gravados.push(m); return { ok: true }; },
  };
}
const lista = (banco, agora = () => 1000, uid = "caio") => A.criar({ banco, pessoa: () => ({ uid }), agora });

test("lista: uma linha por partida, mesmo com o sinal dos dois jogadores", async () => {
  const banco = falso({ [`assistir/${G}`]: { ana: { sala: S1, em: 1000 }, bia: { sala: S1, em: 1000 } }, [`salas/${S1}/vivo`]: partida() });
  assert.deepEqual(await lista(banco).leitor(G)(), [{ sala: S1, nomes: ["Ana", "Bia"], rodada: 2, disputa: "alto" }]);
});

test("lista: ficam de fora a própria partida, a parada, a encerrada, a de outro grupo e o código torto", async () => {
  const salas = { [`salas/${S1}/vivo`]: partida({ estado: "fim" }), [`salas/${S2}/vivo`]: partida({ grupo: "h".repeat(22) }) };
  const banco = falso({ [`assistir/${G}`]: { ana: { sala: S1, em: 1000 }, bia: { sala: S2, em: 1000 }, davi: { sala: "../x", em: 1000 } }, ...salas });
  assert.deepEqual(await lista(banco).leitor(G)(), []);
  banco.dados[`salas/${S1}/vivo`] = partida();
  assert.deepEqual(await lista(banco).leitor(G, S1)(), [], "a sala em que estou");
  assert.deepEqual(await lista(banco, () => 1000, "ana").leitor(G)(), [], "o meu próprio sinal");
});

test("lista: partida sem sinal há mais de 45 s some sozinha", async () => {
  let agora = 1000;
  const banco = falso({ [`assistir/${G}`]: { ana: { sala: S1, em: 1000 } }, [`salas/${S1}/vivo`]: partida() }), ver = lista(banco, () => agora).leitor(G);
  assert.equal((await ver()).length, 1);
  agora += Chamadas.VIVA + 1;
  assert.deepEqual(await ver(), []);
});

test("lista: sem internet devolve null; recusado (saiu do grupo) devolve vazio", async () => {
  assert.equal(await lista(falso({ [`assistir/${G}`]: { erro: "rede" } })).leitor(G)(), null);
  assert.deepEqual(await lista(falso({ [`assistir/${G}`]: { erro: "nao" } })).leitor(G)(), []);
});

test("sinal: só com a partida do grupo correndo e a tela à vista, espaçado, e apaga no fim", () => {
  const feito = [];
  let agora = 0;
  const s = A.sinalizar({ publicar: (g, sala) => feito.push(["publicar", g, sala]), retirar: (g) => feito.push(["retirar", g]) }, S1, () => agora);
  s.olhar(partida({ estado: "esperando" }));
  s.olhar(partida({ grupo: undefined }));
  s.olhar(partida(), false);
  assert.deepEqual(feito, []);
  s.olhar(partida());
  agora += Chamadas.SINAL - 1; s.olhar(partida());
  assert.deepEqual(feito, [["publicar", G, S1]]);
  agora += 1; s.olhar(partida());
  assert.equal(feito.length, 2);
  s.olhar(partida({ estado: "fim" }));
  s.parar();
  assert.deepEqual(feito.slice(2), [["retirar", G]], "retira uma vez só");
});

function clienteDaSala(vivo) {
  const pediu = [];
  return { pediu, vivo,
    lerVivo: async function () { return { ok: true, valor: this.vivo }; },
    lerSegredos: async (_, i) => { pediu.push(`segredos ${i}`); return { ok: true, valor: { a: `a${i}`.padEnd(22, "x"), b: `b${i}`.padEnd(22, "x") } }; },
    lerRevelacao: async (_, i) => { pediu.push(`respostas ${i}`); return { ok: true, lances: { a: { passou: true, em: 1, pena: 0 } }, trava: {} }; },
  };
}

test("plateia: nunca pede as respostas de uma rodada que o rival ainda não pode ver", async () => {
  const c = clienteDaSala(partida({ rodadas: [{ inicio: 10, pronto: { a: 12 } }] })), olhar = A.plateia(c, S1);
  const r = await olhar();
  assert.deepEqual([r.ok, r.rodadas, r.ids.length, Object.keys(r.lances)], [true, 1, 1, []]);
  assert.deepEqual(c.pediu, ["segredos 0"]);
});

test("plateia: pede quando os dois responderam, quando a rodada seguinte começou e no fim, uma vez cada", async () => {
  const c = clienteDaSala(partida({ rodadas: [{ inicio: 10, pronto: { a: 12, b: 13 } }] })), olhar = A.plateia(c, S1);
  await olhar();
  c.vivo = partida({ rodadas: [{ inicio: 10, pronto: { a: 12, b: 13 } }, { inicio: 20 }, { inicio: 50 }] });
  await olhar();
  assert.deepEqual(c.pediu.filter((p) => p.startsWith("respostas")), ["respostas 0", "respostas 1"]);
  c.vivo = { ...c.vivo, estado: "fim" };
  const r = await olhar();
  assert.deepEqual(c.pediu.filter((p) => p.startsWith("respostas")), ["respostas 0", "respostas 1", "respostas 2"]);
  assert.deepEqual([r.ids.length, c.pediu.filter((p) => p.startsWith("segredos")).length], [3, 3]);
});

test("plateia: sem internet e sala que sumiu", async () => {
  assert.deepEqual(await A.plateia({ lerVivo: async () => ({ ok: false, tentarDepois: true }) }, S1)(), { ok: false, rede: true });
  assert.deepEqual(await A.plateia({ lerVivo: async () => ({ ok: true, valor: null }) }, S1)(), { ok: false, rede: false });
});
