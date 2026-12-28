const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const Dia = require("./dia.js");
const V = require("./vivo.js");
const K = require("./competitivo.js");

const rng = (texto) => Dia.gerador(V.sementeDe(texto));
const sementes = (n, prefixo = "s") => Array.from({ length: n }, (_, i) => K.semente(`${prefixo}${i}`, i + 1, 1798000000000 + i));

test("o teto do robô sobe com os troféus e para em 100", () => {
  assert.deepEqual([0, 9, 10, 50, 100, 200, 350, 500, 700, 899, 900, 5000].map(K.teto), [10, 10, 11, 15, 20, 30, 45, 60, 80, 99, 100, 100]);
});

test("o nível da partida fica entre o teto menos 10 e o teto, com os dois extremos", () => {
  for (const trofeus of [0, 5, 50, 140, 905]) {
    const teto = K.teto(trofeus), saiu = new Set();
    const sorte = rng(`nivel${trofeus}`);
    for (let i = 0; i < 600; i++) saiu.add(K.nivelDaPartida(sorte, trofeus));
    assert.deepEqual([...saiu].sort((a, b) => a - b), Array.from({ length: 11 }, (_, i) => teto - 10 + i), `${trofeus} troféus`);
  }
  assert.equal(K.nivelDaPartida(() => 0, 50), 5);
  assert.equal(K.nivelDaPartida(() => 0.999999, 50), 15);
});

test("o sorteio traz todos os tipos e disputas, nunca maletas, e velho só em clube e época", () => {
  const vistos = new Set();
  for (const s of sementes(1500)) {
    const m = K.modoDe(s);
    assert.ok(["epoca", "clube", "letra"].includes(m.tipo), m.tipo);
    assert.ok(["forca", "alto", "baixo", "velho"].includes(m.disputa), m.disputa);
    if (m.disputa === "velho") assert.equal(m.tipo, "epoca");
    if (m.tipo === "letra") assert.equal(m.pacote, undefined);
    else assert.ok(["BR", "EU"].includes(m.pacote));
    vistos.add(`${m.tipo}:${m.disputa}:${m.pacote || "-"}`);
  }
  // clube e época: 4 disputas x 2 pacotes; só o clube: 3 x 2; letra: 3.
  assert.equal(vistos.size, 8 + 6 + 3);
});

test("a mesma semente dá a mesma partida em qualquer aparelho, sem usar o acaso do navegador", () => {
  const original = Math.random;
  Math.random = () => assert.fail("usou Math.random");
  try {
    for (const s of sementes(60, "rep")) assert.deepEqual(K.partidaDe(s, 140), K.partidaDe(s, 140));
  } finally { Math.random = original; }
  assert.notDeepEqual(K.partidaDe(K.semente("ana", 1, 5), 140), K.partidaDe(K.semente("ana", 2, 5), 140));
});

test("a partida respeita o modo sorteado, o nível dos troféus e tem um robô da lista", () => {
  for (const s of sementes(200, "p")) {
    const p = K.partidaDe(s, 50), m = K.modoDe(s);
    assert.equal(p.disputa, m.disputa);
    assert.equal(R.tipoDe(p.ids), m.tipo);
    if (m.pacote) assert.equal(R.sorteioDe(p.ids[0]).pacote, m.pacote);
    assert.equal(p.ids.length, 5);
    assert.ok(!p.ids.includes(p.reserva));
    assert.ok(p.nivel >= 5 && p.nivel <= 15, String(p.nivel));
    assert.ok(K.ROBOS.includes(p.rival.nome), p.rival.nome);
  }
});

test("todo modo sorteado passa por codificar e decodificar", () => {
  for (const s of sementes(600, "cod")) {
    const p = K.partidaDe(s, 900);
    const c = R.codificar({ ids: p.ids, reserva: p.reserva, disputa: p.disputa, a: p.rival, b: p.rival });
    assert.ok(c.length < 2400, String(c.length));
    const d = R.decodificar(c);
    assert.ok(d, `${s} ${p.disputa} ${p.ids}`);
    assert.deepEqual(d.b, p.rival);
    assert.deepEqual([d.ids, d.reserva, R.disputaDe(d.disputa)], [p.ids, p.reserva, p.disputa]);
  }
});

