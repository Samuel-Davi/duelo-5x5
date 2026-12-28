const test = require("node:test");
const assert = require("node:assert/strict");
const Vit = require("./vitrine.js");
const R = require("./regras.js");

const IDS = ["fla19", "san00", "cru00", "int00", "pal00"], RESERVA = "gre00", AGORA = { ".sv": "timestamp" };
const doRobo = ["GOL", "DEF", "MEI", "MEI", "ATA"].map((v, i) => ({ v, s: IDS[i], n: `Robozinho ${i}` }));
const partida = (extra = {}) => ({ modo: "comp", nivel: 61, disputa: "forca", pacote: "BR", ids: IDS, reserva: RESERVA, rival: { nome: "Zé Prancheta", time: doRobo, tempo: 40000 },
  vitrine: "v".repeat(22), criada: 500, rodada: 0, atual: IDS[0], trocou: false, fase: "modo", tempo: 0, time: [], historico: [], passou: false, ...extra });
const de = (p, fim) => Vit.deNomes(p, { nome: "Ana", fim });
// Nada do que o jogador ainda não viu pode estar no que sai do celular.
function semSegredo(estado, visiveis) {
  const texto = JSON.stringify(estado);
  for (const id of [...IDS, RESERVA]) if (!visiveis.includes(id)) assert.ok(!texto.includes(id), `vazou o sorteio ${id}: ${texto}`);
  assert.ok(!texto.includes("Robozinho"), `vazou o time do robô: ${texto}`);
  assert.ok(!("times" in estado) && !("reserva" in estado) && !("ids" in estado), texto);
}

test("vitrine de nomes: antes de girar nada aparece; o sorteio só entra depois de mostrado", () => {
  const p = partida({ fase: "girar" });
  const e = de(p);
  assert.deepEqual(e, { tipo: "nomes", criada: 500, nome: "Ana", rival: { nome: "Zé Prancheta", robo: true, nivel: 61 }, disputa: "forca", comp: "vale", pacote: "BR", clube: false, rodadas: {} });
  semSegredo(e, []);
  p.fase = "jogando";
  assert.deepEqual(de(p).rodadas, { 0: { s: IDS[0] } });
  semSegredo(de(p), [IDS[0]]);
});

test("vitrine de nomes: resposta, tempo esgotado, passou e troca entram na rodada certa", () => {
  const p = partida({ fase: "jogando" });
  p.fase = "resposta"; Vit.anotar(p, { v: "GOL", s: IDS[0], n: "Diego Alves" });
  assert.deepEqual(de(p).rodadas, { 0: { s: IDS[0], a: { v: "GOL", n: "Diego Alves" } } });
  Object.assign(p, { rodada: 1, atual: IDS[1], fase: "girar" });
  semSegredo(de(p), [IDS[0]]);
  p.fase = "resposta"; Vit.anotar(p, null);
  Object.assign(p, { rodada: 2, atual: IDS[2], fase: "resposta", passou: true }); Vit.anotar(p, null);
  // A troca: o sorteio da reserva só aparece depois de girar.
  Object.assign(p, { rodada: 3, atual: RESERVA, fase: "girar", passou: false, trocou: true, trocouEm: 3 });
  semSegredo(de(p), IDS.slice(0, 3));
  p.fase = "jogando";
  assert.deepEqual(de(p).rodadas[3], { s: RESERVA, trocou: true });
  p.fase = "resposta"; Vit.anotar(p, { v: "ATA", s: RESERVA, n: "Fora da Base", x: 1 });
  const e = de(p);
  assert.deepEqual(e.rodadas, {
    0: { s: IDS[0], a: { v: "GOL", n: "Diego Alves" } }, 1: { s: IDS[1], a: { m: "tempo" } }, 2: { s: IDS[2], a: { m: "passou" } },
    3: { s: RESERVA, trocou: true, a: { v: "ATA", n: "Fora da Base", x: 1 } },
  });
  semSegredo(e, [...IDS.slice(0, 3), RESERVA]);
});

test("vitrine de nomes: os times só saem no fim; quem sai não leva o time do robô", () => {
  const p = partida({ fase: "resposta", rodada: 4, atual: IDS[4], tempo: 31200.6, time: [{ v: "GOL", s: IDS[0], n: "Diego Alves" }] });
  const saiu = de(p, "saiu");
  assert.equal(saiu.fim, "saiu");
  semSegredo(saiu, [IDS[4]]);
  const e = de(p, "acabou");
  assert.deepEqual(e.times, { a: { t: 31201, j: [{ v: "GOL", s: IDS[0], n: "Diego Alves" }] }, b: { t: 40000, j: doRobo } });
  // Sair da tela do resultado antes de ele aparecer: a partida acaba sem os times.
  assert.equal("times" in de(p, "semTimes"), false);
  assert.equal(de(p, "semTimes").fim, "acabou");
});

