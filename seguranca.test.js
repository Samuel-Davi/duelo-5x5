// Ataques conhecidos. Se algum destes testes falhar, não publique.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = require("./regras.js");
const N = require("./rede.js");

const s = R.sortear("BR", Math.random);
const t = R.montarComputador(s.ids, "normal", Math.random);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const lado = (nome, time) => [nome, 40000, time || t.time.map((j) => [j.v, j.s, j.n, 0])];
const link = (...lados) => R.decodificar(b64([1, s.ids, s.reserva, ...lados]));
const ATAQUES = ["<script>alert('XSS')</script>", "<img src=x onerror=alert(1)>", "\"><svg onload=alert(1)>", "`${alert(1)}`", "{{constructor.constructor('alert(1)')()}}", "&lt;script&gt;"];

test("nenhum ponto do código transforma texto em HTML ou em código", () => {
  for (const f of fs.readdirSync(__dirname).filter((x) => /\.(js|html)$/.test(x) && !x.includes(".test."))) {
    const c = fs.readFileSync(path.join(__dirname, f), "utf8");
    assert.doesNotMatch(c, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|srcdoc|createContextualFragment|setHTML/, f);
  }
});
test("página bloqueia scripts de fora e embutidos, e só fala com o banco configurado", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(csp, /default-src 'none'; script-src 'self';/);
  assert.doesNotMatch(csp, /unsafe|\*/);
  const banco = /DUELO_BANCO = "([^"]*)"/.exec(fs.readFileSync(path.join(__dirname, "config.js"), "utf8"))[1];
  if (banco) assert.ok(csp.includes(`connect-src 'self' ${banco};`));
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)|\son\w+=/);
});
test("nome com código não é aceito como jogador, e sai limpo do link", () => {
  for (const x of ATAQUES) {
    assert.equal(R.nomeValido(x), false, x);
    const d = link(lado(x, [["ATA", s.ids[0], x, 1]]));
    if (d) for (const nome of [d.a.nome, d.a.time[0].n]) assert.doesNotMatch(nome, /[<>&"`={}()/\\]/);
  }
});
test("nomes reais continuam aceitos", () => {
  for (const n of [...R.NOMES, "N'Golo Kanté", "Zé Roberto", "Saint-Maximin", "Júnior Baiano"]) {
    assert.equal(R.limparNome(n, 40), n.normalize("NFC"));
    if (n.length >= 3) assert.ok(R.nomeValido(n), n);
  }
});
test("texto invertido, invisível ou com acentos empilhados é limpo", () => {
  assert.equal(R.limparNome("A\u202Eno\u200Bme\u0000"), "Anome");
  assert.ok(R.limparNome("Z" + "\u0301".repeat(200)).length <= 4);
  assert.equal(R.nomeValido("Zeca" + "\u0301".repeat(9)), false);
});
test("palavras internas do JavaScript não travam o jogo", () => {
  for (const n of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) {
    R.buscar(n);
    for (const j of R.sorteios.get(s.ids[1]).jogadores.keys()) R.avaliar([{ v: "GOL", s: s.ids[0], n, x: 1 }], s.ids[1], j);
    assert.equal(R.decodificar(b64([1, [n, ...s.ids.slice(1)], s.reserva, lado("a")])), null);
  }
});
test("link não consegue inventar força, repetir jogador nem passar do time de cinco", () => {
  const d = link(lado("a", [["ATA", s.ids[0], "Fulano", 1, 99, 99]]));
  assert.equal(R.escalar(d.a.time).find(Boolean).forca, 68);
  assert.equal(link(lado("a", Array(6).fill(["ATA", s.ids[0], "Fulano", 1]))), null);
  assert.equal(link(["a", -1, []]), null);
  // A mesma pessoa em dois clubes, sem ser homônimo.
  const [x, y] = [["fla09", "ATA"], ["flu20", "ATA"]];
  for (const [n, j] of R.sorteios.get(x[0]).jogadores) for (const o of R.sorteios.values()) {
    const k = o.id !== x[0] && o.pacote === "BR" && o.jogadores.get(n);
    if (!k || !R.mesmaPessoa(n, x[0], n, o.id) || !j.vagas.includes("MEI") || !k.vagas.includes("MEI")) continue;
    const ids = [...new Set([x[0], o.id, "san10", "gre16", "cru13", "int06", "pal15"])].slice(0, 6);
    assert.equal(R.decodificar(b64([1, ids.slice(0, 5), ids[5], ["a", 1, [["MEI", x[0], n, 0], ["MEI", o.id, n, 0]]]])), null);
    return;
  }
  assert.fail(`sem exemplo para ${y}`);
});
test("entradas gigantes ou quebradas são recusadas depressa", () => {
  const inicio = Date.now();
  assert.equal(R.decodificar("A".repeat(5e6)), null);
  assert.equal(N.lerRevanche(`${"a".repeat(22)}.${"A".repeat(5e6)}`), null);
  R.buscar("a b ".repeat(1e5));
  R.limparNome("<".repeat(5e6));
  // Ruído pseudoaleatório: nada pode lançar erro.
  let x = 7;
  const bom = R.codificar({ ids: s.ids, reserva: s.reserva, a: { ...t, nome: "Ana" } });
  for (let i = 0; i < 3000; i++) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const p = x % bom.length;
    R.decodificar(bom.slice(0, p) + String.fromCharCode(33 + (x % 90)) + bom.slice(p + 1));
  }
  assert.ok(Date.now() - inicio < 5000);
});