test("a força média do robô cresce com o nível", () => {
  const media = (nivel) => {
    let soma = 0;
    for (const s of sementes(300, "f")) {
      const p = K.partidaDe(s, 0);
      soma += R.resumo(K.robo(p.ids, nivel, rng(s), "forca").time, "forca").valor;
    }
    return soma / 300;
  };
  const [fraco, medio, forte] = [0, 50, 100].map(media);
  assert.ok(fraco + 30 < medio && medio + 30 < forte, `${fraco} ${medio} ${forte}`);
});

test("robô de nível 100 lembra em toda rodada e é rápido; o de nível 0 às vezes deixa a vaga vazia e é lento", () => {
  let vazias = 0;
  for (const s of sementes(200, "n")) {
    const p = K.partidaDe(s, 0);
    const craque = K.robo(p.ids, 100, rng(s), p.disputa), novato = K.robo(p.ids, 0, rng(s), p.disputa);
    assert.equal(craque.time.length, 5, s);
    assert.ok(craque.tempo >= 5 * 4000 && craque.tempo <= 5 * 11000, String(craque.tempo));
    vazias += 5 - novato.time.length;
    assert.ok(novato.tempo >= 5 * 12000 && novato.tempo <= 5 * 20000, String(novato.tempo));
  }
  // Nível 0 não lembra de ninguém em metade das rodadas.
  assert.ok(vazias > 400 && vazias < 600, String(vazias));
});

test("vitória soma 30, derrota tira 25 sem passar de zero e empate não muda", () => {
  assert.deepEqual([K.aplicar(140, "v"), K.aplicar(140, "d"), K.aplicar(10, "d"), K.aplicar(0, "d"), K.aplicar(140, "e")], [170, 115, 0, 0, 140]);
});

test("a semente junta a pessoa, o número da partida e o horário do servidor", () => {
  assert.equal(K.semente("ana", 7, 1798000000000), "ana:7:1798000000000");
});

// ---------- A partida contra o robô, com um banco de mentira ----------
const T = require("./trofeus.js");

