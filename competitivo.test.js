const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const Dia = require("./dia.js");
const V = require("./vivo.js");
const K = require("./competitivo.js");

const rng = (texto) => Dia.gerador(V.sementeDe(texto));
const sementes = (n, prefixo = "s") => Array.from({ length: n }, (_, i) => K.semente(`${prefixo}${i}`, i + 1, 1798000000000 + i));

test("o teto do robô sobe com os troféus e para em 100", () => {
  assert.deepEqual([0, 28, 29, 50, 400, 800, 1200, 1600, 2000, 2571, 2572, 5000].map((t) => K.teto(t)), [10, 10, 11, 11, 24, 38, 52, 66, 80, 99, 100, 100]);
  // As partidas da versão 1 continuam com o robô que tinham.
  assert.deepEqual([0, 50, 200, 899, 900].map((t) => K.teto(t, 1)), [10, 15, 30, 99, 100]);
});

test("o nível da partida fica entre o teto menos 10 e o teto, com os dois extremos", () => {
  for (const trofeus of [0, 5, 50, 140, 905, 2600]) {
    const teto = K.teto(trofeus), saiu = new Set();
    const sorte = rng(`nivel${trofeus}`);
    for (let i = 0; i < 600; i++) saiu.add(K.nivelDaPartida(sorte, trofeus));
    assert.deepEqual([...saiu].sort((a, b) => a - b), Array.from({ length: 11 }, (_, i) => teto - 10 + i), `${trofeus} troféus`);
  }
  assert.equal(K.nivelDaPartida(() => 0, 400), 14);
  assert.equal(K.nivelDaPartida(() => 0.999999, 400), 24);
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
    const p = K.partidaDe(s, 400), m = K.modoDe(s);
    assert.equal(p.disputa, m.disputa);
    assert.equal(R.tipoDe(p.ids), m.tipo);
    if (m.pacote) assert.equal(R.sorteioDe(p.ids[0]).pacote, m.pacote);
    assert.equal(p.ids.length, 5);
    assert.ok(!p.ids.includes(p.reserva));
    assert.ok(p.nivel >= 14 && p.nivel <= 24, String(p.nivel));
    assert.ok(K.ROBOS.includes(p.rival.nome), p.rival.nome);
  }
});

