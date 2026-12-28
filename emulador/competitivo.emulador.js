// Ataques às regras do modo competitivo no emulador real do Firebase Realtime Database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js");
const R = require("../regras.js");
const T = require("../trofeus.js");
const Dia = require("../dia.js");
const K = require("../competitivo.js");
const { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho, consulta) => pedir("GET", caminho, { uid, consulta });
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const apagar = (uid, caminho) => pedir("DELETE", caminho, { uid });
async function passa(p, nome = "") { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome = "") { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

let seq = 0;
async function conta(extra = {}) {
  const uid = `c${++seq}x${novoId().slice(0, 6)}`;
  await admin.por(`usuarios/${uid}`, { nome: "Ana", jogador: novoId(), termos: { v: 5, em: 1 } });
  if (extra.eu) await admin.por(`comp/${uid}`, { eu: extra.eu, jogo: extra.jogo || { n: extra.eu.n, em: 1, antes: extra.eu.t, adv: "robo", r: "d" } });
  return uid;
}
const hoje = () => Dia.numero(Date.now());
const lerComp = async (uid) => (await admin.ler(`comp/${uid}`)) || {};

// O pedido que o jogo faz para começar e para terminar. `troca` deixa o atacante mudar qualquer valor.
async function inicio(uid, troca = {}) {
  const { eu } = await lerComp(uid), antes = eu ? eu.t : 0, n = eu ? eu.n + 1 : 1;
  const novo = { t: Math.max(0, antes - 25), n, v: eu?.v || 0, d: (eu?.d || 0) + 1, e: eu?.e || 0, dia: hoje(), hoje: eu?.dia === hoje() ? eu.hoje + 1 : 1 };
  return { [`comp/${uid}/eu`]: { ...novo, ...troca.eu }, [`comp/${uid}/jogo`]: { n, em: AGORA, antes, adv: "robo", ...troca.jogo }, ...troca.mais };
}
async function fim(uid, r, troca = {}) {
  const { eu, jogo } = await lerComp(uid);
  const novo = { ...eu, t: r === "v" ? jogo.antes + 30 : r === "e" ? jogo.antes : eu.t, v: eu.v + (r === "v"), e: eu.e + (r === "e"), d: eu.d - (r !== "d"), ...troca.eu };
  const teto = K.teto(jogo.antes);
  const p = { n: jogo.n, em: jogo.em, antes: jogo.antes, r, nivel: teto - 3, versao: K.VERSAO, marca: "abc123", c: "WzEsInRlc3RlIl0", ...troca.p };
  return { [`comp/${uid}/eu`]: novo, [`comp/${uid}/jogo`]: { ...jogo, r, ...troca.jogo }, [`comp/${uid}/p/${troca.vaga ?? jogo.n % 20}`]: p, ...troca.mais };
}
const comecar = async (uid, troca) => juntos(uid, await inicio(uid, troca));
const terminar = async (uid, r, troca) => juntos(uid, await fim(uid, r, troca));

test("uma partida certa: começa descontando a derrota e terminar devolve o que for", async () => {
  const uid = await conta();
  await passa(comecar(uid), "primeira");
  assert.deepEqual((await lerComp(uid)).eu, { t: 0, n: 1, v: 0, d: 1, e: 0, dia: hoje(), hoje: 1 });
  await passa(terminar(uid, "v"), "vitória");
  assert.deepEqual((await lerComp(uid)).eu, { t: 30, n: 1, v: 1, d: 0, e: 0, dia: hoje(), hoje: 1 });
  await passa(comecar(uid), "segunda");
  assert.equal((await lerComp(uid)).eu.t, 5);
  await passa(terminar(uid, "e"), "empate");
  assert.equal((await lerComp(uid)).eu.t, 30);
  await passa(comecar(uid), "terceira");
  await passa(terminar(uid, "d"), "derrota");
  assert.deepEqual((await lerComp(uid)).eu, { t: 5, n: 3, v: 1, d: 1, e: 1, dia: hoje(), hoje: 3 });
  // Começar de novo sem terminar a anterior: ela fica como derrota.
  await passa(comecar(uid), "quarta");
  await passa(comecar(uid), "quinta");
  assert.deepEqual((await lerComp(uid)).eu, { t: 0, n: 5, v: 1, d: 3, e: 1, dia: hoje(), hoje: 5 });
  assert.equal((await lerComp(uid)).p["3"].r, "d");
});

test("o total não se grava direto, e o começo não aceita número inventado", async () => {
  const uid = await conta({ eu: { t: 100, n: 4, v: 4, d: 0, e: 0, dia: hoje(), hoje: 4 } });
  await recusa(por(uid, `comp/${uid}/eu/t`, 900), "t sozinho");
  await recusa(por(uid, `comp/${uid}/eu`, { t: 900, n: 4, v: 4, d: 0, e: 0, dia: hoje(), hoje: 4 }), "eu sozinho");
  await recusa(juntos(uid, { [`comp/${uid}/eu`]: { t: 900, n: 4, v: 4, d: 0, e: 0, dia: hoje(), hoje: 4 }, [`comp/${uid}/jogo`]: { n: 4, em: 1, antes: 100, adv: "robo", r: "d" } }), "eu com o jogo de antes");
  await recusa(comecar(uid, { eu: { t: 100 } }), "sem descontar");
  await recusa(comecar(uid, { eu: { t: 75 + 900 } }), "t inventado");
  await recusa(comecar(uid, { eu: { v: 9 } }), "vitórias inventadas");
  await recusa(comecar(uid, { eu: { d: 0 } }), "derrota não contada");
  await recusa(comecar(uid, { eu: { hoje: 1 } }), "contagem do dia zerada");
  await recusa(comecar(uid, { eu: { dia: hoje() - 1 } }), "dia falso");
  await recusa(comecar(uid, { eu: { n: 4 }, jogo: { n: 4 } }), "mesmo número");
  await recusa(comecar(uid, { eu: { n: 9 }, jogo: { n: 9 } }), "número pulado");
  await recusa(comecar(uid, { jogo: { antes: 500 }, eu: { t: 475 } }), "antes falso");
  await recusa(comecar(uid, { jogo: { em: Date.now() + 3600000 } }), "em no futuro");
  await recusa(comecar(uid, { jogo: { em: Date.now() - 1000 } }), "em no passado");
  await recusa(comecar(uid, { jogo: { r: "v" } }), "já com vitória");
  await recusa(comecar(uid, { jogo: { adv: "ninguem" } }), "adversário inventado");
  await recusa(comecar(uid, { jogo: { sala: novoId(), lado: "a" } }), "robô com sala");
  await recusa(comecar(uid, { jogo: { adv: "pessoa", sala: novoId(), lado: "a" } }), "pessoa sem sala");
  await recusa(comecar(uid, { eu: { extra: 1 } }), "campo a mais em eu");
  await recusa(comecar(uid, { jogo: { extra: 1 } }), "campo a mais em jogo");
  const sem = await inicio(uid);
  await recusa(juntos(uid, { [`comp/${uid}/eu`]: sem[`comp/${uid}/eu`] }), "eu sem jogo");
  await recusa(juntos(uid, { [`comp/${uid}/jogo`]: sem[`comp/${uid}/jogo`] }), "jogo sem eu");
  await passa(comecar(uid), "o começo certo continua valendo");
});

test("primeira partida parte do zero", async () => {
  const uid = await conta();
  await recusa(comecar(uid, { jogo: { antes: 700 }, eu: { t: 675 } }), "começar já na Lenda");
  await recusa(comecar(uid, { eu: { v: 50 } }), "começar com vitórias");
});

test("sem conta no banco não há competitivo, e ninguém mexe no comp de outra pessoa", async () => {
  const semConta = `x${novoId()}`;
  await recusa(comecar(semConta), "sem cadastro");
  const ana = await conta(), bia = await conta();
  await passa(comecar(ana));
  await recusa(juntos(bia, await inicio(ana)), "começar pela outra");
  await recusa(juntos(bia, await fim(ana, "d")), "terminar pela outra");
  await recusa(ler(bia, `comp/${ana}`), "ler quem não está no ranking");
  await recusa(ler(undefined, `comp/${ana}`), "ler sem login");
  await passa(ler(ana, `comp/${ana}`), "ler o próprio");
});

test("terminar só a partida aberta, uma vez, com o total certo e dentro do prazo", async () => {
  const uid = await conta({ eu: { t: 100, n: 4, v: 4, d: 0, e: 0, dia: hoje(), hoje: 4 }, jogo: { n: 4, em: 1, antes: 70, adv: "robo", r: "v" } });
  await recusa(terminar(uid, "v", { jogo: { r: "v" } }), "vitória sem partida aberta");
  await passa(comecar(uid));
  await recusa(terminar(uid, "v", { eu: { t: 900 } }), "vitória valendo 900");
  await recusa(terminar(uid, "d", { eu: { t: 130 } }), "derrota que soma");
  await recusa(terminar(uid, "v", { eu: { v: 40 } }), "vitórias demais");
  await recusa(terminar(uid, "v", { eu: { d: 0, hoje: 0 } }), "apagando a contagem do dia");
  await recusa(terminar(uid, "v", { jogo: { antes: 500 }, eu: { t: 530 }, p: { antes: 500 } }), "antes trocado");
  await recusa(terminar(uid, "v", { jogo: { em: Date.now() + 1 }, p: { em: Date.now() + 1 } }), "em trocado");
  await recusa(terminar(uid, "x"), "resultado inventado");
  await passa(terminar(uid, "v"), "a vitória certa");
  await recusa(terminar(uid, "v", { eu: { t: 160, v: 6, d: -1 } }), "terminar duas vezes");
  await recusa(terminar(uid, "e"), "trocar o resultado depois");
  await passa(comecar(uid));
  await passa(terminar(uid, "d"));
  await recusa(terminar(uid, "v", { eu: { t: 135, v: 6, d: 0 } }), "virar a derrota em vitória");
});

test("depois de 10 minutos a partida já era", async () => {
  const uid = await conta();
  await passa(comecar(uid));
  await admin.por(`comp/${uid}/jogo/em`, Date.now() - 601000);
  await recusa(terminar(uid, "v"), "vitória atrasada");
  await recusa(terminar(uid, "d"), "nem a derrota muda mais nada");
  await admin.por(`comp/${uid}/jogo/em`, Date.now() - 590000);
  await passa(terminar(uid, "v"), "no último minuto");
});

test("sem limite de partidas por dia, com a contagem certa, e amanhã ela recomeça", async () => {
  const uid = await conta({ eu: { t: 100, n: 30, v: 10, d: 20, e: 0, dia: hoje(), hoje: 10 } });
  await recusa(comecar(uid, { eu: { hoje: 1 } }), "a 11ª fingindo ser a 1ª");
  await recusa(comecar(uid, { eu: { dia: hoje() + 1, hoje: 1 } }), "a 11ª fingindo ser amanhã");
  await passa(comecar(uid), "a 11ª");
  assert.equal((await lerComp(uid)).eu.hoje, 11);
  await admin.por(`comp/${uid}/eu/dia`, hoje() - 1);
  await passa(comecar(uid), "virou o dia");
  assert.equal((await lerComp(uid)).eu.hoje, 1);
});

test("nada some enquanto a conta existe", async () => {
  const uid = await conta();
  await passa(comecar(uid));
  await passa(terminar(uid, "v"));
  for (const caminho of [`comp/${uid}`, `comp/${uid}/eu`, `comp/${uid}/jogo`, `comp/${uid}/jogo/r`, `comp/${uid}/p`, `comp/${uid}/p/1`, `comp/${uid}/eu/t`]) await recusa(apagar(uid, caminho), caminho);
  await recusa(juntos(uid, { [`comp/${uid}`]: null }), "apagar por pedido conjunto");
  await admin.por(`usuarios/${uid}`, null);
  await passa(apagar(uid, `comp/${uid}`), "junto com a conta");
});

test("o registro da partida só entra no fim dela, na vaga certa e sem inventar", async () => {
  const uid = await conta();
  await passa(comecar(uid));
  await recusa(terminar(uid, "v", { vaga: 0 }), "vaga errada");
  await recusa(terminar(uid, "v", { vaga: 21 }), "vaga além da 19");
  await recusa(terminar(uid, "v", { mais: { [`comp/${uid}/p/7`]: { n: 7, em: 1, antes: 0, r: "v", nivel: 5, versao: 1, marca: "a", c: "WzEs" } } }), "uma partida a mais no histórico");
  await recusa(terminar(uid, "v", { p: { r: "d" } }), "registro diferente do resultado");
  await recusa(terminar(uid, "v", { p: { n: 2 } }), "outro número");
  await recusa(terminar(uid, "v", { p: { antes: 900, nivel: 95 } }), "troféus de antes falsos no registro");
  await recusa(terminar(uid, "v", { p: { nivel: 11 } }), "robô acima do teto");
  await recusa(terminar(uid, "v", { p: { nivel: -1 } }), "robô abaixo de zero");
  await recusa(terminar(uid, "v", { p: { nivel: 2.5 } }), "nível quebrado");
  await recusa(terminar(uid, "v", { p: { c: "qualquer coisa" } }), "código que não é do jogo");
  await recusa(terminar(uid, "v", { p: { c: `WzEs${"a".repeat(2400)}` } }), "código grande demais");
  await recusa(terminar(uid, "v", { p: { marca: "<b>" } }), "marca inválida");
  await recusa(terminar(uid, "v", { p: { extra: 1 } }), "campo a mais");
  const semRegistro = await fim(uid, "v");
  delete semRegistro[`comp/${uid}/p/1`];
  await recusa(juntos(uid, semRegistro), "terminar sem registro");
  await passa(terminar(uid, "v"), "o fim certo");
  await recusa(por(uid, `comp/${uid}/p/1/r`, "d"), "mexer no registro depois");
  await passa(comecar(uid));
  await recusa(juntos(uid, { [`comp/${uid}/p/1/c`]: "WzEsOutro" }), "trocar o time de uma partida passada");
});

test("o robô do registro fica na faixa dos troféus de antes", async () => {
  for (const [trofeus, fora, dentro] of [[0, [11], [0, 10]], [140, [3, 15], [4, 14]], [905, [30, 42], [31, 41]], [2571, [88, 100], [89, 99]], [2572, [89], [90, 100]], [5000, [89], [90, 100]]]) {
    const uid = await conta({ eu: { t: trofeus, n: 40, v: 40, d: 0, e: 0, dia: hoje() - 1, hoje: 1 } });
    await passa(comecar(uid));
    for (const nivel of fora) await recusa(terminar(uid, "d", { p: { nivel } }), `${trofeus}: nível ${nivel}`);
    await passa(terminar(uid, "d", { p: { nivel: dentro[0] } }), `${trofeus}: nível ${dentro[0]}`);
    await passa(comecar(uid));
    const t2 = (await lerComp(uid)).jogo.antes, teto = K.teto(t2);
    await passa(terminar(uid, "d", { p: { nivel: teto } }), `${trofeus}: teto ${teto}`);
  }
});

test("a v=26 ainda termina: a versão 1 fica na faixa antiga, que é sempre de robô mais forte", async () => {
  const uid = await conta({ eu: { t: 500, n: 40, v: 40, d: 0, e: 0, dia: hoje() - 1, hoje: 1 } });
  await passa(comecar(uid));
  for (const nivel of [20, 49, 61]) await recusa(terminar(uid, "v", { p: { versao: 1, nivel } }), `versão 1, nível ${nivel}`);
  await recusa(terminar(uid, "v", { p: { nivel: 55 } }), "nível antigo com a versão nova");
  await passa(terminar(uid, "v", { p: { versao: 1, nivel: 55 } }), "a partida da v=26");
});

test("ranking: entra quem quer, com o próprio total, e toda partida atualiza junto", async () => {
  const uid = await conta(), outra = await conta();
  await recusa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: 0 }), "entrar sem nunca ter jogado");
  await passa(comecar(uid));
  await passa(terminar(uid, "v"));
  await recusa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: 900 }), "t inventado");
  await recusa(por(outra, `compRanking/${uid}`, { nome: "Ana", t: 30 }), "pela outra pessoa");
  await recusa(por(uid, `compRanking/${uid}`, { nome: "<b>x</b>", t: 30 }), "nome com código");
  await recusa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: 30, email: "a@b" }), "campo a mais");
  await passa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: 30 }), "entrar");
  await recusa(comecar(uid), "começar sem atualizar o ranking");
  await recusa(comecar(uid, { mais: { [`compRanking/${uid}/t`]: 900 } }), "atualizar o ranking com outro número");
  await passa(comecar(uid, { mais: { [`compRanking/${uid}/t`]: 5 } }), "atualizando junto");
  await recusa(terminar(uid, "v"), "terminar sem atualizar o ranking");
  await passa(terminar(uid, "v", { mais: { [`compRanking/${uid}/t`]: 60 } }));
  // Quem está no ranking pode ser conferido; quem não está, não.
  await passa(ler(outra, `comp/${uid}`), "conferir quem está no ranking");
  await recusa(ler(undefined, `comp/${uid}`), "sem login");
  // A lista só sai ordenada por t e com no máximo 100.
  await passa(ler(outra, "compRanking", { orderBy: '"t"', limitToLast: "100" }), "top 100");
  await passa(ler(outra, "compRanking", { orderBy: '"t"', limitToLast: "50" }), "top 50");
  await recusa(ler(outra, "compRanking"), "lista inteira");
  await recusa(ler(outra, "compRanking", { orderBy: '"t"', limitToLast: "101" }), "101");
  await recusa(ler(outra, "compRanking", { orderBy: '"nome"', limitToLast: "10" }), "outra ordem");
  await recusa(ler(undefined, "compRanking", { orderBy: '"t"', limitToLast: "10" }), "sem login");
  await passa(ler(uid, `compRanking/${uid}`), "ver a própria entrada");
  await passa(apagar(uid, `compRanking/${uid}`), "sair do ranking");
  await passa(comecar(uid), "fora do ranking não precisa atualizar nada");
});

