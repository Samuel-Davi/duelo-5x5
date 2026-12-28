const test = require("node:test");
const assert = require("node:assert/strict");
const Medida = require("./medida.js"), Dia = require("./dia.js");

const DIA = 86400000, INICIO = Date.UTC(2027, 0, 3, 15); // meio-dia de 3/1/2027 em Brasília
// Um aparelho de mentira: o que ele guarda, o relógio, a internet e o que o banco recebeu.
function aparelho({ guardado = {}, resposta = { ok: true }, ligado = true } = {}) {
  const a = { guardado, resposta, agora: INICIO, rede: true, enviados: [] };
  const banco = { ligado, gravar: async (mapa) => { a.enviados.push(mapa); return a.resposta; } };
  a.abrir = (hash = "", mais = {}) => Medida.criar({ banco, ler: (k, p) => a.guardado[k] ?? p, guardar: (k, v) => { a.guardado[k] = JSON.parse(JSON.stringify(v)); },
    chaves: () => Object.keys(a.guardado).map((k) => "duelo5x5:" + k), agora: () => a.agora, hash, temRede: () => a.rede, ...mais });
  // O que foi somado desde a última vez, com o dia trocado pela distância até o primeiro.
  a.somas = () => a.enviados.splice(0).map((m) => Object.entries(m).map(([k, v]) => {
    assert.deepEqual(v, { ".sv": { increment: 1 } });
    const [raiz, dia, ...resto] = k.split("/");
    assert.equal(raiz, "medida");
    return `${dia - Dia.numero(INICIO)}:${resto.join("/")}`;
  }).sort());
  return a;
}

test("abrir a página não conta: só o primeiro toque do dia", () => {
  const a = aparelho(), m = a.abrir();
  assert.deepEqual(a.somas(), []);
  m.visita(); m.visita();
  assert.deepEqual(a.somas(), [["0:ativos", "0:volta/direto/0"]]);
  a.abrir().visita();
  assert.deepEqual(a.somas(), [], "recarregar no mesmo dia não conta de novo");
});

test("a volta é contada pelos dias desde a chegada, até 30", () => {
  const a = aparelho();
  a.abrir("#n=abc").visita();
  a.somas();
  for (const n of [1, 7, 30]) {
    a.agora = INICIO + n * DIA;
    a.abrir().visita();
    assert.deepEqual(a.somas(), [[`${n}:ativos`, `${n}:volta/amigo/${n}`]], "vale a origem do primeiro dia");
  }
  a.agora = INICIO + 31 * DIA;
  a.abrir().visita();
  assert.deepEqual(a.somas(), [["31:ativos"]]);
});

test("o dia vira à meia-noite de Brasília, mesmo com a página aberta", () => {
  const a = aparelho(), m = a.abrir();
  a.agora = Date.UTC(2027, 0, 4, 2, 59); // 23h59 do dia 3
  m.visita();
  a.agora += 60000;
  m.visita();
  assert.deepEqual(a.somas(), [["0:ativos", "0:volta/direto/0"], ["1:ativos", "1:volta/direto/1"]]);
});

test("a origem sai do link de chegada", () => {
  for (const [hash, origem] of [["", "direto"], ["#de=fora", "divulgacao"], ["#g=x", "amigo"], ["#v=x", "amigo"], ["#m=x", "amigo"], ["#n=x", "amigo"], ["#d=x", "amigo"], ["#r=x", "amigo"], ["#xis", "direto"], ["#de=outra", "direto"]]) {
    const a = aparelho();
    a.abrir(hash).visita();
    assert.deepEqual(a.somas(), [["0:ativos", `0:volta/${origem}/0`]], hash);
  }
});

test("quem já jogava antes entra só nos ativos, para sempre", () => {
  const a = aparelho({ guardado: { pref: { contra: "pc" } } });
  const m = a.abrir("#v=x");
  m.visita(); m.comecou(); m.terminou("pc");
  assert.deepEqual(a.somas(), [["0:ativos"], ["0:partidas/pc"]]);
  a.agora += DIA;
  a.abrir().visita();
  assert.deepEqual(a.somas(), [["1:ativos"]]);
});

test("quem abriu sem tocar continua novo, mesmo que o jogo tenha guardado algo", () => {
  const a = aparelho();
  a.abrir();
  a.guardado.trofeuV = 2;
  a.abrir("#v=x").visita();
  assert.deepEqual(a.somas(), [["0:ativos", "0:volta/amigo/0"]]);
});

test("a primeira partida conta uma vez, só no dia da chegada; as partidas contam sempre", () => {
  const a = aparelho(), m = a.abrir();
  m.visita(); a.somas();
  m.comecou(); m.comecou();
  assert.deepEqual(a.somas(), [["0:primeira/direto/comecou"]]);
  m.terminou("pc"); m.terminou("dia");
  assert.deepEqual(a.somas(), [["0:partidas/pc", "0:primeira/direto/terminou"], ["0:partidas/dia"]]);
  a.agora += DIA;
  m.comecou(); m.terminou("vivo");
  assert.deepEqual(a.somas(), [["1:ativos", "1:volta/direto/1"], ["1:partidas/vivo"]]);
});