test("vitrine de nomes: treino, computador e o que não vai para a vitrine", () => {
  assert.equal(de(partida({ treino: true, fase: "girar" })).comp, "treino");
  const pc = de(partida({ modo: "pc", nivel: "normal", rival: { time: doRobo, tempo: 1 }, fase: "girar" }));
  assert.deepEqual([pc.rival, "comp" in pc], [{ nome: "Computador", robo: true, nivel: "normal" }, false]);
  for (const modo of ["dia", "desafio", "criar"]) assert.equal(de(partida({ modo, fase: "jogando" })), null, modo);
  assert.equal(de(partida({ vitrine: undefined, fase: "jogando" })), null);
  assert.equal(de(partida({ rival: null, modo: "pc", fase: "jogando" })), null);
});

test("vitrine: recarregar a página mantém o código e as rodadas já jogadas", () => {
  const p = partida({ fase: "resposta" });
  Vit.anotar(p, { v: "GOL", s: IDS[0], n: "Diego Alves" });
  const volta = JSON.parse(JSON.stringify(p));
  assert.equal(volta.vitrine, p.vitrine);
  assert.deepEqual(de(volta), de(p));
});

// ---------- A gravação ----------
function banco() {
  const gravados = [], esperas = [];
  return { gravados, esperas, soltar: (r = { ok: true }) => esperas.shift()(r), gravar: (m) => { gravados.push(m); return new Promise((pronto) => esperas.push(pronto)); } };
}
const volta = () => new Promise((r) => setImmediate(r));
const escrito = (m) => Object.values(Object.values(m)[0])[0];

test("gravação: uma por vez, as que esperam viram só a mais nova, e o jogo não espera", async () => {
  const b = banco(), g = Vit.criar({ banco: b, pessoa: () => ({ uid: "ana" }) });
  assert.equal(g.publicar("c1", { n: 1 }), undefined, "nada para o jogo esperar");
  await volta();
  g.publicar("c1", { n: 2 }); g.publicar("c1", { n: 3 });
  await volta();
  assert.equal(b.gravados.length, 1);
  assert.deepEqual(b.gravados[0], { "vitrine/ana": { c1: { n: 1, em: AGORA } } });
  assert.equal(g.confirmado("c1"), false);
  b.soltar(); await volta();
  assert.equal(g.confirmado("c1"), true);
  assert.deepEqual(b.gravados.map((m) => escrito(m).n), [1, 3]);
  b.soltar(); await volta();
  assert.equal(b.gravados.length, 2);
});

test("gravação: sem internet guarda o último e tenta de novo quando pedem; recusado, deixa para lá", async () => {
  const b = banco(), g = Vit.criar({ banco: b, pessoa: () => ({ uid: "ana" }) });
  g.publicar("c1", { n: 1 }); await volta();
  g.publicar("c1", { n: 2 });
  b.soltar({ ok: false, tentarDepois: true }); await volta();
  b.soltar({ ok: false, tentarDepois: true }); await volta();
  assert.equal(b.gravados.length, 2, "não fica insistindo sozinho");
  g.insistir(); await volta();
  assert.equal(escrito(b.gravados[2]).n, 2);
  b.soltar(); await volta();
  g.insistir(); await volta();
  assert.equal(b.gravados.length, 3, "nada pendente");
  g.publicar("c1", { n: 4 }); await volta();
  b.soltar({ ok: false, tentarDepois: false }); await volta();
  g.insistir(); await volta();
  assert.equal(b.gravados.length, 4);
});

test("gravação: sem conta ou sem poder transmitir, não grava; quando passa a poder, grava o último", async () => {
  const b = banco();
  let conta = null, pode = false;
  const g = Vit.criar({ banco: b, pessoa: () => conta, pode: async () => pode });
  g.publicar("c1", { n: 1 }); await volta();
  conta = { uid: "ana" };
  g.insistir(); await volta();
  assert.deepEqual(b.gravados, []);
  pode = true;
  g.insistir(); await volta();
  assert.equal(b.gravados.length, 1);
});

test("vitrine: a chave no aviso", () => {
  const cod = "a".repeat(22);
  assert.equal(Vit.chave(cod), `${cod}_s`);
  assert.equal(Vit.daChave(`${cod}_s`), cod);
  assert.equal(Vit.daChave(`${cod}_m`), null);
  assert.equal(Vit.daChave(cod), null);
});

test("vitrine lida do banco: listas sem buracos e sem as partes vazias", () => {
  const e = Vit.arrumar({ tipo: "nomes", nome: "Ana", rival: { nome: "Zé", robo: true }, disputa: "alto" });
  assert.deepEqual(e.rodadas, []);
  const f = Vit.arrumar({ tipo: "nomes", nome: "Ana", rival: { nome: "Zé", robo: true }, rodadas: { 1: { s: "fla19" } }, fim: "acabou", times: { a: { t: 5 }, b: { t: 7, j: { 4: { v: "ATA", s: "fla19", n: "X" } } } } });
  assert.deepEqual([f.rodadas.length, f.times.a.j, f.times.b.j], [2, [], [{ v: "ATA", s: "fla19", n: "X" }]]);
  assert.equal(Vit.arrumar(null), null);
  assert.equal(Vit.arrumar({ tipo: "outro" }), null);
});

