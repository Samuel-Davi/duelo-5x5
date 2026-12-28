const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("./trofeus.js");
const C = require("./confronto.js");
const R = require("./regras.js");

const DIA = 86400000, t0 = Date.UTC(2027, 0, 5, 15);
const jogo = (n, a, b, v, em = t0 + n * DIA) => ({ sala: String(n).padStart(22, "s"), a, b, v, em });

test("mês de Brasília: vira às 3h de Londres, também de um ano para o outro", () => {
  const jan = T.temporada(Date.UTC(2027, 0, 1, 3));
  assert.deepEqual([jan.nome, jan.inicio, jan.fim], ["janeiro", Date.UTC(2027, 0, 1, 3), Date.UTC(2027, 1, 1, 3)]);
  assert.equal(T.temporada(Date.UTC(2027, 0, 1, 2, 59)).nome, "dezembro");
  const dez = T.temporada(Date.UTC(2027, 0, 31, 12), 1);
  assert.deepEqual([dez.nome, dez.fim], ["dezembro", jan.inicio]);
});

test("vitória e derrota com ajuste, sem ficar abaixo de zero", () => {
  const { pessoas, mudou } = T.calcular([jogo(1, "ana", "bia", "a")]);
  assert.deepEqual(mudou.get(jogo(1).sala), { a: 30, b: 0, vale: true, depois: { a: 30, b: 0 }, subiu: {} });
  assert.deepEqual(pessoas.get("bia"), { trofeus: 0, pico: 0, v: 0, d: 1, e: 0 });
  // Ana sobe contra gente diferente; quem a vence ganha o máximo, e ela perde o máximo.
  const subindo = Array.from({ length: 12 }, (_, i) => jogo(i, "ana", `r${i}`, "a"));
  const antes = T.calcular(subindo).pessoas.get("ana").trofeus;
  assert.ok(antes >= 225, String(antes));
  const x = T.calcular([...subindo, jogo(12, "caio", "ana", "a")]).mudou.get(jogo(12).sala);
  assert.deepEqual([x.a, x.b], [45, -40]);
  // Vencer quem está muito abaixo rende menos.
  const y = T.calcular([...subindo, jogo(12, "caio", "ana", "b")]).mudou.get(jogo(12).sala);
  assert.deepEqual([y.a, y.b], [0, 15]);
  assert.deepEqual([T.calcular([jogo(1, "ana", "bia", "-")]).mudou.get(jogo(1).sala).a], [0]);
});

test("só as 3 primeiras partidas do dia entre os mesmos dois valem, em qualquer ordem de chegada", () => {
  const dia = (n, a = "ana", b = "bia") => jogo(n, a, b, "a", t0 + n * 60000);
  const lista = [dia(1), dia(2, "bia", "ana"), dia(3), dia(4), dia(5, "ana", "caio"), jogo(6, "ana", "bia", "a", t0 + DIA)];
  const certo = T.calcular(lista);
  assert.deepEqual(lista.map((p) => certo.mudou.get(p.sala).vale), [true, true, true, false, true, true]);
  assert.equal(certo.pessoas.get("ana").v + certo.pessoas.get("ana").d, 5);
  assert.deepEqual([...T.calcular([...lista].reverse()).pessoas].sort(), [...certo.pessoas].sort());
});

test("arena segue o melhor momento do mês, e a lista só tem quem é do grupo", () => {
  assert.deepEqual([0, 399, 400, 1200, 1999, 5000].map((n) => T.arenaDe(n).nome), ["Várzea", "Várzea", "Estadual", "Continental", "Mundial", "Lenda"]);
  const jogos = [...Array.from({ length: 22 }, (_, i) => jogo(i, "ana", `r${i}`, "a")), jogo(22, "ana", "bia", "b"), jogo(23, "ana", "caio", "b")];
  const { pessoas, mudou } = T.calcular(jogos), lista = T.classificar(pessoas, { ana: { nome: "Ana", em: 1 }, bia: { nome: "Bia", em: 2 }, caio: { nome: "Caio", em: 3 }, davi: { nome: "Davi", em: 4 } });
  assert.deepEqual(lista.map((x) => x.nome).sort(), ["Ana", "Bia", "Caio"]);
  const ana = lista.find((x) => x.uid === "ana");
  assert.ok(ana.trofeus < 400 && ana.pico >= 400);
  assert.equal(ana.arena, "Estadual");
  assert.deepEqual(jogos.map((p) => mudou.get(p.sala).subiu.a), [...Array(21).fill(undefined), "Estadual", undefined, undefined]);
  // Bia e Caio ganharam da mesma pessoa com o ajuste máximo: empatam.
  assert.deepEqual(lista.map((x) => x.posicao), [1, 2, 2]);
});

