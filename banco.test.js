const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("./banco.js");

const SEGREDO = "tok.en-secreto";
// Banco falso: devolve as respostas na ordem e guarda os pedidos.
function falso(...respostas) {
  const pedidos = [];
  const buscar = async (url, o) => {
    pedidos.push({ url, ...o });
    const r = respostas.length > 1 ? respostas.shift() : respostas[0];
    if (r instanceof Error) throw r;
    return { ok: r[0] < 400, status: r[0], json: async () => { if (r[1] === undefined) throw new SyntaxError("vazio"); return r[1]; } };
  };
  return { pedidos, buscar };
}
const NEGADO = [401, { error: "Permission denied" }], VENCIDO = [401, { error: "Auth token is expired" }];
const fixo = (valor) => { const usos = []; return { usos, token: async (renovar) => { usos.push(Boolean(renovar)); return valor; } }; };

test("gravar manda um único PATCH na raiz", async () => {
  const f = falso([200, {}]), b = B.criar({ url: "https://x.test/", buscar: f.buscar, token: fixo(SEGREDO).token });
  const mapa = { "historico/u/a_b": "{}", "votos/u/fla09/ze": null };
  assert.deepEqual(await b.gravar(mapa), { ok: true });
  assert.equal(f.pedidos.length, 1);
  const [p] = f.pedidos;
  assert.equal(p.method, "PATCH");
  assert.deepEqual(JSON.parse(p.body), mapa);
  assert.equal(new URL(p.url).pathname, "/.json");
  assert.equal(new URL(p.url).searchParams.get("auth"), SEGREDO);
  assert.equal(p.credentials, "omit");
  assert.equal(p.referrerPolicy, "no-referrer");
});
test("gravar nada não chama o banco", async () => {
  const f = falso(new Error("não devia chamar")), b = B.criar({ url: "https://x.test", buscar: f.buscar });
  assert.deepEqual(await b.gravar({}), { ok: true });
  assert.equal(f.pedidos.length, 0);
});
test("ler devolve o valor, com caminho e consulta escapados", async () => {
  const f = falso([200, { a: 1 }]), b = B.criar({ url: "https://x.test", buscar: f.buscar });
  assert.deepEqual(await b.ler("historico/u 1/a?b", { orderBy: "$key", limitToFirst: 60, shallow: true }), { ok: true, valor: { a: 1 } });
  assert.equal(f.pedidos[0].url, "https://x.test/historico/u%201/a%3Fb.json?orderBy=%22%24key%22&limitToFirst=60&shallow=true");
  assert.equal(f.pedidos[0].method, "GET");
});
test("vazio não é erro, e erro não parece vazio", async () => {
  assert.deepEqual(await B.criar({ url: "https://x.test", buscar: falso([200, null]).buscar }).ler("x"), { ok: true, valor: null });
  assert.deepEqual(await B.criar({ url: "https://x.test", buscar: falso(NEGADO).buscar }).ler("x"), { ok: false, tentarDepois: false });
  // Página de login de rede pública: responde 200 com HTML.
  assert.deepEqual(await B.criar({ url: "https://x.test", buscar: falso([200, undefined]).buscar }).ler("x"), { ok: false, tentarDepois: true });
});
test("visitante chama sem token", async () => {
  for (const token of [undefined, async () => null]) {
    const f = falso([200, 1]), b = B.criar({ url: "https://x.test", buscar: f.buscar, token });
    await b.ler("duelos/x");
    assert.doesNotMatch(f.pedidos[0].url, /auth/);
  }
  const f = falso(NEGADO), b = B.criar({ url: "https://x.test", buscar: f.buscar, token: async () => null });
  assert.deepEqual(await b.gravar({ x: 1 }), { ok: false, tentarDepois: false });
  assert.equal(f.pedidos.length, 1, "sem token não há o que renovar");
});
test("token vencido é renovado e o pedido repetido uma única vez; recusa das regras não", async () => {
  const f = falso(VENCIDO, [200, {}]), t = fixo(SEGREDO), b = B.criar({ url: "https://x.test", buscar: f.buscar, token: t.token });
  assert.deepEqual(await b.gravar({ x: 1 }), { ok: true });
  assert.deepEqual(t.usos, [false, true]);
  const g = falso(NEGADO), u = fixo(SEGREDO), c = B.criar({ url: "https://x.test", buscar: g.buscar, token: u.token });
  assert.deepEqual(await c.gravar({ x: 1 }), { ok: false, tentarDepois: false });
  // O banco responde 401 também quando as regras recusam: o token está bom, e repetir só duplica o erro.
  assert.equal(g.pedidos.length, 1);
  assert.deepEqual(u.usos, [false]);
  // Token ainda vencido depois de renovar: o dado fica na fila.
  assert.deepEqual(await B.criar({ url: "https://x.test", buscar: falso(VENCIDO).buscar, token: fixo(SEGREDO).token }).gravar({ x: 1 }), { ok: false, tentarDepois: true });
});
test("sem internet, banco lento ou fora do ar: tentar depois", async () => {
  for (const r of [new TypeError("Failed to fetch"), [500, {}], [503, undefined], [429, {}], [402, {}]]) {
    const b = B.criar({ url: "https://x.test", buscar: falso(r).buscar, token: fixo(SEGREDO).token });
    assert.deepEqual(await b.gravar({ x: 1 }), { ok: false, tentarDepois: true });
    assert.deepEqual(await b.ler("x"), { ok: false, tentarDepois: true });
  }
  assert.deepEqual(await B.criar({ url: "https://x.test", buscar: falso([400, {}]).buscar }).gravar({ x: 1 }), { ok: false, tentarDepois: false });
});
test("quem tem conta mas está sem token não vira visitante", async () => {
  const f = falso([200, 1]), b = B.criar({ url: "https://x.test", buscar: f.buscar, token: async () => { throw new Error(SEGREDO); } });
  assert.deepEqual(await b.gravar({ x: 1 }), { ok: false, tentarDepois: true });
  assert.equal(f.pedidos.length, 0);
});
test("o token nunca aparece no resultado nem em erro", async () => {
  for (const r of [new Error(`falhou https://x.test/?auth=${SEGREDO}`), [401, { error: `token ${SEGREDO}` }], [500, { error: SEGREDO }]]) {
    const b = B.criar({ url: "https://x.test", buscar: falso(r).buscar, token: fixo(SEGREDO).token });
    for (const s of [await b.ler("x"), await b.gravar({ x: 1 })]) assert.ok(!JSON.stringify(s).includes(SEGREDO));
  }
});
test("sem endereço, o banco fica desligado", async () => {
  const b = B.criar({ url: "", buscar: () => assert.fail("não devia chamar") });
  assert.equal(b.ligado, false);
  assert.deepEqual(await b.ler("x"), { ok: false, tentarDepois: false });
  assert.deepEqual(await b.gravar({ x: 1 }), { ok: false, tentarDepois: false });
});
