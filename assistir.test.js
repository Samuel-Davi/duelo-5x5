const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("./assistir.js");
const Chamadas = require("./chamadas.js");
const L = require("./maletas-vivo.js"), M = require("./maletas.js");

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

// ---------- Maletas ----------
const MALA = L.chave(S1), par = (n) => ({ a: `a${n}`.padEnd(22, "x"), b: `b${n}`.padEnd(22, "x") });
// Uma partida de maletas com as `ate` primeiras jogadas, sempre a primeira escolha que vale.
function maletas(ate, extra = {}) {
  const jogo = { criada: 1, tema: "messitodosb", disputa: "alto", primeiro: "a", grupo: G, gente: M.elenco("messitodosb"), jogadores: { a: { nome: "Ana", em: 1 }, b: { nome: "Bia", em: 2 } }, ...extra };
  const segredos = Object.fromEntries(Array.from({ length: L.JOGADAS }, (_, n) => [n, par(n)])), passos = [];
  for (let n = 0; n < ate; n++) passos.push({ n, v: L.jogadaQualquer(L.montar(S1, { ...jogo, passos }, segredos, "a"), n, () => 0), por: L.quemJoga(jogo.primeiro, n), em: 3 + n });
  return ate ? { ...jogo, passos } : jogo;
}
const bancoDe = (jogo) => falso({ [`assistir/${G}`]: { ana: { sala: MALA, em: 1000 }, bia: { sala: MALA, em: 1000 } }, [`malas/${S1}/jogo`]: jogo, [`malas/${S1}/jogo/passos`]: jogo && jogo.passos });

test("lista: a partida de maletas aparece com o tipo e a rodada", async () => {
  for (const [ate, rodada] of [[0, 1], [4, 1], [5, 2], [24, 5]]) {
    assert.deepEqual(await lista(bancoDe(maletas(ate))).leitor(G)(), [{ sala: MALA, nomes: ["Ana", "Bia"], rodada, disputa: "alto", maletas: true }], `${ate} jogadas`);
  }
});

test("lista: maletas encerrada, de outro grupo, sem adversário, de versão nova ou minha fica de fora", async () => {
  const semB = maletas(0); delete semB.jogadores.b;
  for (const jogo of [maletas(25), maletas(3, { grupo: "h".repeat(22) }), semB, { ...maletas(3), tema: "naoexiste" }, undefined]) assert.deepEqual(await lista(bancoDe(jogo)).leitor(G)(), []);
  assert.deepEqual(await lista(bancoDe(maletas(3))).leitor(G, [undefined, MALA])(), [], "a sala em que estou");
});

test("lista: a lista de jogadores das maletas, que é grande, só é lida uma vez", async () => {
  const banco = bancoDe(maletas(3)), ver = lista(banco).leitor(G);
  await ver(); await ver(); await ver();
  assert.equal(banco.lidos.filter((c) => c === `malas/${S1}/jogo`).length, 1);
  assert.equal(banco.lidos.filter((c) => c === `malas/${S1}/jogo/passos`).length, 2);
});

function redeDeMaletas(sumidos = []) {
  const pediu = [];
  return { pediu, sumidos, lerSegredos: async (_, n) => { pediu.push(n); return sumidos.includes(n) ? null : par(n); } };
}

test("plateia das maletas: vê cada jogada depois de feita, sem pedir segredo de maleta fechada", async () => {
  const banco = bancoDe(maletas(2)), rede = redeDeMaletas(), olhar = A.plateiaDeMaletas({ banco, rede }, S1);
  let r = await olhar();
  assert.deepEqual([r.ok, r.feitas, r.fim, rede.pediu], [true, 2, false, [1]]);
  assert.equal(r.m.rodadas[0].a.length, 1);
  const inteira = maletas(25);
  banco.dados[`malas/${S1}/jogo/passos`] = inteira.passos;
  r = await olhar();
  assert.deepEqual([r.feitas, r.fim, r.m.rodadas.length], [25, true, 5]);
  assert.equal(new Set(rede.pediu).size, rede.pediu.length, "cada segredo uma vez só");
  const segredos = Object.fromEntries(Array.from({ length: 25 }, (_, n) => [n, par(n)]));
  assert.deepEqual(r.m, L.montar(S1, inteira, segredos, "a"), "a mesma partida que os jogadores veem");
});

test("plateia das maletas: sem um segredo, para na jogada anterior e completa depois", async () => {
  const banco = bancoDe(maletas(7)), rede = redeDeMaletas([2]), olhar = A.plateiaDeMaletas({ banco, rede }, S1);
  assert.equal((await olhar()).feitas, 2);
  rede.sumidos.length = 0;
  assert.equal((await olhar()).feitas, 7);
});