test("retrospecto da partida ao vivo: conta uma vez, e quem sumiu perde", () => {
  const id = (c) => c.repeat(22), s = [...R.sorteios.values()][0], j = [...s.jogadores.values()][0];
  const eu = { nome: "Ana", time: [], tempo: 0 }, rival = { nome: "Bia", id: id("b"), tempo: 0, time: [{ n: j.nome, s: s.id, v: j.vagas[0] }] };
  const base = { duelo: id("s"), resposta: id("s"), papel: "a", eu, rival, meuId: id("a"), agora: 5 };
  const lista = C.incluir([], base);
  assert.equal(lista[0].v, "b");
  assert.equal(C.incluir(lista, base).length, 1);
  assert.equal(C.incluir([], { ...base, vencedor: "a" })[0].v, "a");
  assert.equal(C.incluir([], { ...base, rival: { ...rival, id: undefined } }).length, 0);
  // Vai para a conta e volta igual.
  const { enviar } = C.juntar(lista, null);
  assert.deepEqual(Object.keys(enviar), [`${id("s")}_${id("s")}`]);
  assert.equal(C.juntar([], enviar).lista.length, 1);
});

test("quem registra depois do outro não tenta gravar o que já está lá", async () => {
  const gravou = [], sala = { donos: { a: "ana", b: "bia" }, vivo: { rodadas: [{ inicio: t0 }] } };
  let registrada = null;
  const banco = {
    ler: async (caminho) => ({ ok: true, valor: caminho.startsWith("salas/") ? sala : registrada }),
    gravar: async (mapa) => {
      gravou.push(mapa);
      if (registrada) return { ok: false, tentarDepois: false };
      registrada = Object.values(mapa)[0];
      return { ok: true };
    },
  };
  const t = T.criar({ banco });
  await t.registrar("g", "s");
  await t.registrar("g", "s");
  assert.equal(gravou.length, 1);
  assert.deepEqual(registrada, { a: "ana", b: "bia", em: t0 });
});

test("maletas e as outras partidas dividem o mesmo limite de 3 por dia", () => {
  const dia = (n, sala = `s${n}`) => ({ sala, a: "ana", b: "bia", v: "a", em: t0 + n * 60000 });
  const lista = [dia(1), dia(2, "s2_m"), dia(3), dia(4, "s4_m")];
  const { mudou } = T.calcular(lista);
  assert.deepEqual(lista.map((p) => mudou.get(p.sala).vale), [true, true, true, false]);
});

test("registro das maletas: lê a partida em malas, grava com _m e conta o vencedor", async () => {
  const M = require("./maletas.js"), L = require("./maletas-vivo.js"), sala = "m".repeat(22), chave = L.chave(sala);
  assert.equal(chave, `${sala}_m`);
  assert.deepEqual([L.daChave(chave), L.daChave(sala), L.daChave(5)], [sala, null, null]);
  // Uma partida inteira, ficando sempre com a primeira maleta.
  const seg = { a: {}, b: {} }, jogo = { criada: 1, tema: "messitodosb", disputa: "forca", primeiro: "a", grupo: "g", gente: M.elenco("messitodosb"), jogadores: { a: { nome: "Ana", em: 1 }, b: { nome: "Bia", em: t0 } }, passos: [] };
  for (let n = 0; n < L.JOGADAS; n++) {
    if (n % 5) { seg.a[n] = `a${n}`; seg.b[n] = `b${n}`; }
    const m = L.montar(sala, jogo, Object.fromEntries(Object.keys(seg.a).map((k) => [k, { a: seg.a[k], b: seg.b[k] }])), "a");
    jogo.passos.push({ n, v: L.jogadaQualquer(m, n, () => 0), por: L.quemJoga("a", n), em: t0 + n });
  }
  const dados = { [`malas/${sala}/jogo`]: jogo, [`malas/${sala}/segredos`]: seg, [`malas/${sala}/donos`]: { a: "ana", b: "bia" }, [`malas/${sala}/jogo/jogadores/b/em`]: t0 };
  const banco = {
    ler: async (c, q) => (c === "trofeus/g" ? { ok: true, valor: dados.trofeus } : c in dados ? { ok: true, valor: dados[c] } : { ok: false, tentarDepois: false }),
    gravar: async (m) => { dados.gravado = m; dados.trofeus = { [chave]: Object.values(m)[0] }; return { ok: true }; },
  };
  const t = T.criar({ banco, ler: (k, x) => x, guardar: () => {} });
  await t.registrar("g", chave);
  assert.deepEqual(dados.gravado, { [`trofeus/g/${chave}`]: { a: "ana", b: "bia", em: t0 } });
  const { mudou } = await t.abrir("g", T.temporada(t0)), v = L.julgar(sala, jogo, seg);
  assert.equal(mudou.get(chave).a > 0, v === "a");
  assert.equal(mudou.get(chave).b > 0, v === "b");
});