// Guarda como o banco guarda e imita só as duas recusas que o jogo precisa entender: dia errado ao começar e prazo ao terminar.
function bancoFalso(servidor) {
  const dados = {}, pedidos = [];
  const partes = (c) => c.split("/");
  const pegar = (c) => partes(c).reduce((no, k) => (no == null ? null : no[k] ?? null), dados);
  const gravarEm = (c, v) => {
    const ks = partes(c), ultimo = ks.pop();
    let no = dados;
    for (const k of ks) no = no[k] ||= {};
    if (v === null) delete no[ultimo]; else no[ultimo] = v;
  };
  const falha = [];
  const resolver = (v) => (v && typeof v === "object" ? (v[".sv"] ? servidor() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolver(x)]))) : v);
  async function escrever(mapa) {
    const como = falha.shift();
    if (como === "sem rede") return { ok: false, tentarDepois: true };
    if (como === "recusa") return { ok: false, tentarDepois: false };
    for (const [c, v] of Object.entries(mapa)) {
      const [no, uid, parte] = partes(c);
      if (no !== "comp" || parte !== "jogo") continue;
      if (!v.r && mapa[`comp/${uid}/eu`].dia !== Dia.numero(servidor())) return { ok: false, tentarDepois: false };
      if (v.r && servidor() > pegar(`comp/${uid}/jogo`).em + 600000) return { ok: false, tentarDepois: false };
    }
    const valor = resolver(mapa);
    for (const [c, v] of Object.entries(valor)) gravarEm(c, structuredClone(v));
    pedidos.push(valor);
    // Como o emulador responde: os caminhos voltam aninhados.
    const aninhado = {};
    for (const [c, v] of Object.entries(valor)) partes(c).reduce((no, k, i, ks) => (i === ks.length - 1 ? (no[k] = v) : (no[k] ||= {})), aninhado);
    return como === "resposta perdida" ? { ok: false, tentarDepois: true } : { ok: true, valor: aninhado };
  }
  return {
    ligado: true, dados, pedidos, pegar, gravarEm, falha, semRede: false,
    async ler(c) { return this.semRede ? { ok: false, tentarDepois: true } : { ok: true, valor: structuredClone(pegar(c)) }; },
    async gravar(mapa) { const r = this.semRede ? { ok: false, tentarDepois: true } : await escrever(mapa); return r.ok ? { ok: true } : r; },
    async gravarValor(mapa) { return this.semRede ? { ok: false, tentarDepois: true } : escrever(mapa); },
  };
}
const MEIO_DIA = Date.UTC(2026, 11, 28, 15);
// Um "aparelho": o armazenamento dele, o relógio dele e a mesma conta no mesmo banco.
function mundo() {
  const relogio = { agora: MEIO_DIA };
  const banco = bancoFalso(() => relogio.agora);
  const aparelho = (desvio = 0, uid = "ana") => {
    const local = new Map();
    const ler = (k, padrao) => (local.has(k) ? JSON.parse(local.get(k)) : padrao);
    const guardar = (k, v) => { if (v === null) local.delete(k); else local.set(k, JSON.stringify(v)); };
    const comp = K.criar({ banco, pessoa: () => (uid ? { uid, nome: "Ana" } : null), ler, guardar, marca: T.marcaDaBase, agora: () => relogio.agora + desvio });
    return { ...comp, local, ler, guardar };
  };
  return { relogio, banco, aparelho };
}
// Joga a partida até o fim com o computador difícil, e diz o que aconteceu.
function jogar(partida, semente = "eu") {
  const eu = R.montarComputador(partida.ids, "dificil", rng(semente), partida.disputa);
  return K.registroDe(partida, { nome: "Ana", time: eu.time, tempo: eu.tempo });
}
const eu = (banco) => banco.pegar("comp/ana/eu");

test("começar grava a partida e desconta a derrota antes de mostrar o sorteio", async () => {
  const { banco, aparelho, relogio } = mundo(), a = aparelho();
  banco.gravarEm("comp/ana/eu", { t: 140, n: 6, v: 5, d: 1, e: 0, dia: Dia.numero(relogio.agora), hoje: 2 });
  const r = await a.comecar();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(eu(banco), { t: 115, n: 7, v: 5, d: 2, e: 0, dia: Dia.numero(relogio.agora), hoje: 3 });
  assert.deepEqual(banco.pegar("comp/ana/jogo"), { n: 7, em: relogio.agora, antes: 140, adv: "robo" });
  assert.deepEqual(r.partida, { ...K.partidaDe(K.semente("ana", 7, relogio.agora), 140), uid: "ana", n: 7, em: relogio.agora, antes: 140 });
  assert.deepEqual(a.ler("comp"), { uid: "ana", n: 7, fase: "comecando" });
  // O início mostra o total guardado, já com a derrota descontada.
  assert.deepEqual(a.ler("compEu"), { uid: "ana", t: 115 });
});

test("vitória, derrota e empate chegam ao banco com o registro da partida", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  const vistos = new Set();
  for (let i = 0; i < 40 && vistos.size < 2; i++) {
    const { partida } = await a.comecar(), antes = eu(banco).t + (partida.antes < 25 ? partida.antes : 25);
    assert.equal(antes, partida.antes);
    const reg = jogar(partida, `jogo${i}`);
    const fim = await a.terminar(reg);
    assert.equal(fim.ok, true, JSON.stringify(fim));
    assert.equal(fim.r, reg.r);
    assert.equal(fim.antes, partida.antes);
    assert.equal(fim.total, K.aplicar(partida.antes, reg.r));
    assert.equal(eu(banco).t, fim.total);
    assert.deepEqual(banco.pegar(`comp/ana/p/${partida.n % 20}`), { n: partida.n, em: partida.em, antes: partida.antes, r: reg.r, versao: K.VERSAO, marca: T.marcaDaBase(), nivel: partida.nivel, c: reg.c });
    assert.equal(banco.pegar("comp/ana/jogo").r, reg.r);
    assert.equal(a.ler("compPendente"), undefined);
    assert.equal(a.ler("comp"), undefined);
    assert.deepEqual(a.ler("compEu"), { uid: "ana", t: fim.total });
    vistos.add(reg.r);
    // Sem esperar o dia virar.
    banco.gravarEm("comp/ana/eu/hoje", 0);
  }
  assert.ok(vistos.has("v") && vistos.has("d"), [...vistos].join());
});