test("todo modo sorteado passa por codificar e decodificar", () => {
  for (const s of sementes(600, "cod")) {
    const p = K.partidaDe(s, 2600);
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
  const aparelho = (desvio = 0, uid = "ana", extra = {}) => {
    const local = new Map();
    const ler = (k, padrao) => (local.has(k) ? JSON.parse(local.get(k)) : padrao);
    const guardar = (k, v) => { if (v === null) local.delete(k); else local.set(k, JSON.stringify(v)); };
    const comp = K.criar({ banco, pessoa: () => (uid ? { uid, nome: "Ana" } : null), ler, guardar, marca: T.marcaDaBase, agora: () => relogio.agora + desvio, ...extra });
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

test("sem limite por dia: a 11ª também vale, e no dia seguinte a conta recomeça", async () => {
  const { banco, aparelho, relogio } = mundo(), a = aparelho();
  banco.gravarEm("comp/ana/eu", { t: 100, n: 10, v: 5, d: 5, e: 0, dia: Dia.numero(relogio.agora), hoje: 10 });
  assert.equal((await a.estado()).hoje, 10);
  assert.equal((await a.comecar()).ok, true);
  assert.deepEqual([eu(banco).hoje, eu(banco).n, eu(banco).t], [11, 11, 75]);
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

// ---------- Conferência e ranking ----------
const MARCA = T.marcaDaBase();
// Uma partida jogada de verdade, com o registro que vai para o banco.
async function registrada(resultado) {
  const { banco, aparelho } = mundo(), a = aparelho();
  for (let i = 0; i < 40; i++) {
    const { partida } = await a.comecar(), reg = jogar(partida, `conf${i}`);
    await a.terminar(reg);
    if (!resultado || reg.r === resultado) return { banco, a, partida, registro: banco.pegar(`comp/ana/p/${partida.n % 20}`) };
    banco.gravarEm("comp/ana/eu/hoje", 0);
  }
  throw new Error(`não saiu ${resultado}`);
}
const refazer = (registro, mudar) => {
  const d = R.decodificar(registro.c);
  mudar(d);
  return R.codificar({ ids: d.ids, reserva: d.reserva, disputa: d.disputa, a: d.a, b: d.b });
};

test("partida certa confere, ganha ou perdida", async () => {
  for (const r of ["v", "d"]) {
    const { registro } = await registrada(r);
    assert.equal(K.conferirRegistro("ana", registro, MARCA), "confere", r);
  }
});

test("vencedor falso não confere", async () => {
  const { registro } = await registrada("d");
  assert.equal(K.conferirRegistro("ana", { ...registro, r: "v" }, MARCA), "nao");
  assert.equal(K.conferirRegistro("ana", { ...registro, r: "e" }, MARCA), "nao");
});

test("robô trocado por um mais fraco, ou sorteio, nível ou troféus falsos não conferem", async () => {
  const { registro } = await registrada("v");
  const erros = {
    "robô sem time": refazer(registro, (d) => { d.b.time = []; }),
    "robô mais lento": refazer(registro, (d) => { d.b.tempo += 90000; }),
    "outro nome de robô": refazer(registro, (d) => { d.b.nome = "Fulano"; }),
    "outra disputa": refazer(registro, (d) => { d.disputa = R.disputaDe(d.disputa) === "forca" ? "alto" : "forca"; }),
    "jogador fora da base": refazer(registro, (d) => { d.a.time[0] = { ...d.a.time[0], n: "Craque Inventado", x: 1 }; }),
    "código quebrado": "WzEsInh4Il0",
  };
  for (const [nome, c] of Object.entries(erros)) assert.equal(K.conferirRegistro("ana", { ...registro, c }, MARCA), "nao", nome);
  assert.equal(K.conferirRegistro("ana", { ...registro, nivel: registro.nivel === 0 ? 1 : registro.nivel - 1 }, MARCA), "nao", "nível");
  assert.equal(K.conferirRegistro("ana", { ...registro, antes: registro.antes + 500 }, MARCA), "nao", "troféus de antes");
  assert.equal(K.conferirRegistro("ana", { ...registro, em: registro.em + 1 }, MARCA), "nao", "outro horário");
  assert.equal(K.conferirRegistro("bia", registro, MARCA), "nao", "partida de outra pessoa");
});

test("uma partida da versão 1, com o robô de antes, ainda termina e confere", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  banco.gravarEm("comp/ana/eu", { t: 500, n: 6, v: 5, d: 1, e: 0, dia: 0, hoje: 0 });
  const { partida } = await a.comecar(), antiga = K.montar("ana", partida.n, partida.em, 500, 1);
  assert.ok(antiga.nivel >= 50 && partida.nivel <= 27, `${antiga.nivel} e ${partida.nivel}`);
  // O que a v=26 deixava guardado no aparelho não dizia a versão.
  const { versao, ...registro } = jogar({ ...antiga, versao: undefined });
  await a.terminar(registro);
  const gravado = Object.values(banco.pegar("comp/ana/p")).find((p) => p && p.n === partida.n);
  assert.equal(gravado.versao, 1);
  assert.equal(K.conferirRegistro("ana", gravado, MARCA), "confere");
  assert.equal(K.conferirRegistro("ana", { ...gravado, versao: 2 }, MARCA), gravado.r === "d" ? "confere" : "nao");
});

test("base ou versão mudada dá sem conferir, mas derrota não precisa de conferência", async () => {
  const { registro } = await registrada("v");
  assert.equal(K.conferirRegistro("ana", { ...registro, marca: "outrabase" }, MARCA), "sem");
  assert.equal(K.conferirRegistro("ana", { ...registro, versao: K.VERSAO + 1 }, MARCA), "sem");
  // Quem registra a própria derrota não ganha nada com isso.
  assert.equal(K.conferirRegistro("ana", { ...registro, r: "d", marca: "outrabase" }, MARCA), "confere");
  assert.equal(K.conferirRegistro("ana", null, MARCA), "sem");
});

test("o resumo da pessoa: uma partida que não confere pesa mais que as outras", () => {
  assert.equal(K.resumirConferencia([]), "confere");
  assert.equal(K.resumirConferencia(["confere", "confere"]), "confere");
  assert.equal(K.resumirConferencia(["confere", "sem"]), "sem");
  assert.equal(K.resumirConferencia(["sem", "nao", "confere"]), "nao");
});

test("entrar e sair do ranking, com o próprio total e nome", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  assert.deepEqual(await a.entrarNoRanking(), { ok: false, motivo: "semjogo" });
  const { partida } = await a.comecar();
  await a.terminar(jogar(partida));
  assert.deepEqual(await a.entrarNoRanking(), { ok: true });
  assert.deepEqual(banco.pegar("compRanking/ana"), { nome: "Ana", t: eu(banco).t });
  assert.deepEqual(await a.sairDoRanking(), { ok: true });
  assert.equal(banco.pegar("compRanking/ana"), null);
});

test("o ranking vem do maior para o menor, com empate na mesma posição e nomes iguais numerados", () => {
  const lista = K.classificar({ c: { nome: "Bia", t: 40 }, a: { nome: "Ana", t: 90 }, b: { nome: "Ana", t: 40 }, x: { nome: "<b>", t: 10 }, y: null }, "b");
  assert.deepEqual(lista.map((x) => [x.posicao, x.nome, x.t, x.eu]), [[1, "Ana", 90, false], [2, "Ana (2)", 40, true], [2, "Bia", 40, false], [4, "b", 10, false]]);
});

test("conferir uma pessoa baixa as partidas uma vez e guarda no aparelho", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  for (let i = 0; i < 3; i++) { const { partida } = await a.comecar(); await a.terminar(jogar(partida, `k${i}`)); }
  const outra = aparelho(0, "bia");
  let lidas = 0;
  const ler = banco.ler.bind(banco);
  banco.ler = (c, q) => { if (c === "comp/ana/p") lidas++; return ler(c, q); };
  const r = await outra.conferirPessoa("ana");
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.status, "confere");
  assert.deepEqual(r.partidas.map((p) => [p.n, p.status]), [[3, "confere"], [2, "confere"], [1, "confere"]]);
  assert.equal((await outra.conferirPessoa("ana")).status, "confere");
  assert.equal(lidas, 1);
  // Uma partida nova muda o número dela, e aí baixa de novo.
  const { partida } = await a.comecar();
  await a.terminar(jogar(partida, "k9"));
  assert.equal((await outra.conferirPessoa("ana")).partidas.length, 4);
  assert.equal(lidas, 2);
});

test("minhas partidas: as últimas, com o adversário, o placar e o que mudou", async () => {
  const { aparelho } = mundo(), a = aparelho();
  const jogadas = [];
  for (let i = 0; i < 3; i++) {
    const { partida } = await a.comecar(), reg = jogar(partida, `m${i}`);
    await a.terminar(reg);
    jogadas.push({ partida, reg });
  }
  const r = await a.minhasPartidas();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.partidas.map((p) => p.n), [3, 2, 1]);
  const p = r.partidas[0], { partida, reg } = jogadas[2], d = R.decodificar(reg.c);
  assert.deepEqual(p, { n: 3, em: partida.em, r: reg.r, mudou: K.aplicar(partida.antes, reg.r) - partida.antes, nivel: partida.nivel, rival: partida.rival.nome, placar: R.comparar(d.a, d.b, d.disputa).placar });
});

test("partida largada no meio aparece sem placar, para não mostrar uma derrota com mais duelos ganhos", async () => {
  const { aparelho } = mundo(), a = aparelho();
  for (let i = 0; i < 40; i++) {
    const { partida } = await a.comecar(), reg = jogar(partida, `s${i}`);
    if (reg.r !== "v") { await a.terminar(reg); continue; }
    await a.terminar({ ...reg, r: "d" });
    const [p] = (await a.minhasPartidas()).partidas;
    assert.deepEqual([p.r, p.rival, p.placar], ["d", partida.rival.nome, undefined]);
    return;
  }
  assert.fail("não saiu vitória");
});

// ---------- Pessoa contra pessoa ----------
// Dois aparelhos no mesmo banco, com o tempo andando junto e salas de mentira.
function praca() {
  const m = mundo(), salas = {};
  let n = 0;
  const dormir = (ms) => new Promise((pronto) => setImmediate(() => { m.relogio.agora += ms / 2; pronto(); }));
  const quem = (uid, extra = {}) => ({
    criarSala: async () => { const sala = `s${++n}`; salas[sala] = { a: uid }; return { ok: true, sala }; },
    entrarSala: async (sala) => { if (salas[sala].b) return { ok: false }; salas[sala].b = uid; return { ok: true }; },
    temRival: async (sala) => Boolean(salas[sala].b),
    dormir,
    ...extra,
  });
  return { ...m, salas, quem, dormir };
}

test("sozinho na busca: 10 segundos e vai para o robô, sem deixar nada na fila nem descontar", async () => {
  const p = praca(), a = p.aparelho(), t0 = p.relogio.agora;
  assert.deepEqual(await a.procurar(p.quem("ana")), { tipo: "robo" });
  assert.ok(p.relogio.agora - t0 >= 5000 && p.relogio.agora - t0 <= 12000, String(p.relogio.agora - t0));
  assert.equal(p.banco.pegar("fila/ana"), null);
  assert.equal(eu(p.banco), null);
});

test("quem chega depois cria a sala e quem esperava entra nela", async () => {
  const p = praca(), a = p.aparelho(), b = p.aparelho(0, "bia");
  const daAna = a.procurar(p.quem("ana"));
  await p.dormir(2000);
  const daBia = b.procurar(p.quem("bia"));
  const [x, y] = await Promise.all([daAna, daBia]);
  assert.deepEqual([x, y], [{ tipo: "pessoa", sala: "s1", lado: "b" }, { tipo: "pessoa", sala: "s1", lado: "a" }]);
  assert.deepEqual(p.salas, { s1: { a: "bia", b: "ana" } });
  assert.deepEqual([p.banco.pegar("fila/ana"), p.banco.pegar("fila/bia")], [null, null]);
});

test("entrada velha na fila é ignorada, e no empate de horário cria o de uid maior", async () => {
  const p = praca();
  p.banco.gravarEm("fila/velha", { em: p.relogio.agora - 13000, t: 0 });
  assert.deepEqual(await p.aparelho().procurar(p.quem("ana")), { tipo: "robo" });
  assert.deepEqual(p.salas, {});
  p.banco.gravarEm("fila/aaa", { em: p.relogio.agora, t: 0 });
  p.banco.gravarEm("fila/zzz", { em: p.relogio.agora, t: 0 });
  const r = await p.aparelho(0, "mmm").procurar(p.quem("mmm", { temRival: async () => true }));
  assert.deepEqual(r, { tipo: "pessoa", sala: "s1", lado: "a" });
  assert.equal(p.banco.pegar("fila/aaa/sala"), "s1");
});

test("o outro não entra na sala: quem criou vai para o robô", async () => {
  const p = praca(), a = p.aparelho();
  p.banco.gravarEm("fila/bia", { em: p.relogio.agora - 1000, t: 0 });
  assert.deepEqual(await a.procurar(p.quem("ana")), { tipo: "robo" });
  assert.equal(p.banco.pegar("fila/bia/sala"), "s1");
  assert.equal(p.banco.pegar("fila/ana"), null);
});

test("cancelar a busca não custa nada", async () => {
  const p = praca(), a = p.aparelho();
  let olhadas = 0;
  assert.deepEqual(await a.procurar(p.quem("ana", { cancelado: () => ++olhadas > 2 })), { tipo: "cancelado" });
  assert.equal(p.banco.pegar("fila/ana"), null);
  assert.equal(eu(p.banco), null);
});

test("sem internet a busca avisa, e com a fila recusada vai direto para o robô", async () => {
  const p = praca(), a = p.aparelho();
  p.banco.falha.push("sem rede");
  assert.deepEqual(await a.procurar(p.quem("ana")), { tipo: "erro", motivo: "rede" });
  p.banco.falha.push("recusa");
  assert.deepEqual(await a.procurar(p.quem("ana")), { tipo: "robo" });
});

test("na sala, registrar desconta uma vez só, e o fim acha a partida pela sala", async () => {
  const { banco, aparelho, relogio } = mundo(), a = aparelho();
  const r = await a.registrarSala("sala1", "b");
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(banco.pegar("comp/ana/jogo"), { n: 1, em: relogio.agora, antes: 0, adv: "pessoa", sala: "sala1", lado: "b" });
  assert.deepEqual(a.ler("comp"), { uid: "ana", n: 1, fase: "comecando", sala: "sala1", em: relogio.agora });
  assert.equal((await a.registrarSala("sala1", "b")).ok, true);
  assert.equal(eu(banco).n, 1);
  const volta = await a.retomar();
  assert.deepEqual([volta.tipo, volta.partida.sala, volta.partida.lado], ["continuar", "sala1", "b"]);
  const fim = await a.terminar({ sala: "sala1", r: "v" });
  assert.deepEqual(fim, { ok: true, r: "v", antes: 0, total: 30 });
  assert.deepEqual(banco.pegar("comp/ana/p/1"), { n: 1, em: relogio.agora, antes: 0, r: "v", versao: K.VERSAO, marca: T.marcaDaBase(), sala: "sala1", lado: "b" });
  // Reabrir o resultado da mesma sala não conta de novo.
  assert.equal((await a.terminar({ sala: "sala1", r: "v" })).total, 30);
  assert.equal(eu(banco).t, 30);
});

test("a partida entre pessoas é conferida pela sala", async () => {
  const salas = { sala1: { ok: true, vencedor: "b" }, sala2: { ok: true, vencedor: null }, sumiu: { ok: false, motivo: "recusado" }, fora: { ok: false, motivo: "rede" } };
  const { banco, aparelho } = mundo(), a = aparelho(0, "bia", { julgarSala: async (s) => salas[s] });
  const partida = (n, sala, r) => ({ n, em: 1, antes: 0, r, versao: K.VERSAO, marca: T.marcaDaBase(), sala, lado: "b" });
  banco.gravarEm("comp/ana/eu", { t: 30, n: 1, v: 1, d: 0, e: 0, dia: 1, hoje: 1 });
  const status = async (p, d) => { banco.gravarEm("comp/ana/eu/d", d); banco.gravarEm("comp/ana/p", { 1: p }); return (await a.conferirPessoa("ana")); };
  assert.equal((await status(partida(1, "sala1", "v"), 0)).status, "confere");
  assert.equal((await status(partida(1, "sala2", "v"), 1)).status, "nao");
  assert.equal((await status(partida(1, "sala2", "e"), 2)).status, "confere");
  assert.equal((await status(partida(1, "sumiu", "v"), 3)).status, "sem");
  assert.deepEqual(await status(partida(1, "fora", "v"), 4), { ok: false, motivo: "rede" });
});

// ---------- O resultado que ainda não chegou ao banco ----------
test("começar outra partida manda primeiro o resultado que ficou por enviar", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  await a.registrarSala("sala1", "b");
  banco.semRede = true;
  await a.terminar({ sala: "sala1", r: "v" });
  banco.semRede = false;
  const r = await a.comecar();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(banco.pegar("comp/ana/p/1").r, "v");
  assert.deepEqual([eu(banco).v, eu(banco).n, r.partida.antes], [1, 2, 30]);
});

