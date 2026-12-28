const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("./chamadas.js");

const id = (c) => c.repeat(22), G = id("g"), t0 = 1.8e12;
const sala = (nome, criada, x = {}) => ({ criada, pacote: "BR", disputa: "forca", clube: false, estado: "esperando", grupo: G, jogadores: { a: { nome, em: criada } }, ...x });
function nuvem(dados) {
  const lidas = [];
  return { lidas, dados, banco: { ler: async (c) => { lidas.push(c); return dados[c] === "caiu" ? { ok: false, tentarDepois: true } : dados[c] === "recusa" ? { ok: false, tentarDepois: false } : { ok: true, valor: dados[c] ?? null }; } } };
}
const grupos = [{ gid: G, nome: "Turma" }];

test("sinal: fresco enquanto renova, some quando para, mesmo com o relógio do aparelho errado", () => {
  for (const erro of [0, 600000, -600000]) {
    const v = C.criarVigia(), ve = (em, agora) => v("x", t0 + em, t0 + agora + erro);
    ve(0, 1000);
    assert.equal(ve(15000, 16000), true, `renovou, erro ${erro}`);
    assert.equal(ve(15000, 40000), true, `ainda dentro do prazo, erro ${erro}`);
    assert.equal(ve(15000, 62000), false, `parou de renovar, erro ${erro}`);
    assert.equal(ve(70000, 71000), true, `voltou, erro ${erro}`);
  }
  const certo = C.criarVigia();
  assert.equal(certo("x", t0, t0 + 1000), true);
  assert.equal(certo("y", t0, t0 + 600000), false, "sinal velho na primeira leitura");
  // A tela ficou dez minutos parada: o sinal mudou, mas também já é velho.
  assert.equal(certo("x", t0 + 60000, t0 + 600000), false);
});

test("lista só o que dá para aceitar: de outra pessoa, com sinal fresco e sala vazia, do mais antigo para o mais novo", async () => {
  const em = t0 - 5000, n = nuvem({
    [`chamadas/${G}`]: { eu: { sala: id("e"), em }, bia: { sala: id("b"), em }, caio: { sala: id("c"), em }, cheia: { sala: id("d"), em }, velha: { sala: id("f"), em: t0 - 90000 }, estragada: { sala: "x", em }, vazia: { sala: id("h"), em } },
    [`salas/${id("b")}/vivo`]: sala("Bia", t0 - 100), [`salas/${id("c")}/vivo`]: sala("Caio", t0 - 900, { disputa: "alto", clube: true }),
    [`salas/${id("d")}/vivo`]: sala("Davi", t0 - 50, { jogadores: { a: { nome: "Davi" }, b: { nome: "Eva" } } }),
  });
  const c = C.criar({ banco: n.banco, pessoa: () => ({ uid: "eu" }), agora: () => t0 });
  const lista = await c.leitor(grupos)();
  assert.deepEqual(lista.map((d) => [d.nome, d.grupo, d.disputa, d.clube]), [["Caio", "Turma", "alto", true], ["Bia", "Turma", "forca", false]]);
  assert.deepEqual((await c.leitor(grupos, t0 - 500)()).map((d) => d.nome), ["Caio"]);
});

test("a sala é lida uma vez só; sem internet devolve null; grupo de onde a pessoa saiu não atrapalha", async () => {
  const n = nuvem({ [`chamadas/${G}`]: { bia: { sala: id("b"), em: t0 } }, [`salas/${id("b")}/vivo`]: sala("Bia", t0), [`chamadas/${id("o")}`]: "recusa" });
  const c = C.criar({ banco: n.banco, pessoa: () => ({ uid: "eu" }), agora: () => t0 }), ver = c.leitor([...grupos, { gid: id("o"), nome: "Outro" }]);
  assert.equal((await ver()).length, 1);
  assert.equal((await ver()).length, 1);
  assert.equal(n.lidas.filter((x) => x.startsWith("salas/")).length, 1);
  n.dados[`chamadas/${G}`] = "caiu";
  assert.equal(await ver(), null);
});

test("retirar só chega depois de publicar terminar, e visitante não grava nada", async () => {
  const feito = [];
  const banco = { gravar: async (m) => { const [v] = Object.values(m); if (v) await new Promise((r) => setTimeout(r, 20)); feito.push(v ? "publicou" : "retirou"); return { ok: true }; } };
  const c = C.criar({ banco, pessoa: () => ({ uid: "eu" }) });
  c.publicar(G, id("s"));
  await c.retirar(G);
  assert.deepEqual(feito, ["publicou", "retirou"]);
  assert.equal((await C.criar({ banco, pessoa: () => null }).publicar(G, id("s"))).ok, false);
  assert.equal(feito.length, 2);
});

test("desafio de maletas: aparece com o modo e o tema, e sai da lista quando alguém entra", async () => {
  const em = t0 - 5000, mala = (nome, x = {}) => ({ criada: t0 - 100, tema: "messitodosb", disputa: "antigo", grupo: G, jogadores: { a: { nome, em: t0 } }, ...x });
  const n = nuvem({
    [`chamadas/${G}`]: { bia: { sala: `${id("b")}_m`, em }, caio: { sala: `${id("c")}_m`, em }, davi: { sala: `${id("d")}_x`, em } },
    [`malas/${id("b")}/jogo`]: mala("Bia"), [`malas/${id("c")}/jogo`]: mala("Caio", { jogadores: { a: { nome: "Caio" }, b: { nome: "Eva" } } }),
  });
  const lista = await C.criar({ banco: n.banco, pessoa: () => ({ uid: "eu" }), agora: () => t0 }).leitor(grupos)();
  assert.deepEqual(lista, [{ gid: G, grupo: "Turma", sala: id("b"), maletas: true, nome: "Bia", disputa: "antigo", tema: "messitodosb", criada: t0 - 100 }]);
});