test("o código do registro diz quem venceu, igual à tela de duelos", async () => {
  const { aparelho } = mundo(), a = aparelho();
  const { partida } = await a.comecar(), reg = jogar(partida);
  const d = R.decodificar(reg.c);
  assert.deepEqual([d.ids, d.reserva, d.b.nome], [partida.ids, partida.reserva, partida.rival.nome]);
  assert.equal(R.comparar(d.a, d.b, d.disputa).vencedor, { v: "a", d: "b", e: null }[reg.r]);
});

test("sem internet não começa, e nada fica pela metade", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  banco.semRede = true;
  assert.deepEqual(await a.comecar(), { ok: false, motivo: "rede" });
  banco.semRede = false;
  banco.falha.push("sem rede");
  assert.deepEqual(await a.comecar(), { ok: false, motivo: "rede" });
  assert.equal(eu(banco), null);
  assert.deepEqual(await a.retomar(), { tipo: "nada" });
  assert.equal(a.ler("comp"), undefined);
});

test("resposta perdida ao começar: o jogo confere no banco e segue a mesma partida", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  banco.falha.push("resposta perdida");
  const r = await a.comecar();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.partida.n, 1);
  assert.equal(eu(banco).n, 1);
});

test("recusa das regras aparece como recusa", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  banco.falha.push("recusa", "recusa", "recusa");
  assert.deepEqual(await a.comecar(), { ok: false, motivo: "recusado" });
  assert.equal(a.ler("comp"), undefined);
  assert.deepEqual(await aparelho(0, null).comecar(), { ok: false, motivo: "conta" });
});

test("dez por dia: a 11ª não começa, e no dia seguinte começa", async () => {
  const { banco, aparelho, relogio } = mundo(), a = aparelho();
  banco.gravarEm("comp/ana/eu", { t: 100, n: 10, v: 5, d: 5, e: 0, dia: Dia.numero(relogio.agora), hoje: 10 });
  assert.equal((await a.estado()).hoje, 10);
  assert.deepEqual(await a.comecar(), { ok: false, motivo: "limite" });
  assert.equal(banco.pedidos.length, 0);
  relogio.agora += 86400000;
  assert.equal((await a.estado()).hoje, 0);
  assert.equal((await a.comecar()).ok, true);
  assert.equal(eu(banco).hoje, 1);
});

test("celular com o relógio um dia errado ainda joga, porque o dia é o do servidor", async () => {
  for (const desvio of [86400000, -86400000]) {
    const { banco, aparelho, relogio } = mundo(), a = aparelho(desvio);
    const r = await a.comecar();
    assert.equal(r.ok, true, `${desvio}: ${JSON.stringify(r)}`);
    assert.equal(eu(banco).dia, Dia.numero(relogio.agora));
    // Depois do primeiro começo o jogo sabe a hora do servidor.
    assert.equal((await a.estado()).hoje, 1);
  }
});

test("internet cai no fim: o resultado fica guardado e vai depois, dentro do prazo", async () => {
  const { banco, aparelho, relogio } = mundo(), a = aparelho();
  const { partida } = await a.comecar(), reg = jogar(partida);
  banco.semRede = true;
  assert.deepEqual(await a.terminar(reg), { ok: false, motivo: "rede" });
  assert.equal(a.ler("compPendente").n, 1);
  assert.equal(a.ler("comp"), undefined);
  relogio.agora += 300000;
  banco.semRede = false;
  const r = await a.reenviar();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(eu(banco).t, K.aplicar(0, reg.r));
  assert.equal(a.ler("compPendente"), undefined);
  assert.equal(await a.reenviar(), null);
});

