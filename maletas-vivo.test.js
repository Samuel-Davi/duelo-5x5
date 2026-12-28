const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const M = require("./maletas.js");
const L = require("./maletas-vivo.js");

const segredos = (x) => Object.fromEntries(Array.from({ length: 25 }, (_, n) => [n, { a: `${x}a${n}`, b: `${x}b${n}` }]));
const sala = (n) => `sala${n}`.padEnd(22, "0");
// Joga uma partida inteira com escolhas quaisquer, como as duas telas fariam.
function partida(x, tema = "messitodosb") {
  const jogo = { criada: 1, tema, disputa: "forca", primeiro: x % 2 ? "a" : "b", jogadores: { a: { nome: "Ana", em: 1 }, b: { nome: "Bia", em: 2 } }, passos: [] }, seg = segredos(x);
  let i = 0;
  const rng = () => { const v = Math.sin(x * 131 + i++) * 1e4; return v - Math.floor(v); };
  for (let n = 0; n < L.JOGADAS; n++) {
    const m = L.montar(sala(x), jogo, seg, "a");
    assert.ok(m, `jogada ${n}`);
    let v = L.jogadaQualquer(m, n, rng);
    // Metade das decisões é trocar.
    if (n % 5 > 2 && rng() < 0.5) { const r = m.rodadas.at(-1); v = [0, 1, 2, 3, 4].find((k) => ![...r.a, ...r.b].includes(k)); }
    jogo.passos.push({ n, v, por: L.quemJoga(jogo.primeiro, n), em: 10 + n });
  }
  return { jogo, seg };
}

test("a ordem das jogadas é a de maletas.js, vista pelos dois lados", () => {
  const { jogo, seg } = partida(3);
  for (let n = 0; n < L.JOGADAS; n++) for (const eu of ["a", "b"]) {
    const m = L.montar(sala(3), jogo, seg, eu, n);
    if (M.vez(m).acao === "mostrar") M.proxima(m);
    assert.deepEqual(M.vez(m), { quem: L.quemJoga(jogo.primeiro, n) === eu ? "a" : "b", acao: L.ACOES[n % 5] }, `${n} ${eu}`);
  }
});
test("os dois aparelhos veem as mesmas maletas, sem ninguém repetido, em qualquer tema", () => {
  let x = 0;
  for (const tema of M.temas.keys()) for (let k = 0; k < 4; k++) {
    const { jogo, seg } = partida(++x, tema), [a, b] = ["a", "b"].map((eu) => L.montar(sala(x), jogo, seg, eu));
    assert.equal(M.vez(a).acao, "fim");
    assert.deepEqual(a.maletas, b.maletas);
    assert.deepEqual([M.time(a, "a"), M.time(a, "b")], [M.time(b, "b"), M.time(b, "a")]);
    assert.equal(new Set(a.maletas.flat().map((p) => p.join("|"))).size, 25);
    assert.ok(a.maletas.every((l, i) => l.every(([s, n]) => R.clubes.get(s).jogadores.get(n).vagas.includes(R.FORMACAO[i]))));
    assert.equal(R.vagasLivres(M.time(a, "a")).length, 0);
  }
});
test("maleta já aberta não muda com as jogadas seguintes, e sem o segredo ela não abre", () => {
  const { jogo, seg } = partida(8), fim = L.montar(sala(8), jogo, seg, "a");
  for (let n = 1; n <= L.JOGADAS; n++) {
    const m = L.montar(sala(8), jogo, seg, "a", n);
    m.maletas.forEach((l, i) => l.forEach((p, k) => { if (p) assert.deepEqual(p, fim.maletas[i][k]); }));
    // Fechada quer dizer que nem este aparelho sabe o que há nela.
    const r = m.rodadas.at(-1);
    if (n % 5) assert.equal(m.maletas[r.vaga].filter(Boolean).length, r.a.length + r.b.length);
  }
  const { 1: _, ...sem } = seg;
  assert.equal(L.montar(sala(8), jogo, sem, "a"), null);
});
test("o número escolhido e os dois segredos mudam o que sai", () => {
  const saiu = (k, s) => { const { jogo, seg } = partida(5); jogo.passos = jogo.passos.slice(0, 2); jogo.passos[1].v = k; return L.montar(sala(5), jogo, { ...seg, 1: { ...seg[1], ...s } }, "a").maletas[jogo.passos[0].v][k].join(); };
  assert.ok(new Set([0, 1, 2, 3, 4].map((k) => saiu(k))).size > 1);
  for (const q of ["a", "b"]) assert.ok(new Set(Array.from({ length: 12 }, (_, i) => saiu(0, { [q]: `x${i}` }))).size > 2, q);
});
test("jogada que não vale não monta partida", () => {
  const { jogo, seg } = partida(4);
  const com = (n, v) => ({ ...jogo, passos: jogo.passos.map((p, i) => (i === n ? { ...p, v } : p)) });
  assert.equal(L.montar(sala(4), com(2, jogo.passos[1].v), seg, "a"), null);
  assert.equal(L.montar(sala(4), com(5, jogo.passos[0].v), seg, "a"), null);
  assert.equal(L.montar(sala(4), com(1, -1), seg, "a"), null);
});
test("o banco sempre tem mais paciência que a tela", () => {
  for (const t of ["vaga", "resto"]) assert.ok(L.LIMITE[t] - L.TEMPO[t] >= 5000);
  const regras = require("node:fs").readFileSync(`${__dirname}/banco.regras.json`, "utf8");
  assert.ok(regras.includes(`? ${L.LIMITE.vaga} : ${L.LIMITE.resto})`));
  const primeiro = Array.from({ length: 25 }, (_, n) => n).filter((n) => L.quemJoga("a", n) === "a").join("|");
  assert.ok(regras.includes(`/^(${primeiro})$/`));
});

