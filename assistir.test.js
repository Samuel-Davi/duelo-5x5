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
  assert.deepEqual(await lista(banco).leitor(G)(), [{ sala: S1, nomes: ["Ana", "Bia"], rodada: 2, disputa: "alto", de: [{ uid: "ana" }, { uid: "bia" }] }]);
});

test("lista: ficam de fora a própria partida, a parada, a encerrada e o código torto", async () => {
  const salas = { [`salas/${S1}/vivo`]: partida({ estado: "fim" }), [`salas/${S2}/vivo`]: partida({ estado: "esperando" }) };
  const banco = falso({ [`assistir/${G}`]: { ana: { sala: S1, em: 1000 }, bia: { sala: S2, em: 1000 }, davi: { sala: "../x", em: 1000 } }, ...salas });
  assert.deepEqual(await lista(banco).leitor(G)(), []);
  banco.dados[`salas/${S1}/vivo`] = partida();
  assert.deepEqual(await lista(banco).leitor(G, S1)(), [], "a sala em que estou");
  assert.deepEqual(await lista(banco, () => 1000, "ana").leitor(G)(), [], "o meu próprio sinal");
});

test("lista: mostra a partida de outro grupo e a amistosa, com quem avisou e o lado, e marca a que vale troféus", async () => {
  const salas = { [`salas/${S1}/vivo`]: partida({ grupo: "h".repeat(22) }), [`salas/${S2}/vivo`]: partida({ grupo: undefined, comp: true, criada: 2 }) };
  const banco = falso({ [`assistir/${G}`]: { ana: { sala: S1, em: 1000, lado: "a" }, bia: { sala: S1, em: 1000, lado: "b" }, caco: { sala: S2, em: 1000, lado: "a" } }, ...salas });
  assert.deepEqual(await lista(banco).leitor(G)(), [
    { sala: S1, nomes: ["Ana", "Bia"], rodada: 2, disputa: "alto", de: [{ uid: "ana", lado: "a" }, { uid: "bia", lado: "b" }] },
    { sala: S2, nomes: ["Ana", "Bia"], rodada: 2, disputa: "alto", de: [{ uid: "caco", lado: "a" }], comp: true },
  ]);
});

test("lista: no máximo 12 partidas, as que apareceram primeiro", async () => {
  const codigo = (i) => String(i).padStart(22, "z"), dados = { [`assistir/${G}`]: {} };
  const entra = (i, criada) => { dados[`assistir/${G}`][`u${i}`] = { sala: codigo(i), em: 1000 }; dados[`salas/${codigo(i)}/vivo`] = partida({ criada }); };
  for (let i = 0; i < 12; i++) entra(i, 100 + i);
  const banco = falso(dados), ver = lista(banco).leitor(G);
  assert.equal((await ver()).length, 12);
  // Uma partida mais antiga que só aparece depois não toma o lugar de quem já estava na lista.
  entra(12, 1);
  let achadas = await ver();
  assert.deepEqual([achadas.length, achadas.some((p) => p.sala === codigo(12))], [12, false]);
  delete banco.dados[`assistir/${G}`].u0;
  achadas = await ver();
  assert.deepEqual([achadas.length, achadas.some((p) => p.sala === codigo(12))], [12, true]);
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
    assert.deepEqual(await lista(bancoDe(maletas(ate))).leitor(G)(), [{ sala: MALA, nomes: ["Ana", "Bia"], rodada, disputa: "alto", de: [{ uid: "ana" }, { uid: "bia" }], maletas: true }], `${ate} jogadas`);
  }
});

test("lista: maletas de outro grupo ou amistosa também aparecem", async () => {
  for (const extra of [{ grupo: "h".repeat(22) }, { grupo: undefined }]) assert.equal((await lista(bancoDe(maletas(3, extra))).leitor(G)()).length, 1);
});