test("sem conseguir enviar o resultado, não começa outra, e ele continua guardado", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  await a.registrarSala("sala1", "b");
  banco.semRede = true;
  await a.terminar({ sala: "sala1", r: "v" });
  banco.semRede = false;
  // A leitura já responde, mas a gravação ainda não.
  banco.falha.push("sem rede", "sem rede");
  assert.equal(await a.pendente(), true);
  assert.deepEqual(await a.comecar(), { ok: false, motivo: "pendente" });
  assert.deepEqual([a.ler("compPendente").r, eu(banco).n], ["v", 1]);
  assert.equal(await a.pendente(), false);
});

test("o resultado ainda a caminho: começar outra espera por ele", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  await a.registrarSala("sala1", "b");
  const gravar = banco.gravar;
  let soltar;
  const trava = new Promise((pronto) => (soltar = pronto));
  banco.gravar = async function (mapa) { await trava; return gravar.call(this, mapa); };
  const fim = a.terminarSala("sala1", "v"), outra = a.comecar();
  await new Promise((pronto) => setImmediate(pronto));
  banco.gravar = gravar;
  soltar();
  assert.equal((await fim).total, 30);
  assert.equal((await outra).partida.antes, 30);
  assert.deepEqual([eu(banco).v, eu(banco).n], [1, 2]);
});

