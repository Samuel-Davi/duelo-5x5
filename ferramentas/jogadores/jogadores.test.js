const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const R = require("../../regras.js"), M = require("../../maletas.js"), { APELIDOS } = require("../../dados.js");
const base = require("./base.js").criar(R, M, APELIDOS);

const elencos = [...R.sorteios.values(), ...R.clubes.values()];

test("os totais batem com os de regras.js", () => {
  const pessoas = new Set(elencos.flatMap((s) => [...s.jogadores.keys()].map((n) => R.chavePessoa(n, s.id))));
  assert.equal(base.totais.pessoas, pessoas.size);
  assert.equal(base.totais.clubes, R.clubes.size);
  assert.equal(base.totais.epocas, R.sorteios.size);
  assert.equal(base.totais.nomes, R.NOMES.length);
  assert.equal(base.linhas.length, elencos.length);
  for (const l of base.linhas) {
    const gente = [...R.sorteioDe(l.id).jogadores.values()];
    assert.equal(l.total, gente.length, l.id);
    for (const v of ["GOL", "DEF", "MEI", "ATA"]) assert.equal(l[v], gente.filter((j) => j.vagas.includes(v)).length, `${l.id} ${v}`);
    assert.equal(l.semAltura, gente.filter((j) => j.altura == null).length, l.id);
    assert.equal(l.semAno, gente.filter((j) => j.nasc == null).length, l.id);
  }
});

test("o elenco vem inteiro, cada um na posição principal", () => {
  const e = base.elenco("fla19");
  assert.equal(Object.values(e).flat().length, R.sorteios.get("fla19").jogadores.size);
  assert.ok(e.MEI.some((j) => j.nome === "Arrascaeta" && j.vagas.includes("ATA")));
  assert.ok(e.GOL.every((j) => j.vagas[0] === "GOL"));
});

test("quem está sem altura ou ano aparece com nome e elenco", () => {
  assert.equal(base.semDado.length, new Set(base.semDado.map((p) => p.chave)).size);
  for (const p of base.semDado) assert.ok(p.falta.length && p.nome && p.onde.length, p.chave);
});

test("a busca aceita Luiz e Luis, como o jogo", () => {
  const nomes = (t) => base.procurar(t).achados.flatMap((p) => p.nomes);
  assert.ok(nomes("Luiz Suarez").includes("Luis Suárez"));
  assert.ok(nomes("Luis Gustavo").includes("Luiz Gustavo"));
});

test("a busca acha apelido e diz em quais elencos e modos a pessoa está", () => {
  const [p] = base.procurar("cr7").achados;
  assert.ok(p.nomes.includes("Cristiano Ronaldo"));
  assert.ok(p.epocas.some((a) => a.id === "rma14"));
  assert.ok(p.clubes.some((a) => a.id === "rma00"));
  assert.ok(p.letras.includes("C"));
  const [buffon] = base.procurar("Buffon").achados;
  assert.ok(buffon.maletas.some((t) => t.titulo === "Companheiros do Cristiano Ronaldo" && t.niveis.includes("Variados")));
});

test("quem não está no jogo não vira outra pessoa", () => {
  const r = base.procurar("Bruno Zzyzx");
  assert.equal(r.achados.length, 0);
  assert.ok(r.parecidos.some((p) => p.nomes.includes("Bruno Henrique")));
  assert.deepEqual(base.procurar("Qwxyzk Vbnmp"), { curto: false, achados: [], parecidos: [] });
  assert.equal(base.procurar("a").curto, true);
});

test("a lista colada separa quem está, quem é parecido e quem falta", () => {
  const texto = "1. Diego Alves (GOL)\nArrascaeta; gabriel barbosa, Bruno Henrique Pinto\n10 - Zico\nFulano Inexistente\n\nDiego Alves";
  const r = base.conferir(texto, "fla19");
  assert.deepEqual(r.estao.map((x) => x.achado), ["Diego Alves", "Arrascaeta", "Gabigol"]);
  assert.deepEqual(r.parecidos.map((x) => x.pedido), ["Bruno Henrique Pinto"]);
  assert.deepEqual(r.faltam.map((x) => x.pedido), ["Zico", "Fulano Inexistente"]);
  assert.ok(r.faltam[0].outros.includes("Flamengo (todas as épocas)"));
  assert.deepEqual(r.faltam[1].outros, []);
});

