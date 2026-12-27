const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const N = require("./rede.js");

const s = R.sortear("BR", Math.random);
const lado = (nome, tempo) => ({ ...R.montarComputador(s.ids, "normal", Math.random), nome, tempo });
const ana = lado("Ana", 41000), bia = lado("Bia", 52000);
const base = { ids: s.ids, reserva: s.reserva };
const reg = { codigo: R.codificar({ ...base, a: ana }) };
const resposta = R.codificar({ ...base, a: ana, b: bia });

function caixa() {
  const m = {};
  return { m, guardar: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, ler: (k, p) => m[k] ?? p };
}
// Imita as regras do banco: grava uma vez só, depois recusa com 401.
function bancoFalso() {
  const dados = {}, estado = { fora: false };
  const buscar = async (url, o = {}) => {
    if (estado.fora) throw new TypeError("sem rede");
    const [, duelo, resto] = /\/duelos\/([a-z0-9]{22})\/r(?:\/(.+))?\.json(?:\?.*)?$/.exec(url);
    const r = (status, v) => ({ ok: status < 400, status, json: async () => v });
    if (o.method === "PUT") {
      const k = `${duelo}/${resto}`;
      if (k in dados) return r(401, { error: "Permission denied" });
      dados[k] = JSON.parse(o.body);
      return r(200, dados[k]);
    }
    if (resto) return r(200, dados[`${duelo}/${resto}`] ?? null);
    const saida = {};
    for (const [k, v] of Object.entries(dados)) { const [d, a, c] = k.split("/"); if (d === duelo) (saida[a] ||= {})[c] = v; }
    return r(200, Object.keys(saida).length ? saida : null);
  };
  return { dados, estado, buscar };
}

test("ids são longos, válidos e não se repetem", () => {
  const l = Array.from({ length: 500 }, N.novoId);
  assert.ok(l.every((x) => N.ID.test(x)));
  assert.equal(new Set(l).size, 500);
});
test("resposta de outro desafio ou adulterada é recusada", () => {
  assert.equal(N.lerResposta(reg, resposta).b.nome, "Bia");
  assert.equal(N.lerResposta(reg, R.codificar({ ...base, a: { ...ana, tempo: 1 }, b: bia })), null);
  for (const x of [null, 5, {}, "", "lixo", reg.codigo]) assert.equal(N.lerResposta(reg, x), null);
});
test("revanche precisa de id e de um desafio ainda sem resposta", () => {
  const id = N.novoId();
  assert.equal(N.lerRevanche(`${id}.${reg.codigo}`).duelo, id);
  for (const x of [null, reg.codigo, `x.${reg.codigo}`, `${id}.${resposta}`, `${id}.lixo`]) assert.equal(N.lerRevanche(x), null);
});
test("resultado chega ao outro jogador e não pode ser trocado", async () => {
  const b = bancoFalso(), c = caixa(), rede = N.criar({ banco: "https://x.test/", ...c, buscar: b.buscar });
  const d = N.novoId(), r = N.novoId();
  assert.equal(await rede.enviar(d, r, "b", resposta), true);
  assert.equal((await rede.respostas(d))[r].b, resposta);
  assert.equal(await rede.enviar(d, r, "b", "outro"), false);
  assert.equal((await rede.respostas(d))[r].b, resposta);
  assert.deepEqual(c.m.pendentes, []);
});
test("sem internet, fica na fila e segue depois", async () => {
  const b = bancoFalso(), c = caixa(), rede = N.criar({ banco: "https://x.test", ...c, buscar: b.buscar });
  const d = N.novoId(), r = N.novoId();
  b.estado.fora = true;
  assert.equal(await rede.enviar(d, r, "b", resposta), false);
  assert.equal(await rede.respostas(d), null);
  assert.equal(c.m.pendentes.length, 1);
  b.estado.fora = false;
  assert.equal(await rede.reenviar(), true);
  assert.equal((await rede.respostas(d))[r].b, resposta);
  assert.equal(c.m.pendentes.length, 0);
});
test("sem banco configurado, nada é enviado", async () => {
  const rede = N.criar({ banco: "", ...caixa(), buscar: () => assert.fail("não devia chamar") });
  assert.equal(rede.ligada, false);
  assert.equal(await rede.enviar(N.novoId(), N.novoId(), "b", "x"), false);
});