test("quem termina sem ter sido visto começando conta nos dois passos", () => {
  const a = aparelho(), m = a.abrir();
  m.visita(); a.somas();
  m.terminou("vivo");
  assert.deepEqual(a.somas(), [["0:partidas/vivo", "0:primeira/direto/comecou", "0:primeira/direto/terminou"]]);
});

test("tipo de partida desconhecido não vai para o banco", () => {
  const a = aparelho(), m = a.abrir();
  m.visita(); a.somas();
  m.terminou("xis"); m.terminou(undefined);
  assert.deepEqual(a.somas(), []);
});

test("sem internet espera; com ela de volta no mesmo dia, conta", () => {
  const a = aparelho(), m = a.abrir();
  a.rede = false;
  m.visita(); m.comecou(); m.terminou("pc");
  assert.deepEqual(a.somas(), []);
  a.rede = true;
  m.visita();
  assert.deepEqual(a.somas(), [["0:ativos", "0:volta/direto/0"]]);
});

test("se a resposta se perde, não repete", async () => {
  const a = aparelho({ resposta: { ok: false, tentarDepois: true } });
  a.abrir().visita();
  await null; await null;
  a.abrir().visita();
  assert.equal(a.somas().length, 1);
});

test("se o banco recusa, nada foi contado: tenta só na próxima vez que abrir", async () => {
  const a = aparelho({ resposta: { ok: false, tentarDepois: false } }), m = a.abrir();
  a.agora = INICIO - 400 * DIA; // relógio errado
  m.visita();
  await null; await null;
  m.visita(); m.comecou(); m.terminou("pc");
  assert.equal(a.somas().length, 1);
  a.agora = INICIO; a.resposta = { ok: true };
  a.abrir().visita();
  assert.deepEqual(a.somas(), [["0:ativos", "0:volta/direto/0"]], "chega no dia certo");
});

test("relógio que voltou no tempo não inventa dia negativo", () => {
  const a = aparelho();
  a.abrir().visita(); a.somas();
  a.agora = INICIO - 2 * DIA;
  a.abrir().visita();
  assert.deepEqual(a.somas(), [["-2:ativos"]]);
});

test("duas abas contam uma vez", () => {
  const a = aparelho(), uma = a.abrir(), outra = a.abrir();
  uma.visita(); outra.visita(); uma.comecou(); outra.comecou();
  assert.deepEqual(a.somas(), [["0:ativos", "0:volta/direto/0"], ["0:primeira/direto/comecou"]]);
});

test("desligada, não envia nada; a escolha fica guardada no aparelho", async () => {
  const a = aparelho(), m = a.abrir();
  assert.equal(m.ligada(), true);
  m.visita(); a.somas();
  m.ligar(false);
  a.agora += DIA;
  m.visita(); m.comecou(); m.terminou("pc");
  const n = a.abrir();
  assert.equal(n.ligada(), false);
  n.visita();
  assert.deepEqual(a.somas(), []);
  n.ligar(true);
  n.visita();
  assert.deepEqual(a.somas(), [["1:ativos", "1:volta/direto/1"]]);
});

test("desligar enquanto o banco responde não é desfeito pela recusa", async () => {
  const a = aparelho({ resposta: { ok: false, tentarDepois: false } }), m = a.abrir();
  m.visita(); m.ligar(false);
  await null; await null;
  assert.equal(a.abrir().ligada(), false);
});

test("neste computador, sem banco ou sem armazenamento, nada é enviado", () => {
  const a = aparelho(), sem = aparelho({ ligado: false });
  for (const m of [a.abrir("", { conta: false }), a.abrir("", { guardar() {}, ler: (k, p) => p }), sem.abrir()]) { m.visita(); m.comecou(); m.terminou("pc"); }
  assert.deepEqual([a.enviados, sem.enviados], [[], []]);
});

test("o aparelho guarda só dias, a origem e marcas de sim ou não", () => {
  const a = aparelho(), m = a.abrir("#v=segredo");
  m.visita(); m.comecou(); m.terminou("pc"); m.ligar(false);
  const d = Dia.numero(INICIO);
  assert.deepEqual(a.guardado.medida, { antigo: false, dia: d, chegou: d, origem: "amigo", comecou: true, terminou: true, desligada: true });
});

test("medida guardada estragada não quebra o jogo", () => {
  for (const ruim of ["x", 7, [], { chegou: "ontem", dia: {} , origem: "../x" }]) {
    const a = aparelho({ guardado: { medida: ruim } }), m = a.abrir();
    m.visita(); m.comecou(); m.terminou("pc");
    for (const s of a.somas().flat()) assert.match(s, /^0:(ativos|partidas\/pc|(volta\/direto\/0)|primeira\/direto\/(comecou|terminou))$/);
  }
});
