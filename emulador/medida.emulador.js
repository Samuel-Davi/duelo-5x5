// A contagem de visitas (medida.js) contra as regras de verdade: qualquer visitante soma 1, e mais nada.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Dia = require("../dia.js"), Medida = require("../medida.js");

const soma = (n) => ({ ".sv": { increment: n } });
const manda = (corpo, uid) => pedir("PATCH", "", { uid, corpo });
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const hoje = () => Dia.numero(Date.now());

test("o jogo conta a chegada, a primeira partida e a volta nos contadores certos", async () => {
  await admin.limpar();
  const guardado = {}, d = hoje();
  let agora = Date.now() - 86400000;
  const banco = Banco.criar({ url: BANCO, buscar }), gravacoes = [];
  const m = Medida.criar({ banco: { ligado: true, gravar: (x) => { const p = banco.gravar(x); gravacoes.push(p); return p; } }, ler: (k, p) => guardado[k] ?? p, guardar: (k, v) => { guardado[k] = JSON.parse(JSON.stringify(v)); }, chaves: () => [], agora: () => agora, hash: "#v=abc" });
  // Relógio um dia atrasado: o banco recusa e o aparelho esquece a tentativa.
  m.visita();
  assert.deepEqual(await Promise.all(gravacoes), [{ ok: false, tentarDepois: false }]);
  assert.equal(await admin.ler("medida"), null);
  assert.equal(guardado.medida.chegou, undefined);

  agora = Date.now();
  gravacoes.length = 0;
  const certo = Medida.criar({ banco: { ligado: true, gravar: (x) => { const p = banco.gravar(x); gravacoes.push(p); return p; } }, ler: (k, p) => guardado[k] ?? p, guardar: (k, v) => { guardado[k] = JSON.parse(JSON.stringify(v)); }, chaves: () => [], agora: () => agora, hash: "#v=abc" });
  certo.visita();
  certo.comecou();
  for (const t of Medida.PARTIDAS) certo.terminou(t);
  for (const r of await Promise.all(gravacoes)) assert.deepEqual(r, { ok: true });
  assert.deepEqual(await admin.ler(`medida/${d}`), { ativos: 1, volta: { amigo: [1] }, primeira: { amigo: { comecou: 1, terminou: 1 } }, partidas: Object.fromEntries(Medida.PARTIDAS.map((t) => [t, 1])) });

  // A mesma pessoa, 30 dias depois de chegar por cada origem.
  for (const origem of Medida.ORIGENS) {
    guardado.medida = { chegou: d - 30, origem };
    const r = [];
    Medida.criar({ banco: { ligado: true, gravar: (x) => { r.push(banco.gravar(x)); return r[0]; } }, ler: (k, p) => guardado[k] ?? p, guardar() {}, chaves: () => [] }).visita();
    assert.deepEqual(await r[0], { ok: true }, origem);
    assert.equal(await admin.ler(`medida/${d}/volta/${origem}/30`), 1, origem);
  }
});

test("sessenta aparelhos ao mesmo tempo somam sessenta", async () => {
  await admin.limpar();
  const p = `medida/${hoje()}/volta/direto/0`;
  const r = await Promise.all(Array.from({ length: 60 }, () => manda({ [p]: soma(1) })));
  assert.ok(r.every((x) => x.ok));
  assert.equal(await admin.ler(p), 60);
});

test("ninguém escolhe o valor, apaga, muda outro dia nem cria contador", async () => {
  await admin.limpar();
  const d = hoje(), p = `medida/${d}/volta/amigo/0`;
  await admin.por(p, 5);
  await admin.por(`medida/${d - 1}/ativos`, 7);
  const ataques = {
    "somar 2": { [p]: soma(2) }, "somar meio": { [p]: soma(0.5) }, "somar zero": { [p]: soma(0) }, "diminuir": { [p]: soma(-1) }, "escolher o valor": { [p]: 900 }, "texto": { [p]: "6" }, "guardar algo dentro": { [`${p}/x`]: soma(1) },
    "apagar o contador": { [p]: null }, "apagar a origem": { [`medida/${d}/volta/amigo`]: null }, "apagar o dia": { [`medida/${d}`]: null }, "apagar tudo": { medida: null },
    "ontem": { [`medida/${d - 1}/ativos`]: soma(1) }, "apagar ontem": { [`medida/${d - 1}/ativos`]: null }, "amanhã": { [`medida/${d + 1}/ativos`]: soma(1) }, "dia que não é número": { "medida/hoje/ativos": soma(1) },
    "começar em 2": { [`medida/${d}/ativos`]: 2 }, "dia 31": { [`medida/${d}/volta/amigo/31`]: soma(1) }, "dia 007": { [`medida/${d}/volta/amigo/07`]: soma(1) }, "dia negativo": { [`medida/${d}/volta/amigo/-1`]: soma(1) },
    "origem inventada": { [`medida/${d}/volta/xis/1`]: soma(1) }, "passo inventado": { [`medida/${d}/primeira/amigo/xis`]: soma(1) }, "origem inventada na primeira": { [`medida/${d}/primeira/xis/comecou`]: soma(1) },
    "tipo inventado": { [`medida/${d}/partidas/xis`]: soma(1) }, "nó inventado": { [`medida/${d}/xis`]: soma(1) }, "dia inteiro de uma vez": { [`medida/${d}`]: { ativos: 1 } },
    "um bom com um ruim": { [`medida/${d}/ativos`]: soma(1), [`medida/${d}/partidas/xis`]: soma(1) },
  };
  for (const [nome, corpo] of Object.entries(ataques)) for (const uid of [undefined, "ana"]) assert.equal((await manda(corpo, uid)).status, 401, `devia ser recusado: ${nome}`);
  assert.deepEqual(await admin.ler("medida"), { [d - 1]: { ativos: 7 }, [d]: { volta: { amigo: [5] } } });
});

test("ninguém lê os contadores, nem com conta", async () => {
  const d = hoje();
  for (const uid of [undefined, "ana"]) for (const c of ["medida", `medida/${d}`, `medida/${d}/ativos`, `medida/${d}/volta/amigo/0`]) assert.equal((await pedir("GET", c, { uid })).status, 401, c);
});