// ---------- Dois bancos ----------
// Dois bancos falsos atrás do mesmo `buscar`, separados pelo endereço.
function doisBancos() {
  const novo = bancoFalso(), antigo = bancoFalso(), c = caixa();
  const buscar = (url, o) => (url.startsWith("https://novo.test/") ? novo : antigo).buscar(url, o);
  return { novo, antigo, c, rede: (x = {}) => N.criar({ banco: "https://novo.test", bancoAntigo: "https://antigo.test", ...c, buscar, ...x }) };
}
test("registro novo usa o banco novo; registro sem bd usa o antigo", async () => {
  const { novo, antigo, rede: criar } = doisBancos(), rede = criar();
  const d1 = N.novoId(), d2 = N.novoId(), r = N.novoId();
  assert.deepEqual(rede.marca, { bd: 2 });
  assert.equal(await rede.enviar(d1, r, "b", resposta, 2), true);
  assert.equal(await rede.enviar(d2, r, "b", resposta), true);
  assert.deepEqual([Object.keys(novo.dados), Object.keys(antigo.dados)], [[`${d1}/${r}/b`], [`${d2}/${r}/b`]]);
  assert.equal((await rede.respostas(d1, 2))[r].b, resposta);
  assert.equal((await rede.respostas(d2))[r].b, resposta);
  assert.deepEqual(await rede.respostas(d1), {});
});
test("fila guardada antes da troca vai para o banco antigo", async () => {
  const { novo, antigo, c, rede } = doisBancos();
  const d = N.novoId(), r = N.novoId(), d2 = N.novoId();
  c.m.pendentes = [{ duelo: d, resposta: r, campo: "b", valor: resposta }, { duelo: d2, resposta: r, campo: "b", valor: resposta, bd: 2 }];
  assert.equal(await rede().reenviar(), true);
  assert.deepEqual([Object.keys(antigo.dados), Object.keys(novo.dados)], [[`${d}/${r}/b`], [`${d2}/${r}/b`]]);
});
test("com um banco só, nada muda: tudo vai para ele e nada é marcado", async () => {
  const { novo, antigo, c, rede: criar } = doisBancos(), rede = criar({ bancoAntigo: "" });
  assert.deepEqual(rede.marca, {});
  await rede.enviar(N.novoId(), N.novoId(), "b", resposta);
  await rede.enviar(N.novoId(), N.novoId(), "b", resposta, 2);
  assert.deepEqual([Object.keys(novo.dados).length, Object.keys(antigo.dados).length], [2, 0]);
  assert.deepEqual(c.m.pendentes, []);
});

test("resposta em outro modo não vale para o desafio", () => {
  const alto = { codigo: R.codificar({ ...base, a: ana, disputa: "alto" }) };
  assert.equal(N.lerResposta(alto, R.codificar({ ...base, a: ana, b: bia, disputa: "alto" })).disputa, "alto");
  for (const disputa of ["baixo", undefined]) assert.equal(N.lerResposta(alto, R.codificar({ ...base, a: ana, b: bia, disputa })), null);
  assert.equal(N.lerResposta(reg, R.codificar({ ...base, a: ana, b: bia, disputa: "alto" })), null);
  // A chave da força não muda: ela identifica desafios já jogados e guardados no aparelho.
  assert.equal(N.chaveDe({ ids: s.ids, a: ana }), JSON.stringify([s.ids, ana.tempo, ana.time.map((j) => j.n)]));
  assert.equal(N.chaveDe({ ids: s.ids, a: ana, disputa: "forca" }), N.chaveDe({ ids: s.ids, a: ana }));
});