test("o fim de uma sala que não é a partida aberta não mexe em nada", async () => {
  const { aparelho } = mundo(), a = aparelho();
  await a.registrarSala("sala2", "a");
  assert.equal(await a.terminarSala("sala1", "v"), "fora");
  assert.equal(a.ler("compPendente"), undefined);
  assert.equal(a.ler("comp").sala, "sala2");
});

// ---------- Cancelar no último instante ----------
// O dedo toca em Cancelar quando o tempo acaba de se esgotar.
function noUltimoSegundo(p, aoCancelar = () => {}) {
  const fim = p.relogio.agora + K.ESPERA;
  let cancelou = false;
  return {
    cancelado: () => cancelou,
    dormir: async (ms) => { await p.dormir(ms); if (!cancelou && p.relogio.agora >= fim) { cancelou = true; aoCancelar(); } },
  };
}

test("cancelar quando o tempo acaba não cai no robô", async () => {
  const p = praca(), a = p.aparelho();
  assert.deepEqual(await a.procurar(p.quem("ana", noUltimoSegundo(p))), { tipo: "cancelado" });
  assert.equal(p.banco.pegar("fila/ana"), null);
});

test("cancelar quando alguém acaba de chamar não entra na sala", async () => {
  const p = praca(), a = p.aparelho();
  p.salas.s9 = { a: "bia" };
  const r = await a.procurar(p.quem("ana", noUltimoSegundo(p, () => p.banco.gravarEm("fila/ana/sala", "s9"))));
  assert.deepEqual(r, { tipo: "cancelado" });
  assert.equal(p.salas.s9.b, undefined);
});