test("quem está bloqueado não entra no ranking", async () => {
  const uid = await conta();
  await passa(comecar(uid));
  await passa(terminar(uid, "v"));
  await admin.por(`bloqueados/${uid}`, true);
  await recusa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: 30 }), "bloqueado");
});

// ---------- O jogo de verdade contra as regras de verdade ----------
function aparelho(uid, desvio = 0) {
  const local = new Map();
  const ler = (k, padrao) => (local.has(k) ? JSON.parse(local.get(k)) : padrao);
  const guardar = (k, v) => { if (v === null) local.delete(k); else local.set(k, JSON.stringify(v)); };
  const banco = Banco.criar({ url: BANCO, buscar: (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o), token: async () => token(uid) });
  return { ler, guardar, ...K.criar({ banco, pessoa: () => ({ uid, nome: "Ana" }), ler, guardar, marca: T.marcaDaBase, agora: () => Date.now() + desvio }) };
}
const jogar = (p) => { const x = R.montarComputador(p.ids, "dificil", Math.random, p.disputa); return K.registroDe(p, { nome: "Ana", time: x.time, tempo: x.tempo }); };

test("o jogo começa e termina partidas, dentro e fora do ranking, sem limite no dia", async () => {
  const uid = await conta(), a = aparelho(uid);
  for (let i = 1; i <= 12; i++) {
    const r = await a.comecar();
    assert.equal(r.ok, true, `${i}: ${JSON.stringify(r)}`);
    const fim = await a.terminar(jogar(r.partida));
    assert.equal(fim.ok, true, `${i}: ${JSON.stringify(fim)}`);
    assert.equal((await lerComp(uid)).eu.t, fim.total);
    if (i === 3) await passa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: fim.total }));
    if (i > 3) assert.equal(await admin.ler(`compRanking/${uid}/t`), fim.total);
  }
  // Chaves numéricas voltam como lista, com buracos.
  assert.equal(Object.values((await lerComp(uid)).p).filter(Boolean).length, 12);
});

