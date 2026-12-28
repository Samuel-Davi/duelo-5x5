// Ataques e partida completa das maletas ao vivo, no emulador do banco.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js");
const V = require("../vivo.js");
const M = require("../maletas.js");
const L = require("../maletas-vivo.js");
const { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho) => pedir("GET", caminho, { uid });
async function passa(p, nome = "") { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome = "") { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

const JOGADOR = {};
async function pessoa(uid) {
  JOGADOR[uid] = novoId();
  await admin.por(`usuarios/${uid}`, { nome: uid, jogador: JOGADOR[uid], termos: { v: 4, em: 1 } });
  const banco = Banco.criar({ url: BANCO, buscar, token: async () => token(uid) }), eu = () => ({ uid, nome: uid, jogador: JOGADOR[uid] });
  return L.criar({ banco, pessoa: eu, vivo: V.criar({ banco, pessoa: eu, url: BANCO }) });
}
const segredos = () => Object.fromEntries(Array.from({ length: 25 }, (_, n) => n).filter((n) => n % 5).map((n) => [n, novoId()]));
const criacao = (s, uid, mais = {}) => ({ [`malas/${s}/donos/a`]: uid, [`malas/${s}/segredos/a`]: segredos(), [`malas/${s}/jogo`]: { criada: AGORA, tema: "messitodosb", disputa: "forca", primeiro: "a", jogadores: { a: { nome: "Ana", em: AGORA } }, ...mais } });
const jogada = (n, v, q) => ({ n, v, por: q, em: AGORA });
// Sala com os dois dentro e, se pedido, com as primeiras jogadas feitas. Quem começa é "a".
async function mesa(x, jogadas = []) {
  const [ua, ub] = [`${x}a`, `${x}b`], [a, b] = [await pessoa(ua), await pessoa(ub)];
  const { sala: s } = await a.criarSala({ tema: "messitodosb", disputa: "forca", primeiro: "a" });
  assert.ok((await b.entrarSala(s)).ok);
  const passo = (n, v, q, uid = q === "a" ? ua : ub) => por(uid, `malas/${s}/jogo/passos/${n}`, jogada(n, v, q));
  for (const [n, v] of jogadas.entries()) await passa(passo(n, v, L.quemJoga("a", n)), `preparo ${n}`);
  return { s, a, b, ua, ub, passo };
}

test("sala: só nasce completa, com o dono certo e opções que existem", async () => {
  const u = "mal1", s = novoId();
  await pessoa(u);
  await recusa(pedir("PATCH", "", { corpo: criacao(s, u) }), "visitante");
  await recusa(juntos(u, criacao(s, "outro")), "dono de outro");
  for (const mais of [{ disputa: "velho" }, { disputa: "caro" }, { tema: "<b>" }, { tema: 5 }, { primeiro: "c" }, { criada: 1 }, { extra: 1 }, { passos: { 0: jogada(0, 1, "a") } }, { revanche: { sala: novoId(), por: "a", em: AGORA } },
    { jogadores: { a: { nome: "Ana", em: AGORA }, b: { nome: "Bia", em: AGORA } } }, { jogadores: { a: { nome: "<img>", em: AGORA } } }]) await recusa(juntos(u, criacao(s, u, mais)), JSON.stringify(mais));
  const { [`malas/${s}/segredos/a`]: seg, ...sem } = criacao(s, u);
  await recusa(juntos(u, sem), "sem segredos");
  const { 7: _, ...falta } = seg;
  await recusa(juntos(u, { ...sem, [`malas/${s}/segredos/a`]: falta }), "falta um segredo");
  await recusa(juntos(u, { ...sem, [`malas/${s}/segredos/a`]: { ...seg, 5: novoId() } }), "segredo a mais");
  await passa(juntos(u, criacao(s, u)), "completa");
  await recusa(juntos(u, criacao(s, u)), "por cima");
  await recusa(por(u, `malas/${s}/jogo/tema`, "ramos"), "mudar o tema");
  await recusa(pedir("DELETE", `malas/${s}`, { uid: u }), "apagar");
  await recusa(ler(u, "malas"), "listar as salas");
});
test("entrar: uma vaga só, nunca o próprio dono, e nada pela metade", async () => {
  const a = await pessoa("mal2a"), b = await pessoa("mal2b"), c = await pessoa("mal2c");
  const { sala: s } = await a.criarSala({ tema: "messitodosb", disputa: "alto" });
  await recusa(por("mal2b", `malas/${s}/donos/b`, "mal2b"), "só o dono");
  await recusa(por("mal2b", `malas/${s}/jogo/jogadores/b`, { nome: "Bia", em: AGORA }), "só o nome");
  await recusa(por("mal2a", `malas/${s}/jogo/passos/0`, jogada(0, 0, "a")), "jogar sozinho");
  assert.deepEqual(await a.entrarSala(s), { ok: false, motivo: "cheia" });
  assert.ok((await b.entrarSala(s)).ok);
  assert.deepEqual(await c.entrarSala(s), { ok: false, motivo: "cheia" });
  assert.deepEqual([(await a.identificarLado(s)).lado, (await b.identificarLado(s)).lado, (await c.identificarLado(s)).lado], ["a", "b", null]);
  assert.deepEqual((await b.lerIds(s)).valor, { a: JOGADOR.mal2a, b: JOGADOR.mal2b });
  await recusa(ler("mal2c", `malas/${s}/ids`), "códigos lidos por quem é de fora");
  await recusa(por("mal2c", `malas/${s}/relogio/a`, AGORA), "relógio de outro");
});
test("segredo: ninguém vê o que há numa maleta antes de ela ser aberta, nem troca o seu depois", async () => {
  const { s, a, ua, ub, passo } = await mesa("mal3");
  for (const uid of [ua, ub, "fora"]) for (const c of ["segredos", "segredos/a", "segredos/b", "segredos/a/1", "segredos/b/1", "segredos/a/24"]) await recusa(ler(uid, `malas/${s}/${c}`), `${uid} ${c}`);
  await recusa(por(ua, `malas/${s}/segredos/a/1`, novoId()), "trocar o segredo");
  await recusa(por(ua, `malas/${s}/segredos/a`, segredos()), "trocar todos");
  await passa(passo(0, 2, "a"));
  assert.equal(await a.lerSegredos(s, 1), null);
  await passa(passo(1, 4, "a"));
  assert.ok((await a.lerSegredos(s, 1)).b);
  assert.equal(await a.lerSegredos(s, 2), null);
  await recusa(por(ua, `malas/${s}/jogo/passos/1`, jogada(1, 3, "a")), "desfazer a maleta aberta");
  await recusa(pedir("DELETE", `malas/${s}/jogo/passos/1`, { uid: ua }), "apagar a jogada");
});
test("vez: cada um joga na sua, em ordem, e só maleta e posição livres", async () => {
  const { s, ua, ub, passo } = await mesa("mal4");
  await recusa(passo(0, 0, "b"), "começar no lugar do outro");
  await recusa(passo(0, 0, "a", ub), "assinar pelo outro");
  await recusa(passo(1, 0, "a"), "pular a posição");
  for (const v of [-1, 5, 1.5, "1"]) await recusa(passo(0, v, "a"), `posição ${v}`);
  await recusa(por(ua, `malas/${s}/jogo/passos/0`, jogada(1, 0, "a")), "número trocado");
  await recusa(por(ua, `malas/${s}/jogo/passos/0`, { ...jogada(0, 0, "a"), em: 5 }), "hora inventada");
  await recusa(por("fora", `malas/${s}/jogo/passos/0`, jogada(0, 0, "a")), "de fora");
  await recusa(por(ua, `malas/${s}/jogo/passos/00`, jogada(0, 0, "a")), "chave estranha");
  await passa(passo(0, 3, "a"));
  await recusa(passo(1, -1, "a"), "ficar sem abrir");
  await passa(passo(1, 2, "a"));
  await recusa(passo(2, -1, "a"), "decidir antes de o outro abrir");
  await recusa(passo(2, 2, "b"), "a mesma maleta");
  await passa(passo(2, 0, "b"));
  await recusa(passo(3, -1, "b"), "decidir na vez do outro");
  for (const v of [2, 0]) await recusa(passo(3, v, "a"), `trocar pela ${v}`);
  await passa(passo(3, 1, "a"), "trocar");
  await recusa(passo(4, 4, "a"), "trocar duas vezes");
  for (const v of [2, 0, 1]) await recusa(passo(4, v, "b"), `trocar pela ${v}`);
  await passa(passo(4, -1, "b"), "ficar");
  await recusa(passo(5, 0, "a"), "começar duas rodadas seguidas");
  await recusa(passo(5, 3, "b"), "posição repetida");
  await passa(passo(5, 0, "b"));
});
test("tempo: só dá para jogar pelo outro depois do limite", async () => {
  const { s, passo } = await mesa("mal5", [0, 0]), em = (n, ms) => admin.por(`malas/${s}/jogo/passos/${n}/em`, Date.now() - ms);
  await em(1, L.LIMITE.resto - 4000);
  await recusa(passo(2, 1, "a"), "antes do limite");
  await em(1, L.LIMITE.resto + 1000);
  await recusa(por("fora", `malas/${s}/jogo/passos/2`, jogada(2, 1, "a")), "alguém de fora");
  await passa(passo(2, 1, "a"), "depois do limite");
  await passa(passo(3, -1, "a"));
  await passa(passo(4, -1, "b"));
  // A escolha da posição tem mais tempo: antes dela os dois veem o que havia nas maletas.
  await em(4, L.LIMITE.resto + 5000);
  await recusa(passo(5, 1, "a"), "posição antes do limite");
  await em(4, L.LIMITE.vaga + 1000);
  await passa(passo(5, 1, "a"));
});
test("partida completa pelos dois clientes, revanche e a mesma sala se os dois pedirem", async () => {
  const [a, b] = [await pessoa("mal6a"), await pessoa("mal6b")], { sala: s } = await a.criarSala({ tema: "ronaldinhotodosb", disputa: "antigo" });
  assert.deepEqual(await a.pedirRevanche(s, "a", { tema: "messitodosb", disputa: "forca" }), { ok: false, motivo: "recusado" });
  assert.ok((await b.entrarSala(s)).ok);
  const seg = {};
  let jogo;
  for (let n = 0; n < L.JOGADAS; n++) {
    jogo = (await a.ler(s)).valor;
    const q = L.quemJoga(jogo.primeiro, n), m = L.montar(s, jogo, seg, q), r = m.rodadas.at(-1);
    const v = n % 10 === 3 ? [0, 1, 2, 3, 4].find((k) => ![...r.a, ...r.b].includes(k)) : L.jogadaQualquer(m, n);
    assert.deepEqual(await (q === "a" ? a : b).jogar(s, n, v, q), { ok: true }, `jogada ${n}`);
    if (n % 5) seg[n] = await b.lerSegredos(s, n);
  }
  jogo = (await b.ler(s)).valor;
  assert.ok(L.acabou(jogo));
  const fim = L.montar(s, jogo, seg, "a");
  assert.equal(M.vez(fim).acao, "fim");
  assert.equal(fim.maletas.flat().filter(Boolean).length, 25);
  const [ra, rb] = await Promise.all([a.pedirRevanche(s, "a", { tema: "messitodosb", disputa: "forca" }), b.pedirRevanche(s, "b", { tema: "messitodosb", disputa: "forca" })]);
  assert.ok(ra.ok && rb.ok, JSON.stringify([ra, rb]));
  assert.equal(ra.sala, rb.sala);
  assert.notEqual(ra.lado, rb.lado);
  await recusa(por("mal6a", `malas/${s}/jogo/revanche`, { sala: novoId(), por: "a", em: AGORA }), "trocar a revanche");
});