test("cancelar enquanto a sala é criada não chama a outra pessoa", async () => {
  const p = praca(), a = p.aparelho();
  p.banco.gravarEm("fila/bia", { em: p.relogio.agora - 1000, t: 0 });
  let cancelou = false;
  const r = await a.procurar(p.quem("ana", { cancelado: () => cancelou, criarSala: async () => { cancelou = true; p.salas.s1 = { a: "ana" }; return { ok: true, sala: "s1" }; } }));
  assert.deepEqual(r, { tipo: "cancelado" });
  assert.equal(p.banco.pegar("fila/bia/sala"), null);
  assert.equal(p.banco.pegar("fila/ana"), null);
});

// ---------- As telas, com uma página de mentira ----------
Object.assign(globalThis, { Competitivo: K, Regras: R, Trofeus: T });
require("./competitivo-tela.js");

function tela(extra) {
  const h = (tag, props, ...kids) => ({ tag, hidden: false, disabled: false, ...props, kids: kids.flat().filter(Boolean), replaceChildren() {}, replaceWith() {}, addEventListener() {} });
  const feito = { avisos: [], perguntas: [], iniciadas: [], tela: null };
  globalThis.confirm = (texto) => { feito.perguntas.push(texto); return true; };
  const nada = () => {};
  const t = globalThis.CompetitivoTela.criar({
    h, icone: () => "", cabeca: () => h("header"), pagina: (...x) => h("div", null, ...x), mostrar: (x) => (feito.tela = x), menu: nada,
    conta: { atual: () => ({ uid: "ana", nome: "Ana" }), ligada: true }, botaoEntrar: () => h("button"), aoTrocarConta: nada, quandoSair: nada, limparEndereco: nada,
    ler: (k, padrao) => padrao, garantirTermos: async () => true, iniciarComp: (p) => feito.iniciadas.push(p), continuarComp: nada, jogarComputador: nada,
    desenho: () => h("svg"), barraDeTrofeus: nada, busca: () => ({}), abrirSalaComp: nada, ...extra,
  });
  const botao = (texto, no = feito.tela) => (!no || typeof no !== "object" ? null : no.tag === "button" && no.kids.includes(texto) ? no : no.kids.reduce((achado, k) => achado || botao(texto, k), null));
  return { ...t, feito, botao };
}