test("o jogo com o relógio um dia errado ainda grava a partida", async () => {
  const uid = await conta(), r = await aparelho(uid, 86400000).comecar();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await lerComp(uid)).eu.dia, hoje());
});

test("o segundo aparelho começa e o primeiro fica com a derrota", async () => {
  const uid = await conta(), a = aparelho(uid), b = aparelho(uid);
  const primeira = (await a.comecar()).partida;
  await b.comecar();
  assert.deepEqual(await a.terminar(jogar(primeira)), { ok: false, motivo: "outra" });
  assert.equal((await lerComp(uid)).eu.d, 2);
});

test("outra conta lê o ranking pelo jogo e confere as partidas de quem está nele, e só enquanto estiver", async () => {
  await admin.por("compRanking", null);
  const ana = await conta(), bia = await conta(), a = aparelho(ana), b = aparelho(bia);
  for (let i = 0; i < 3; i++) {
    const r = await a.comecar();
    assert.equal((await a.terminar(jogar(r.partida))).ok, true);
  }
  assert.equal((await b.conferirPessoa(ana)).motivo, "recusado", "antes de entrar no ranking ninguém lê");
  assert.deepEqual(await a.entrarNoRanking(), { ok: true });
  const lista = await b.ranking();
  assert.equal(lista.ok, true, JSON.stringify(lista));
  assert.deepEqual(lista.lista.map((x) => [x.uid, x.posicao, x.eu]), [[ana, 1, false]]);
  const c = await b.conferirPessoa(ana);
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.equal(c.status, "confere", JSON.stringify(c.partidas));
  assert.equal(c.partidas.length, 3);
  assert.deepEqual(await a.sairDoRanking(), { ok: true });
  await recusa(ler(bia, `comp/${ana}/p`), "saiu do ranking");
  assert.deepEqual((await b.ranking()).lista, []);
});