// A partida que vale troféus leva a própria lista: o vencedor não pode depender de temas.js.
const comLista = (x, tema = "messitodosb") => { const p = partida(x, tema); p.jogo.gente = M.elenco(tema); p.jogo.grupo = "g".repeat(22); return p; };
// Os segredos como o banco guarda: por lado, e depois por jogada.
const doBanco = (seg) => ({ a: Object.fromEntries(Object.entries(seg).map(([n, p]) => [n, p.a])), b: Object.fromEntries(Object.entries(seg).map(([n, p]) => [n, p.b])) });

test("vencedor: o mesmo da tela, e igual depois que as listas mudam", () => {
  const vistos = new Set();
  for (let x = 1; x <= 30; x++) {
    const { jogo, seg } = comLista(x), m = L.montar(sala(x), jogo, seg, "a");
    const tela = R.comparar({ time: M.time(m, "a"), tempo: 0 }, { time: M.time(m, "b"), tempo: 0 }, "forca").vencedor || "-";
    assert.equal(L.julgar(sala(x), jogo, doBanco(seg)), tela);
    vistos.add(tela);
    // Edição seguinte: o tema da partida não existe mais, ou a gente dele é outra. Nada muda.
    assert.equal(L.julgar(sala(x), { ...jogo, tema: "messitodosa" }, doBanco(seg)), tela);
    assert.deepEqual(L.montar(sala(x), { ...jogo, tema: "ramostodosb" }, seg, "a").maletas, m.maletas);
  }
  assert.ok(vistos.has("a") && vistos.has("b"));
});
test("vencedor: partida inacabada, lista estragada ou curta não contam, e não derrubam nada", () => {
  const { jogo, seg } = comLista(2), s = sala(2), j = (mais) => L.julgar(s, { ...jogo, ...mais }, doBanco(seg));
  assert.equal(j({ passos: jogo.passos.slice(0, 24) }), null);
  for (const gente of ["", "x", "{}", "[1]", '[["nao01","Messi","ATA"]]', "[]", JSON.stringify(JSON.parse(jogo.gente).slice(0, 4))]) assert.equal(j({ gente }), null, gente.slice(0, 40));
  assert.equal(L.julgar(s, jogo, { a: {}, b: {} }), null);
  assert.equal(L.julgar(s, null, null), null);
});
test("a lista cabe no limite do banco, em qualquer tema", () => {
  const regras = require("node:fs").readFileSync(`${__dirname}/banco.regras.json`, "utf8");
  const limite = Number(/"gente": \{ ".validate": "newData.isString\(\) && newData.val\(\).length <= (\d+)/.exec(regras)[1]);
  for (const id of M.temas.keys()) assert.ok(M.elenco(id).length * 2 <= limite, id);
});
test("entrar: só com a mesma lista deste aparelho", async () => {
  const gravou = [], tenta = async (jogo) => {
    const rede = L.criar({ pessoa: () => ({ uid: "u", nome: "Bia" }), banco: { ler: async () => ({ ok: true, valor: jogo }) }, vivo: { gravarComRelogio: async (m) => { gravou.push(m); return { ok: true }; } } });
    return rede.entrarSala(sala(1));
  };
  const jogo = comLista(1).jogo;
  assert.equal((await tenta(jogo)).ok, true);
  assert.equal((await tenta({ ...jogo, gente: undefined })).ok, true, "amistoso não leva lista");
  for (const x of [{ gente: M.elenco("ramostodosb") }, { gente: "[]" }, { tema: "messitodosz" }]) assert.deepEqual(await tenta({ ...jogo, ...x }), { ok: false, motivo: "versao" });
  assert.equal(gravou.length, 2);
});