test("plateia das maletas: sem internet, sala que sumiu e lista que não se entende", async () => {
  const rede = redeDeMaletas(), ver = (jogo) => A.plateiaDeMaletas({ banco: bancoDe(jogo), rede }, S1)();
  assert.deepEqual(await ver({ erro: "rede" }), { ok: false, rede: true });
  assert.deepEqual(await ver(undefined), { ok: false, rede: false });
  assert.deepEqual(await ver({ ...maletas(3), gente: "torta" }), { ok: false, rede: false });
});

// ---------- O olho: quantas pessoas estão assistindo ----------
const sinais = (m) => Object.keys(m).filter((c) => c.startsWith("plateia/"));

test("presença: um código sorteado, que não é o uid; depois só renova o sinal e apaga tudo ao sair", async () => {
  const banco = falso(), p = lista(banco).presenca(G, S1);
  await p.marcar();
  const [primeiro] = banco.gravados, chave = primeiro[`plateia_chaves/${G}/caio`].chave;
  assert.match(chave, /^[a-z0-9]{22}$/);
  assert.deepEqual(primeiro, { [`plateia_chaves/${G}/caio`]: { sala: S1, chave }, [`plateia/${G}/${S1}/${chave}`]: { ".sv": "timestamp" } });
  await p.marcar();
  assert.deepEqual(banco.gravados[1], { [`plateia/${G}/${S1}/${chave}`]: { ".sv": "timestamp" } });
  await p.sair();
  assert.deepEqual(banco.gravados[2], { [`plateia/${G}/${S1}/${chave}`]: null, [`plateia_chaves/${G}/caio`]: null });
  await p.marcar();
  await p.sair();
  assert.equal(banco.gravados.length, 3, "depois de sair, não volta");
});

test("presença: leva junto o sinal que ficou de outra vez, para a pessoa não contar em dobro", async () => {
  const banco = falso({ [`plateia_chaves/${G}/caio`]: { sala: S2, chave: "v".repeat(22) } });
  await lista(banco).presenca(G, S1).marcar();
  assert.equal(banco.gravados[0][`plateia/${G}/${S2}/${"v".repeat(22)}`], null);
  assert.equal(sinais(banco.gravados[0]).length, 2);
});

test("presença: sem internet não grava, e quem nunca entrou não apaga nada", async () => {
  const banco = falso({ [`plateia_chaves/${G}/caio`]: { erro: "rede" } }), p = lista(banco).presenca(G, S1);
  await p.marcar();
  await p.sair();
  assert.deepEqual(banco.gravados, []);
});

test("contagem: só os sinais frescos; sem internet devolve null", async () => {
  let agora = 100000;
  const banco = falso({ [`plateia/${G}/${S1}`]: { a: agora, b: agora - Chamadas.VIVA - 1, c: "torto" } });
  const contar = lista(banco, () => agora).quantos(G, S1);
  assert.equal(await contar(), 1);
  agora += Chamadas.VIVA + 1;
  assert.equal(await contar(), 0, "quem parou de renovar deixa de contar");
  banco.dados[`plateia/${G}/${S1}`] = { erro: "rede" };
  assert.equal(await contar(), null);
});

test("olho: pergunta só com a partida correndo e a tela à vista, espaçado, e limpa no fim", async () => {
  const feito = [], vistos = [];
  let agora = 0, quantos = 2;
  const o = A.contar({ quantos: (g, s) => { assert.deepEqual([g, s], [G, S1]); return async () => { feito.push("perguntou"); return quantos; }; }, limpar: () => feito.push("limpou") }, S1, (n) => vistos.push(n), () => agora);
  const olhar = async (...x) => { o.olhar(...x); await new Promise((pronto) => setImmediate(pronto)); };
  await olhar(partida({ estado: "esperando" }));
  await olhar(partida({ grupo: undefined }));
  await olhar(partida(), false);
  assert.deepEqual(feito, []);
  await olhar(partida());
  agora += A.OLHO - 1; await olhar(partida());
  assert.deepEqual([feito, vistos.at(-1)], [["perguntou"], 2]);
  agora += 1; quantos = null; await olhar(partida());
  assert.equal(vistos.at(-1), 2, "sem internet, fica o que estava");
  await olhar(partida({ estado: "fim" }));
  await olhar(partida({ estado: "fim" }));
  assert.equal(vistos.at(-1), 0);
  assert.deepEqual(feito.slice(2), ["limpou"], "limpa uma vez só");
  o.parar();
  assert.equal(feito.length, 3);
});