test("lista: maletas encerrada, sem adversário, de versão nova ou minha fica de fora", async () => {
  const semB = maletas(0); delete semB.jogadores.b;
  for (const jogo of [maletas(25), semB, { ...maletas(3), tema: "naoexiste" }, undefined]) assert.deepEqual(await lista(bancoDe(jogo)).leitor(G)(), []);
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

test("olho: um grupo por vez a cada 5 s, somando o último de cada um", async () => {
  const feito = [], vistos = [], quantos = { g1: 2, g2: 1 };
  let agora = 0, grupos = [];
  const o = A.contar({ quantos: (g, s) => { assert.equal(s, S1); return async () => { feito.push(g); return quantos[g]; }; } }, S1, () => grupos, (n) => vistos.push(n), () => agora);
  const olhar = async (...x) => { o.olhar(...x); await new Promise((pronto) => setImmediate(pronto)); };
  await olhar("esperando");
  await olhar("jogando");
  assert.deepEqual(feito, [], "ainda sem grupo avisado");
  grupos = ["g1", "g2"];
  await olhar("jogando", false);
  assert.deepEqual(feito, []);
  await olhar("jogando");
  agora += A.OLHO - 1; await olhar("jogando");
  assert.deepEqual([feito, vistos.at(-1)], [["g1"], 2]);
  agora += 1; await olhar("jogando");
  assert.deepEqual([feito, vistos.at(-1)], [["g1", "g2"], 3]);
  quantos.g1 = null; agora += A.OLHO; await olhar("jogando");
  assert.equal(vistos.at(-1), 3, "sem internet, fica o que estava");
  grupos = ["g2"]; agora += A.OLHO; await olhar("jogando");
  assert.equal(vistos.at(-1), 1, "grupo que saiu do aviso deixa de somar");
  await olhar("fim");
  assert.equal(vistos.at(-1), 0);
  o.parar();
});

// ---------- O aviso de quem joga ----------
const G2 = "h".repeat(22), AGORA = { ".sv": "timestamp" };
function jogador(extra = {}) {
  const banco = falso({ "meus_grupos/ana": { [G]: "dentro", [G2]: "dentro", geral: "dentro", ["i".repeat(22)]: "saiu" } });
  const eu = { uid: "ana", termos: 7, ...extra.eu };
  let agora = 0;
  const recusados = new Set();
  banco.gravar = async (m) => {
    if (banco.semRede) return { ok: false, tentarDepois: true };
    if (Object.keys(m).some((c) => m[c] !== null && recusados.has(c.split("/")[1]))) return { ok: false, tentarDepois: false };
    banco.gravados.push(m);
    return { ok: true };
  };
  const t = A.transmitir({ banco, pessoa: () => eu, sala: extra.sala || S1, lado: "lado" in extra ? extra.lado : "a", relogio: () => agora });
  const olhar = async (estado = "jogando", visivel = true, grupo = G) => { t.olhar(estado, visivel, grupo); await t.pronto(); };
  return { banco, eu, t, olhar, recusados, passar: (ms = Chamadas.SINAL) => { agora += ms; } };
}
const avisos = (grupos, valor) => Object.fromEntries(grupos.map((g) => [`assistir/${g}/ana`, valor]));

test("aviso: a todos os grupos num pedido só, sem o geral, a cada 15 s e com a tela à vista", async () => {
  const j = jogador();
  await j.olhar("esperando");
  await j.olhar("jogando", false);
  assert.deepEqual(j.banco.gravados, []);
  await j.olhar();
  assert.deepEqual(j.banco.gravados, [{ ...avisos([G, G2], { sala: S1, em: AGORA, lado: "a" }), "torcida/ana": null }]);
  assert.deepEqual(j.t.grupos(), [G, G2]);
  j.passar(Chamadas.SINAL - 1); await j.olhar();
  assert.equal(j.banco.gravados.length, 1);
  j.passar(1); await j.olhar();
  assert.deepEqual(j.banco.gravados[1], avisos([G, G2], { sala: S1, em: AGORA, lado: "a" }), "a sobra só é apagada no começo");
  assert.equal(j.banco.lidos.filter((c) => c === "meus_grupos/ana").length, 1);
});

test("aviso: sem os termos novos, só o grupo da sala, sem lado; sem grupo na sala, nada", async () => {
  const j = jogador({ eu: { termos: 6 } });
  await j.olhar();
  assert.deepEqual(j.banco.gravados, [avisos([G], { sala: S1, em: AGORA })]);
  const s = jogador({ eu: { termos: 6 } });
  await s.olhar("jogando", true, null);
  assert.deepEqual([s.banco.gravados, s.banco.lidos], [[], []]);
});

test("aviso: opção desligada não grava; desligar no meio retira", async () => {
  const d = jogador({ eu: { fechada: true } });
  await d.olhar();
  assert.deepEqual(d.banco.gravados, []);
  const j = jogador();
  await j.olhar();
  j.eu.fechada = true; j.passar(); await j.olhar();
  assert.deepEqual(j.banco.gravados.at(-1), avisos([G, G2], null));
  assert.deepEqual(j.t.grupos(), []);
});

test("aviso: um grupo recusado não derruba os outros", async () => {
  const j = jogador();
  j.recusados.add(G2);
  // Ao reler, Ana já não está no grupo recusado.
  const antes = j.banco.ler;
  let leituras = 0;
  j.banco.ler = async (c) => (c === "meus_grupos/ana" && ++leituras > 1 ? { ok: true, valor: { [G]: "dentro" } } : antes(c));
  await j.olhar();
  assert.deepEqual(j.banco.gravados, [{ ...avisos([G], { sala: S1, em: AGORA, lado: "a" }), "torcida/ana": null }]);
});

test("aviso: adversário sem aparecer (recusado em tudo que não é o grupo da sala) cai para o grupo da sala; recusado ali, desiste calado", async () => {
  const j = jogador();
  j.recusados.add(G2);
  await j.olhar();
  assert.deepEqual(j.banco.gravados, [{ ...avisos([G], { sala: S1, em: AGORA, lado: "a" }), "torcida/ana": null }]);
  j.passar(); await j.olhar();
  assert.deepEqual(j.banco.gravados[1], avisos([G], { sala: S1, em: AGORA, lado: "a" }));
  j.recusados.add(G);
  j.passar(); await j.olhar();
  assert.deepEqual(j.banco.gravados.at(-1), avisos([G], null), "retira o que tinha posto");
  const n = j.banco.gravados.length;
  j.recusados.clear(); j.passar(); await j.olhar();
  assert.equal(j.banco.gravados.length, n, "nesta partida, não tenta mais");
});

test("aviso: sem internet não desiste", async () => {
  const j = jogador();
  j.banco.semRede = true;
  await j.olhar();
  j.banco.semRede = false; j.passar(); await j.olhar();
  assert.equal(j.banco.gravados.length, 1);
});

test("aviso: no fim, um pedido só tira o aviso, a plateia e a torcida; parar só retira o aviso", async () => {
  const j = jogador();
  await j.olhar();
  await j.olhar("fim");
  assert.deepEqual(j.banco.gravados.at(-1), { ...avisos([G, G2], null), [`plateia/${G}/${S1}`]: null, [`plateia/${G2}/${S1}`]: null, "torcida/ana": null });
  await j.olhar("fim");
  j.t.parar(); await j.t.pronto();
  assert.equal(j.banco.gravados.length, 2);
  const p = jogador();
  await p.olhar();
  p.t.parar(); await p.t.pronto();
  assert.deepEqual(p.banco.gravados.at(-1), avisos([G, G2], null));
});

test("presença: quem segue um jogador grava o j, e leva a torcida que mandou ao anterior", async () => {
  const banco = falso({ [`plateia_chaves/${G}/caio`]: { sala: S2, chave: "v".repeat(22), j: "bia" } });
  const p = lista(banco).presenca(G, S1, "ana");
  await p.marcar();
  const [primeiro] = banco.gravados, { chave } = primeiro[`plateia_chaves/${G}/caio`];
  assert.deepEqual(primeiro, { [`plateia/${G}/${S2}/${"v".repeat(22)}`]: null, "torcida/bia/caio": null, [`plateia_chaves/${G}/caio`]: { sala: S1, chave, j: "ana" }, [`plateia/${G}/${S1}/${chave}`]: AGORA });
  await p.sair();
  assert.deepEqual(banco.gravados.at(-1), { [`plateia/${G}/${S1}/${chave}`]: null, [`plateia_chaves/${G}/caio`]: null, "torcida/ana/caio": null });
});

// ---------- Vitrine ----------
const COD = "c".repeat(22), VIT = `${COD}_s`;
const vitrine = (extra = {}) => ({ tipo: "nomes", criada: 3, nome: "Ana", rival: { nome: "Zé Prancheta", robo: true, nivel: 60 }, disputa: "alto", comp: "vale", rodadas: [{ s: "fla19", a: { m: "tempo" } }, { s: "san00" }], ...extra });
const bancoDaVitrine = (v) => falso({ [`assistir/${G}`]: { ana: { sala: VIT, em: 1000 } }, [`vitrine/ana/${COD}`]: v });

test("lista: a partida de vitrine aparece com o robô, o tipo e a rodada", async () => {
  assert.deepEqual(await lista(bancoDaVitrine(vitrine())).leitor(G)(), [{ sala: VIT, nomes: ["Ana", "Zé Prancheta"], rodada: 2, disputa: "alto", de: [{ uid: "ana" }], comp: true }]);
  const treino = (await lista(bancoDaVitrine(vitrine({ comp: "treino" }))).leitor(G)())[0];
  assert.deepEqual([treino.treino, treino.comp], [true, undefined]);
  const pc = (await lista(bancoDaVitrine(vitrine({ comp: undefined, tipo: "maletas", rodadas: undefined, rival: { nome: "Computador", robo: true } }))).leitor(G)())[0];
  assert.deepEqual(pc, { sala: VIT, nomes: ["Ana", "Computador"], rodada: 1, disputa: "alto", de: [{ uid: "ana" }], maletas: true });
});

test("lista: vitrine encerrada, sumida ou torta fica de fora", async () => {
  for (const v of [vitrine({ fim: "saiu" }), vitrine({ fim: "acabou" }), undefined, { tipo: "outro" }]) assert.deepEqual(await lista(bancoDaVitrine(v)).leitor(G)(), []);
});

test("plateia da vitrine: o estado arrumado; sumiu depois de vista, a partida acabou", async () => {
  const banco = bancoDaVitrine(vitrine({ rodadas: { 1: { s: "san00" } } })), olhar = A.plateiaDeVitrine(banco, "ana", COD);
  let r = await olhar();
  assert.deepEqual([r.ok, r.estado.rodadas], [true, [null, { s: "san00" }]]);
  banco.dados[`vitrine/ana/${COD}`] = undefined;
  assert.deepEqual(await olhar(), { ok: false, rede: false, sumiu: true });
  banco.dados[`vitrine/ana/${COD}`] = { erro: "rede" };
  assert.deepEqual(await olhar(), { ok: false, rede: true, sumiu: false });
  assert.deepEqual(await A.plateiaDeVitrine(bancoDaVitrine(undefined), "ana", COD)(), { ok: false, rede: false, sumiu: false });
});

test("aviso da vitrine: só com os termos novos, sem lado", async () => {
  const j = jogador({ sala: VIT, lado: null });
  await j.olhar("jogando", true, null);
  assert.deepEqual(j.banco.gravados, [{ ...avisos([G, G2], { sala: VIT, em: AGORA }), "torcida/ana": null }]);
  assert.equal(await j.t.comGrupos(), true);
  const velho = jogador({ sala: VIT, lado: null, eu: { termos: 6 } });
  await velho.olhar("jogando", true, G);
  assert.deepEqual([velho.banco.gravados, await velho.t.comGrupos()], [[], false]);
  assert.equal(await jogador({ sala: VIT, eu: { fechada: true } }).t.comGrupos(), false);
  const sozinho = jogador({ sala: VIT });
  sozinho.banco.dados["meus_grupos/ana"] = { geral: "dentro" };
  assert.equal(await sozinho.t.comGrupos(), false);
});

// ---------- A torcida ----------
const dado = (m) => Object.entries(m).find(([c]) => c.startsWith("torcida/") && m[c]);

test("torcer: entra na plateia seguindo o jogador e manda uma das quatro, com o nome do grupo", async () => {
  const banco = falso({ [`membros/${G}/caio/nome`]: "Caio" }), p = lista(banco).presenca(G, S1, "ana");
  assert.deepEqual(await p.mandar("palmas"), { ok: true });
  const { chave } = banco.gravados[0][`plateia_chaves/${G}/caio`];
  assert.deepEqual(banco.gravados[0][`plateia_chaves/${G}/caio`], { sala: S1, chave, j: "ana" });
  assert.deepEqual(banco.gravados[1], { "torcida/ana/caio": { r: "palmas", nome: "Caio", g: G, sala: S1, em: AGORA } });
  assert.equal((await p.mandar("vaia")).ok, false, "fora das quatro nem vai ao banco");
  assert.equal(banco.gravados.length, 2);
  banco.gravar = async (m) => { banco.gravados.push(m); return { ok: false, tentarDepois: true }; };
  assert.deepEqual(await p.mandar("vai"), { ok: false });
});

test("torcer: trocar de jogador apaga a torcida do anterior no mesmo pedido", async () => {
  const banco = falso({ [`membros/${G}/caio/nome`]: "Caio" }), p = lista(banco).presenca(G, S1, "ana");
  await p.mandar("palmas");
  const { chave } = banco.gravados[0][`plateia_chaves/${G}/caio`];
  banco.dados[`plateia_chaves/${G}/caio`] = { sala: S1, chave, j: "ana" };
  p.seguir("bia");
  await p.mandar("calma");
  assert.deepEqual(banco.gravados[2], { "torcida/ana/caio": null, [`plateia_chaves/${G}/caio`]: { sala: S1, chave, j: "bia" }, [`plateia/${G}/${S1}/${chave}`]: AGORA });
  assert.equal(dado(banco.gravados[3])[0], "torcida/bia/caio");
});

test("torcer: quem sai logo depois deixa a torcida chegar; mais tarde sai tudo", async () => {
  let agora = 100000;
  const banco = falso({ [`membros/${G}/caio/nome`]: "Caio" }), p = lista(banco, () => agora).presenca(G, S1, "ana");
  await p.mandar("palmas");
  const { chave } = banco.gravados[0][`plateia_chaves/${G}/caio`];
  agora += 3000;
  await p.sair();
  assert.deepEqual(banco.gravados.at(-1), { [`plateia/${G}/${S1}/${chave}`]: null });
  const q = lista(banco, () => agora).presenca(G, S1, "ana");
  await q.mandar("vai");
  agora += 11000;
  await q.sair();
  assert.equal(banco.gravados.at(-1)["torcida/ana/caio"], null);
  assert.equal(banco.gravados.at(-1)[`plateia_chaves/${G}/caio`], null);
});

const de = (nome, r, em, sala = S1) => ({ r, nome, g: G, sala, em });
test("receber: uma de cada vez, as 3 mais novas, sem repetidas, de outra sala ou desconhecidas", async () => {
  let agora = 0;
  const banco = falso({ "torcida/ana": { bia: de("Bia", "vai", 1000), caio: de("Caio", "palmas", 2000), velho: de("Zeca", "palmas", 1, S2), mau: de("Mau", "vaia", 3000) } });
  const r = A.receber({ banco, uid: () => "ana", sala: S1, relogio: () => agora });
  await r.olhar();
  assert.deepEqual([r.proxima(), r.proxima(), r.proxima()], [{ nome: "Bia", frase: "Vai!" }, { nome: "Caio", frase: "Palmas" }, null]);
  agora += A.OLHO - 1; await r.olhar();
  assert.equal(banco.lidos.length, 1, "lê a cada 5 s");
  agora += 1; await r.olhar();
  assert.equal(r.proxima(), null, "a mesma torcida não repete");
  // Apagou e gravou de novo antes dos 5 s: não vale.
  banco.dados["torcida/ana"] = { bia: de("Bia", "golaco", 3000) };
  agora += A.OLHO; await r.olhar();
  assert.equal(r.proxima(), null);
  banco.dados["torcida/ana"] = { a: de("A", "vai", 9001), b: de("B", "vai", 9002), c: de("C", "vai", 9003), d: de("D", "vai", 9004) };
  agora += A.OLHO; await r.olhar();
  assert.deepEqual([r.proxima().nome, r.proxima().nome, r.proxima().nome, r.proxima()], ["B", "C", "D", null]);
});

test("receber: o resumo da rodada diz quem torceu, uma vez", async () => {
  let agora = 0;
  const banco = falso(), r = A.receber({ banco, uid: () => "ana", sala: S1, relogio: () => agora });
  const chega = async (x) => { banco.dados["torcida/ana"] = x; agora += A.OLHO; await r.olhar(); };
  assert.equal(r.resumo(), "");
  await chega({ bia: de("Bia", "vai", 1000) });
  assert.equal(r.resumo(), "Bia torceu por você");
  assert.equal(r.resumo(), "");
  await chega({ bia: de("Bia", "vai", 9000), caio: de("Caio", "calma", 9500) });
  assert.equal(r.resumo(), "Bia e Caio torceram por você");
  await chega({ bia: de("Bia", "vai", 20000), caio: de("Caio", "calma", 20001), d: de("Duda", "vai", 20002), e: de("Edu", "vai", 20003) });
  assert.equal(r.resumo(), "Bia, Caio, Duda e Edu torceram por você", "o resumo conta todos, mesmo quem não coube na fila");
});