test("Jogar com resultado por enviar avisa, sem falar em outro aparelho nem procurar adversário", async () => {
  const { banco, aparelho } = mundo(), a = aparelho();
  await a.registrarSala("sala1", "b");
  banco.semRede = true;
  await a.terminar({ sala: "sala1", r: "v" });
  const t = tela({ comp: a });
  await t.jogar((texto) => t.feito.avisos.push(texto));
  assert.deepEqual(t.feito.avisos, [t.RECADOS.pendente]);
  assert.deepEqual([t.feito.perguntas, t.feito.tela, a.ler("compPendente").r], [[], null, "v"]);
});

test("Cancelar antes de o robô entrar não grava partida, e depois o botão some", async () => {
  const base = { pendente: async () => false, retomar: async () => ({ tipo: "nada" }), estado: async () => ({ ok: true, hoje: 15, aberta: false }), reenviar: async () => null };
  let comecou = 0;
  const t = tela({ comp: { ...base, procurar: async () => { t.botao("Cancelar").onclick(); return { tipo: "robo" }; }, comecar: async () => { comecou++; return { ok: true, partida: {} }; } } });
  await t.jogar(() => {});
  assert.deepEqual([comecou, t.feito.iniciadas.length], [0, 0]);

  let sumiu = null;
  const u = tela({ comp: { ...base, procurar: async () => ({ tipo: "robo" }), comecar: async () => { sumiu = u.botao("Cancelar").hidden; return { ok: true, partida: { n: 1 } }; } } });
  await u.jogar(() => {});
  assert.deepEqual([sumiu, u.feito.iniciadas.length], [true, 1]);
});