test("passou o prazo sem internet: fica a derrota e o pendente é jogado fora", async () => {
  const { banco, aparelho, relogio } = mundo(), a = aparelho();
  const { partida } = await a.comecar();
  banco.semRede = true;
  await a.terminar(jogar(partida));
  relogio.agora += 601000;
  banco.semRede = false;
  assert.deepEqual(await a.reenviar(), { ok: false, motivo: "prazo" });
  assert.equal(a.ler("compPendente"), undefined);
  assert.equal(eu(banco).d, 1);
});

test("resposta perdida ao terminar: reenviar não conta duas vezes", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  const { partida } = await a.comecar(), reg = jogar(partida);
  banco.falha.push("resposta perdida");
  assert.deepEqual(await a.terminar(reg), { ok: false, motivo: "rede" });
  const total = eu(banco).t, r = await a.reenviar();
  assert.deepEqual(r, { ok: true, r: reg.r, antes: 0, total });
  assert.equal(eu(banco).t, total);
});

test("reabrir a página continua a partida dentro do prazo; depois disso ela está perdida", async () => {
  const { aparelho, relogio } = mundo(), a = aparelho();
  const { partida } = await a.comecar();
  // Fechou antes mesmo de a tela guardar a partida: a volta vem do banco.
  let volta = await a.retomar();
  assert.equal(volta.tipo, "continuar");
  assert.deepEqual(volta.partida, partida);
  // Com a partida guardada pela tela, ela volta como estava.
  const salvo = { uid: "ana", n: partida.n, fase: "jogando", em: partida.em, ids: partida.ids, time: [] };
  a.guardar("comp", salvo);
  volta = await a.retomar();
  assert.deepEqual([volta.tipo, volta.salvo], ["continuar", salvo]);
  relogio.agora += 600001;
  assert.deepEqual(await a.retomar(), { tipo: "perdida" });
  assert.equal(a.ler("comp"), undefined);
  assert.deepEqual(await a.retomar(), { tipo: "nada" });
});

test("sem internet, a partida guardada continua no aparelho", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  const { partida } = await a.comecar();
  a.guardar("comp", { uid: "ana", n: partida.n, fase: "jogando", em: partida.em });
  banco.semRede = true;
  assert.equal((await a.retomar()).tipo, "continuar");
});

test("outro aparelho começa: a partida do primeiro vale como derrota", async () => {
  const { banco, aparelho } = mundo(), a = aparelho(), b = aparelho();
  const primeira = (await a.comecar()).partida;
  a.guardar("comp", { uid: "ana", n: 1, fase: "jogando", em: primeira.em });
  assert.equal((await b.estado()).aberta, true);
  await b.comecar();
  assert.deepEqual(await a.retomar(), { tipo: "perdida" });
  assert.deepEqual(await a.terminar(jogar(primeira)), { ok: false, motivo: "outra" });
  assert.equal(eu(banco).d, 2);
});

test("a partida guardada de outra conta não é mexida", async () => {
  const { aparelho } = mundo(), a = aparelho(0, "bia");
  a.guardar("comp", { uid: "ana", n: 1, fase: "jogando", em: MEIO_DIA });
  assert.deepEqual(await a.retomar(), { tipo: "nada" });
  assert.equal(a.ler("comp").uid, "ana");
});

test("quem está no ranking manda o total novo junto, no começo e no fim", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  banco.gravarEm("compRanking/ana", { nome: "Ana", t: 60 });
  banco.gravarEm("comp/ana/eu", { t: 60, n: 2, v: 2, d: 0, e: 0, dia: 0, hoje: 0 });
  const { partida } = await a.comecar();
  assert.equal(banco.pegar("compRanking/ana/t"), 35);
  const r = await a.terminar(jogar(partida));
  assert.equal(banco.pegar("compRanking/ana/t"), r.total);
});