// ---------- Maletas ----------
const M = require("./maletas.js");
const nova = (semente = 0.3) => ({ ...M.criar({ tema: [...M.temas.keys()][0], nivel: "normal", disputa: "forca", rng: () => semente }), vitrine: "m".repeat(22), criada: 7, aberta: true, reveladas: 0 });
// Joga a partida inteira; `ver` é chamada depois de cada jogada e de cada revelação.
function jogarMaletas(m, ver) {
  let trocas = 0;
  for (;;) {
    const { quem, acao } = M.vez(m), livre = () => [0, 1, 2, 3, 4].find((k) => ![...m.rodadas.at(-1).a, ...m.rodadas.at(-1).b].includes(k));
    if (acao === "mostrar" || acao === "fim") {
      ver(m);
      m.reveladas = m.rodadas.length;
      ver(m);
      if (acao === "fim") return;
      M.proxima(m);
    } else if (quem === "b") M.computador(m, () => 0.4);
    else if (acao === "vaga") M.escolherVaga(m, "a", M.vagasQueFaltam(m)[0]);
    else if (acao === "abrir") M.abrir(m, "a", livre());
    else if (trocas++ % 2) M.trocar(m, "a", livre());
    else M.ficar(m, "a");
    ver(m);
  }
}

test("vitrine das maletas: em nenhuma jogada uma maleta fechada sai do aparelho", () => {
  for (const semente of [0.1, 0.6, 0.9]) {
    let olhou = 0;
    jogarMaletas(nova(semente), (m) => {
      const e = Vit.deMaletas(m, { nome: "Ana" }), texto = JSON.stringify(e);
      olhou++;
      m.rodadas.forEach((r, i) => {
        if (r.vaga === null) return;
        const podem = i < m.reveladas ? [0, 1, 2, 3, 4] : [...r.a, ...r.b];
        assert.deepEqual(Object.keys(e.maletas[r.vaga]).map(Number).sort(), [...podem].sort());
      });
      m.maletas.forEach((l, vaga) => l.forEach(([, n], k) => {
        const rodada = m.rodadas.findIndex((r) => r.vaga === vaga), r = m.rodadas[rodada];
        const aberta = rodada >= 0 && (rodada < m.reveladas || r.a.includes(k) || r.b.includes(k));
        if (!aberta) assert.ok(!texto.includes(`"${n}"`), `vazou a maleta ${k + 1} da vaga ${vaga}: ${n}`);
      }));
    });
    assert.ok(olhou > 25);
  }
});

test("vitrine das maletas: quem assiste monta a mesma mesa, e antes de começar não há nada", () => {
  const m = nova();
  assert.equal(Vit.deMaletas({ ...m, aberta: false }, { nome: "Ana" }), null);
  assert.equal(Vit.deMaletas({ ...m, vitrine: undefined }, { nome: "Ana" }), null);
  jogarMaletas(m, () => {});
  const e = Vit.arrumar(JSON.parse(JSON.stringify(Vit.deMaletas(m, { nome: "Ana", fim: "acabou" }))));
  assert.deepEqual([e.fim, e.rival, e.tema, e.primeiro], ["acabou", { nome: "Computador", robo: true, nivel: "normal" }, m.tema, m.primeiro]);
  assert.deepEqual(e.rodadas, m.rodadas);
  assert.deepEqual(e.maletas, m.maletas);
  // Como o banco devolve no começo: sem listas vazias.
  const cru = Vit.arrumar({ tipo: "maletas", nome: "Ana", rival: { nome: "Computador", robo: true }, tema: m.tema, primeiro: "a", rodadas: [{ ok: { a: false, b: false } }] });
  assert.deepEqual(cru.rodadas, [{ vaga: null, a: [], b: [], ok: { a: false, b: false } }]);
  assert.deepEqual(cru.maletas, [0, 1, 2, 3, 4].map(() => [null, null, null, null, null]));
  assert.equal(Vit.deMaletas(m, { nome: "Ana", fim: "semTimes" }).fim, "acabou");
});

test("vitrine das maletas: a partida retomada depois de fechar mantém o código e o que já foi mostrado", () => {
  const m = nova();
  M.escolherVaga(m, m.primeiro, 0) || M.computador(m, () => 0);
  const volta = JSON.parse(JSON.stringify(m));
  assert.ok(M.valida(volta));
  assert.deepEqual(Vit.deMaletas(volta, { nome: "Ana" }), Vit.deMaletas(m, { nome: "Ana" }));
});