// ---------- Pessoa contra pessoa ----------
const V = require("../vivo.js");
// O jogo inteiro de uma pessoa: a sala ao vivo e o competitivo, contra as regras de verdade.
function pessoaDoJogo(uid) {
  const banco = Banco.criar({ url: BANCO, buscar: (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o), token: async () => token(uid) });
  const vivo = V.criar({ banco, pessoa: () => ({ uid, nome: "Ana", jogador: null }) });
  const local = new Map();
  const comp = K.criar({ banco, pessoa: () => ({ uid, nome: "Ana" }), ler: (k, p) => (local.has(k) ? JSON.parse(local.get(k)) : p),
    guardar: (k, v) => { if (v === null) local.delete(k); else local.set(k, JSON.stringify(v)); }, marca: T.marcaDaBase, julgarSala: (s) => vivo.lerResultado(s) });
  const busca = {
    criarSala: () => vivo.criarSala({ pacote: "BR", nome: "Ana", comp: true }),
    entrarSala: (sala) => vivo.entrarSala(sala, "Ana"),
    temRival: async (sala) => { const v = await vivo.lerVivo(sala); return Boolean(v.ok && v.valor && v.valor.jogadores.b); },
  };
  return { uid, vivo, comp, busca };
}
const naFila = (em = Date.now(), extra = {}) => ({ em, t: 0, ...extra });
async function salaComp(uid) {
  const r = await pessoaDoJogo(uid).vivo.criarSala({ pacote: "BR", nome: "Ana", comp: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.sala;
}

test("fila: cada um grava a própria entrada com a hora do servidor, e a lista só sai por consulta curta", async () => {
  await admin.por("fila", null);
  const ana = await conta(), bia = await conta();
  await recusa(por(ana, `fila/${ana}`, naFila(1)), "hora inventada");
  await recusa(por(ana, `fila/${bia}`, naFila(AGORA)), "fila de outra pessoa");
  await recusa(por("semcadastro", "fila/semcadastro", naFila(AGORA)), "sem conta no jogo");
  await passa(por(ana, `fila/${ana}`, naFila(AGORA)), "a própria");
  await recusa(ler(bia, "fila"), "lista inteira");
  await recusa(ler(bia, "fila", { orderBy: '"em"', limitToLast: "21" }), "lista grande");
  await recusa(ler(bia, `fila/${ana}`), "entrada de outra pessoa direto");
  await recusa(ler(null, "fila", { orderBy: '"em"', limitToLast: "20" }), "visitante");
  assert.ok((await passa(ler(bia, "fila", { orderBy: '"em"', limitToLast: "20" }), "consulta"))[ana]);
  await recusa(apagar(bia, `fila/${ana}`), "apagar a de outra pessoa");
  await passa(apagar(ana, `fila/${ana}`), "apagar a própria");
  await admin.por(`bloqueados/${ana}`, true);
  await recusa(por(ana, `fila/${ana}`, naFila(AGORA)), "bloqueado");
});

test("fila: só quem criou uma sala competitiva chama alguém, uma vez, e só entrada nova", async () => {
  await admin.por("fila", null);
  const ana = await conta(), bia = await conta(), caio = await conta();
  const daBia = await salaComp(bia), comum = (await pessoaDoJogo(bia).vivo.criarSala({ nome: "Bia" })).sala, doCaio = await salaComp(caio);
  await admin.por(`fila/${ana}`, naFila());
  await recusa(por(bia, `fila/${ana}/sala`, comum), "sala comum");
  await recusa(por(bia, `fila/${ana}/sala`, doCaio), "sala de outra pessoa");
  await recusa(por(bia, `fila/${ana}/sala`, novoId()), "sala que não existe");
  await recusa(juntos(bia, { [`fila/${ana}/sala`]: daBia, [`fila/${ana}/t`]: 999 }), "mexer nos troféus do outro");
  await recusa(por(bia, `fila/${ana}/em`, Date.now() - 1), "mexer na hora do outro");
  await passa(por(bia, `fila/${ana}/sala`, daBia), "chamada");
  await recusa(por(caio, `fila/${ana}/sala`, doCaio), "segunda chamada");
  await recusa(apagar(caio, `fila/${ana}/sala`), "desfazer a chamada");
  await admin.por(`fila/${ana}`, naFila(Date.now() - 16000));
  await recusa(por(bia, `fila/${ana}/sala`, daBia), "entrada velha");
  await admin.por(`fila/${ana}`, null);
  await recusa(por(bia, `fila/${ana}/sala`, daBia), "quem já saiu da fila");
});

test("sala competitiva: só entra quem a fila chamou, e só nos primeiros 8 segundos", async () => {
  await admin.por("fila", null);
  const ana = await conta(), bia = await conta(), caio = await conta();
  const sala = await salaComp(bia);
  await recusa(por(bia, `salas/${sala}/vivo/comp`, false), "desmarcar a sala");
  assert.equal((await pessoaDoJogo(caio).vivo.entrarSala(sala, "Caio")).ok, false, "de fora");
  await admin.por(`fila/${ana}`, naFila(Date.now(), { sala }));
  assert.equal((await pessoaDoJogo(caio).vivo.entrarSala(sala, "Caio")).ok, false, "chamaram outra pessoa");
  await admin.por(`salas/${sala}/vivo/criada`, Date.now() - 9000);
  assert.equal((await pessoaDoJogo(ana).vivo.entrarSala(sala, "Ana")).ok, false, "tarde demais");
  await admin.por(`salas/${sala}/vivo/criada`, Date.now() - 1000);
  assert.equal((await pessoaDoJogo(ana).vivo.entrarSala(sala, "Ana")).ok, true, "a chamada");
});

test("registro contra pessoa: só com os dois na sala competitiva, no próprio lado, antes da rodada 2, e termina só com a sala no fim", async () => {
  await admin.por("fila", null);
  const ana = await conta(), bia = await conta(), caio = await conta();
  const sala = await salaComp(bia);
  const adv = { adv: "pessoa", sala };
  await recusa(juntos(bia, await inicio(bia, { jogo: { ...adv, lado: "a" } })), "sozinha na sala");
  await admin.por(`fila/${ana}`, naFila(Date.now(), { sala }));
  assert.equal((await pessoaDoJogo(ana).vivo.entrarSala(sala, "Ana")).ok, true);
  await recusa(juntos(bia, await inicio(bia, { jogo: { ...adv, lado: "b" } })), "lado do outro");
  await recusa(juntos(caio, await inicio(caio, { jogo: { ...adv, lado: "a" } })), "de fora da sala");
  await admin.por(`salas/${sala}/vivo/rodadas/1/inicio`, Date.now());
  await recusa(juntos(bia, await inicio(bia, { jogo: { ...adv, lado: "a" } })), "depois da rodada 2");
  await admin.por(`salas/${sala}/vivo/rodadas/1`, null);
  await passa(juntos(bia, await inicio(bia, { jogo: { ...adv, lado: "a" } })), "os dois na sala");
  const registro = { nivel: null, c: null, sala, lado: "a" };
  await recusa(terminar(bia, "v", { p: registro }), "sala sem fim");
  await admin.por(`salas/${sala}/vivo/estado`, "fim");
  await recusa(terminar(bia, "v", { p: { ...registro, lado: "b" } }), "registro com o lado do outro");
  await passa(terminar(bia, "v", { p: registro }), "fim");
});

test("dois jogos se acham pela fila, jogam uma sala inteira, os totais mudam certo e um confere o outro", async () => {
  await admin.por("fila", null);
  const ana = pessoaDoJogo(await conta()), bia = pessoaDoJogo(await conta());
  const daAna = ana.comp.procurar(ana.busca);
  await new Promise((pronto) => setTimeout(pronto, 1500));
  const daBia = bia.comp.procurar(bia.busca);
  const [x, y] = await Promise.all([daAna, daBia]);
  assert.deepEqual([x.tipo, x.lado, y.tipo, y.lado], ["pessoa", "b", "pessoa", "a"], JSON.stringify([x, y]));
  assert.equal(x.sala, y.sala);
  const sala = x.sala;
  assert.equal(await admin.ler("fila"), null);
  assert.equal((await bia.comp.registrarSala(sala, "a")).ok, true);
  assert.equal((await ana.comp.registrarSala(sala, "b")).ok, true);
  assert.equal((await bia.vivo.iniciarRodada(sala, 0)).ok, true);
  // Ana não responde nada e Bia passa todas: a sala termina por ter sumido.
  for (let r = 0; r < 3; r++) {
    await admin.por(`salas/${sala}/vivo/rodadas/${r}/inicio`, Date.now() - 40000);
    if (r < 2) assert.equal((await bia.vivo.iniciarRodada(sala, r + 1)).ok, true, `rodada ${r + 2}`);
  }
  // Volta as rodadas no tempo para Bia ter respondido e Ana não.
  for (let r = 0; r < 3; r++) await admin.por(`salas/${sala}/vivo/rodadas/${r}/pronto/a`, Date.now() - 20000);
  assert.equal((await bia.vivo.encerrar(sala, { lado: "a", r: 2 })).ok, true);
  const res = await bia.vivo.lerResultado(sala);
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.vencedor, "a");
  assert.deepEqual(await bia.comp.terminar({ sala, r: "v" }), { ok: true, r: "v", antes: 0, total: 30 });
  assert.deepEqual(await ana.comp.terminar({ sala, r: "d" }), { ok: true, r: "d", antes: 0, total: 0 });
  assert.deepEqual(await bia.comp.entrarNoRanking(), { ok: true });
  const c = await ana.comp.conferirPessoa(bia.uid);
  assert.equal(c.status, "confere", JSON.stringify(c));
});

test("o cadastro não sai deixando o competitivo para trás: some tudo junto", async () => {
  for (const resto of ["comp", "compRanking", "fila"]) {
    const uid = await conta();
    await passa(comecar(uid));
    await passa(por(uid, `compRanking/${uid}`, { nome: "Ana", t: 0 }));
    await passa(por(uid, `fila/${uid}`, naFila(AGORA)));
    const tudo = { [`usuarios/${uid}`]: null, [`comp/${uid}`]: null, [`compRanking/${uid}`]: null, [`fila/${uid}`]: null };
    const { [`${resto}/${uid}`]: _, ...faltando } = tudo;
    await recusa(juntos(uid, faltando), `deixando ${resto}`);
    await passa(juntos(uid, tudo), "tudo junto");
  }
});

test.after(() => admin.limpar());