test("a lista colada aceita a linha que o jogo mostra no fim da partida", () => {
  const r = base.conferir("Para conferir na base: Fulano (Flamengo 2019-2022); Arrascaeta (Flamengo 2019-2022).", "fla19");
  assert.deepEqual([...r.estao, ...r.faltam].map((x) => x.pedido).sort(), ["Arrascaeta", "Fulano"]);
});

test("a página carrega os arquivos do jogo, sem cópia", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  for (const nome of ["dados.js", "clubes.js", "corpo.js", "regras.js", "temas.js", "conhecidos.js", "maletas.js"]) assert.ok(scripts.includes(`../../${nome}`), nome);
  // `new Script` só lê o arquivo: pega erro de escrita na tela, que o node não executa.
  for (const s of scripts) assert.doesNotThrow(() => new (require("node:vm").Script)(fs.readFileSync(path.join(__dirname, s), "utf8")), s);
  assert.doesNotMatch(html + fs.readFileSync(path.join(__dirname, "tela.js"), "utf8"), /https?:\/\/|fetch\(|XMLHttpRequest|innerHTML/);
});

test("destaca os menores de cada coluna, sem comparar época com todas as épocas", () => {
  for (const epoca of [true, false]) {
    const linhas = base.linhas.filter((l) => !!l.epoca === epoca);
    for (const v of ["GOL", "DEF", "MEI", "ATA", "total"]) {
      const menor = linhas.reduce((a, b) => (b[v] < a[v] ? b : a)), maior = linhas.reduce((a, b) => (b[v] > a[v] ? b : a));
      assert.ok(base.pouco(menor, v), `${menor.id} ${v}`);
      assert.ok(!base.pouco(maior, v), `${maior.id} ${v}`);
    }
  }
});

test("as anotações viram um texto agrupado por elenco", () => {
  assert.equal(
    base.texto([{ nome: "Zico", onde: "Flamengo 2019-2022" }, { nome: "Fulano", onde: "" }, { nome: "Beltrano", onde: "Flamengo 2019-2022" }]),
    "Jogadores que faltam\n\nFlamengo 2019-2022:\n- Zico\n- Beltrano\n\nSem elenco definido:\n- Fulano",
  );
});

test("a busca por um nome comum não deixa ninguém de fora", () => {
  for (const palavra of ["luiz", "silva", "carlos", "bruno", "mar"]) {
    const nomes = elencos.flatMap((s) => [...s.jogadores.keys()].filter((n) => R.normalizar(n).replace(/\bluis\b/g, "luiz").split(" ").some((p) => p.startsWith(palavra))).map((n) => R.chavePessoa(n, s.id)));
    assert.equal(base.procurar(palavra).achados.length, new Set(nomes).size, palavra);
  }
});

test("elenco colado em tabela: número e posição não viram jogador", () => {
  const r = base.conferir("1\tGOL\tDiego Alves\n14\tMeia\tArrascaeta\n9\tFW\tPedro", "fla19");
  assert.deepEqual(r.estao.map((x) => x.pedido), ["Diego Alves", "Arrascaeta", "Pedro"]);
  assert.deepEqual([...r.parecidos, ...r.faltam], []);
});

test("a tela fica fora do site publicado", () => {
  const raiz = path.join(__dirname, "../..");
  assert.match(fs.readFileSync(path.join(raiz, "_config.yml"), "utf8"), /^exclude:\n  - ferramentas\/jogadores\/$/m);
  // Com `.nojekyll` o GitHub Pages ignora o `_config.yml` e publicaria a pasta.
  assert.ok(!fs.existsSync(path.join(raiz, ".nojekyll")));
});
