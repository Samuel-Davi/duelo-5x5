const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("./regras.js");
const V = require("./vivo.js");
const B = require("./banco.js");
const { novoId } = require("./rede.js");

test("chavePessoa bate com mesmaPessoa em todas as épocas e clubes", () => {
  const todos = [];
  for (const mapa of [R.sorteios, R.clubes]) {
    for (const s of mapa.values()) {
      for (const nome of s.jogadores.keys()) {
        const chave = R.chavePessoa(nome, s.id);
        assert.match(chave, /^[a-z0-9_]{1,48}$/, `${nome} em ${s.id} -> ${chave}`);
        todos.push({ nome, s: s.id, chave });
      }
    }
  }
  // Agrupando por nome normalizado: todos os pares com mesmo nome (incluindo homônimos).
  const porNorm = new Map();
  for (const x of todos) {
    const k = R.normalizar(x.nome);
    if (!porNorm.has(k)) porNorm.set(k, []);
    porNorm.get(k).push(x);
  }
  for (const lista of porNorm.values()) {
    for (let i = 0; i < lista.length; i++) {
      for (let j = i; j < lista.length; j++) {
        const a = lista[i], b = lista[j];
        assert.equal(a.chave === b.chave, R.mesmaPessoa(a.nome, a.s, b.nome, b.s), `${a.nome}(${a.s}) vs ${b.nome}(${b.s})`);
      }
    }
  }
  // Agrupando por chavePessoa: todos os pares com mesma chave (incluindo MESMOS com grafias diferentes).
  const porChave = new Map();
  for (const x of todos) {
    if (!porChave.has(x.chave)) porChave.set(x.chave, []);
    porChave.get(x.chave).push(x);
  }
  for (const lista of porChave.values()) {
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        assert.equal(R.mesmaPessoa(lista[i].nome, lista[i].s, lista[j].nome, lista[j].s), true);
      }
    }
  }
  // Casos explícitos de homônimos em épocas e em Só o clube.
  assert.notEqual(R.chavePessoa("Rafael", "bot22"), R.chavePessoa("Rafael", "flu09"));
  assert.equal(R.chavePessoa("Rafael", "bot22"), R.chavePessoa("Rafael", "mun06"));
  assert.notEqual(R.chavePessoa("Souza", "gre12"), R.chavePessoa("Souza", "cor09"));
  assert.notEqual(R.chavePessoa("Souza", "cor09"), R.chavePessoa("Souza", "cru13"));
});

test("sorteios determinísticos pelos dois segredos: iguais nos dois lados, sem repetir clube e independentes do futuro", () => {
  const seg = {
    0: { a: "aaaaaaaaaaaaaaaaaaaaaa", b: "bbbbbbbbbbbbbbbbbbbbbb" },
    1: { a: "cccccccccccccccccccccc", b: "dddddddddddddddddddddd" },
    2: { a: "eeeeeeeeeeeeeeeeeeeeee", b: "ffffffffffffffffffffff" },
    3: { a: "1111111111111111111111", b: "2222222222222222222222" },
    4: { a: "3333333333333333333333", b: "4444444444444444444444" },
  };
  for (const opcoes of [
    { pacote: "BR", clube: false },
    { pacote: "EU", clube: false },
    { pacote: "BR", clube: true },
    { pacote: "EU", clube: true },
  ]) {
    const ids = V.sorteiosAte(seg, 4, opcoes);
    assert.equal(ids.length, 5);
    assert.deepEqual(ids, V.sorteiosAte(seg, 4, opcoes));
    const clubes = ids.map((id) => R.sorteioDe(id).clube);
    assert.equal(new Set(clubes).size, 5, "não repete clube");
    for (const id of ids) {
      assert.equal(R.sorteioDe(id).pacote, opcoes.pacote);
      assert.equal(R.clubes.has(id), opcoes.clube);
    }
    // Rodadas 0..2 não dependem dos segredos das rodadas 3 e 4.
    const soAte2 = V.sorteiosAte({ 0: seg[0], 1: seg[1], 2: seg[2] }, 2, opcoes);
    assert.deepEqual(soAte2, ids.slice(0, 3));
    assert.equal(V.sorteioDaRodada({ 0: seg[0] }, 0, opcoes), ids[0]);
  }
});

test("constantes de relógio, limite com/sem extra, intervalo e relógio pessoal", () => {
  assert.equal(V.GIRO, 2000);
  assert.equal(V.TEMPO, 20000);
  assert.equal(V.EXTRA, 5000);
  assert.equal(V.MARGEM, 1500);
  assert.equal(V.INTERVALO, 4000);
  assert.equal(V.LIMITE_BASE, 23500);
  assert.equal(V.LIMITE_EXTRA, 28500);

  const r0 = { inicio: 10000 };
  assert.equal(V.limiteDe(r0), 33500);
  assert.equal(V.rodadaEncerrada(r0, 33499), false);
  assert.equal(V.rodadaEncerrada(r0, 33500), true);

  const r0Extra = { inicio: 10000, extra: { b: 29000 } };
  assert.equal(V.limiteDe(r0Extra), 38500);
  assert.equal(V.rodadaEncerrada(r0Extra, 33500), false);
  assert.equal(V.rodadaEncerrada(r0Extra, 38499), false);
  assert.equal(V.rodadaEncerrada(r0Extra, 38500), true);

  // Intervalo de 4000 ms depois de max(pronto.a, pronto.b) ou LIMITE.
  const vivoProntos = { estado: "jogando", rodadas: { 0: { inicio: 10000, pronto: { a: 15000, b: 18000 } } } };
  assert.equal(V.fimDaRodada(vivoProntos.rodadas[0]), 18000);
  assert.equal(V.podeIniciarRodada(vivoProntos, 1, 21999), false);
  assert.equal(V.podeIniciarRodada(vivoProntos, 1, 22000), true);

  const vivoTimeoutExtra = { estado: "jogando", rodadas: { 0: { inicio: 10000, extra: { b: 29000 }, pronto: { a: 15000 } } } };
  assert.equal(V.fimDaRodada(vivoTimeoutExtra.rodadas[0]), 38500);
  assert.equal(V.podeIniciarRodada(vivoTimeoutExtra, 1, 42499), false);
  assert.equal(V.podeIniciarRodada(vivoTimeoutExtra, 1, 42500), true);

  // Relógio pessoal: extra (+5000) e punição de clube (-5000) na mesma rodada.
  const tGiro = V.tempoPessoal(r0Extra, "b", 0, 11000);
  assert.equal(tGiro.fase, "giro");
  assert.equal(tGiro.giro, 1000);
  assert.equal(tGiro.resta, 25000);

  const tJogando = V.tempoPessoal(r0Extra, "b", 5000, 15000);
  assert.equal(tJogando.fase, "jogando");
  assert.equal(tJogando.resta, 17000); // inicioJogo=12000, total=25000, pena=5000 => fim=32000, 32000-15000=17000
  const tSemExtra = V.tempoPessoal(r0Extra, "a", 5000, 15000);
  assert.equal(tSemExtra.resta, 12000); // a não ganhou extra: fim=12000+20000-5000=27000, 27000-15000=12000
});

test("rivalSumiu só libera após 2 rodadas seguidas encerradas sem resposta do rival", () => {
  const r0SemB = { inicio: 1000, pronto: { a: 5000 } };
  const r1SemB = { inicio: 30000, pronto: { a: 35000 } };
  const r1ComB = { inicio: 30000, pronto: { a: 35000, b: 38000 } };
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: { 0: r0SemB } }, "a", 30000), null);
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: { 0: r0SemB, 1: r1SemB } }, "a", 53499), null);
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: { 0: r0SemB, 1: r1SemB } }, "a", 53500), 1);
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: { 0: r0SemB, 1: r1ComB } }, "a", 53500), null);
  // O rival voltou e respondeu depois: a ausência antiga não vale mais, nem com rodada nova aberta em seguida.
  const r2ComB = { inicio: 60000, pronto: { b: 65000 } }, r2SemB = { inicio: 60000, pronto: { a: 65000 } };
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: [r0SemB, r1SemB, r2SemB] }, "a", 66000), 1);
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: [r0SemB, r1SemB, r2ComB] }, "a", 66000), null);
  assert.equal(V.rivalSumiu({ estado: "jogando", rodadas: [r0SemB, r1SemB, r2ComB, { inicio: 90000 }] }, "a", 91000), null);
});

test("conferirRodada rejeita chave p falsificada e resolve duplicata pela trava", () => {
  const s = "fla19";
  const kGabi = R.chavePessoa("Gabigol", s);
  const kPedro = R.chavePessoa("Pedro", s);
  // 1. Tudo certo
  const ok = V.conferirRodada(s, {
    a: { n: "Gabigol", v: "ATA", p: kGabi, em: 15000, pena: 0 },
    b: { n: "Pedro", v: "ATA", p: kPedro, em: 16000, pena: 0 },
  }, { [kGabi]: { lado: "a" }, [kPedro]: { lado: "b" } });
  assert.equal(ok.a.item.n, "Gabigol");
  assert.equal(ok.b.item.n, "Pedro");

  // 2. Chave p não bate com chavePessoa(nome, sorteio) -> vira vaga vazia
  const falso = V.conferirRodada(s, {
    a: { n: "Gabigol", v: "ATA", p: "outra_chave", em: 15000, pena: 0 },
    b: { passou: true, em: 16000, pena: 0 },
  }, { outra_chave: { lado: "a" } });
  assert.equal(falso.a.item, null);
  assert.equal(falso.a.motivo, "invalido");
  assert.equal(falso.b.item, null);
  assert.equal(falso.b.motivo, "passou");

  // 3. Dois lances da mesma pessoa: fica só o que tiver a trava correta
  const dup = V.conferirRodada(s, {
    a: { n: "Gabigol", v: "ATA", p: kGabi, em: 15000, pena: 0 },
    b: { n: "Gabigol", v: "ATA", p: kGabi, em: 15100, pena: 0 },
  }, { [kGabi]: { lado: "a" } });
  assert.equal(dup.a.item.n, "Gabigol");
  assert.equal(dup.b.item, null);
  assert.equal(dup.b.motivo, "invalido");
});

test("cliente responder: só mostra +5s se o banco confirmar extra; erro de rede ou prazo não vira nome repetido", async () => {
  const s = "fla19";
  const kGabi = R.chavePessoa("Gabigol", s);
  const criarFake = (respostas) => {
    const chamadas = [];
    const banco = {
      async gravarValor(mapa) { chamadas.push(mapa); return respostas.shift(); },
      async ler() { return { ok: true, valor: null }; },
    };
    return { chamadas, vivo: V.criar({ banco, pessoa: () => ({ uid: "ub", nome: "Beto" }), agoraLocal: () => 20000 }) };
  };

  // 1. Primeira resposta recusada (401) -> pede extra -> banco confirma -> +5s!
  const f1 = criarFake([
    { ok: false, tentarDepois: false },
    { ok: true, valor: { "salas/aaaaaaaaaaaaaaaaaaaaaa/vivo/rodadas/0/extra/b": 20500 } },
  ]);
  const r1 = await f1.vivo.responder({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b", sorteioId: s, nome: "Gabigol", vaga: "ATA" });
  assert.equal(r1.ok, false);
  assert.equal(r1.motivo, "pegado");
  assert.equal(r1.extra, true);
  assert.equal(r1.extraRegistro.p, kGabi);
  assert.equal(f1.vivo.desvio(), 500);

  // 2. Segunda tentativa do mesmo nome na mesma rodada -> "Já pegaram", sem dar nem tirar tempo
  const r2 = await f1.vivo.responder({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b", sorteioId: s, nome: "Gabigol", vaga: "ATA", meuExtra: r1.extraRegistro, limite: 38500 });
  assert.deepEqual(r2, { ok: false, motivo: "pegado", extra: false });
  assert.equal(f1.chamadas.length, 2, "não precisa chamar o banco de novo para o mesmo nome já confirmado");

  // 3. Erro de rede na primeira tentativa -> motivo "rede", nunca "pegado" nem "+5s"
  const fRede1 = criarFake([{ ok: false, tentarDepois: true }]);
  assert.deepEqual(await fRede1.vivo.responder({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b", sorteioId: s, nome: "Gabigol", vaga: "ATA" }), { ok: false, motivo: "rede" });

  // 4. Erro de rede ao gravar o extra -> motivo "rede", nunca "+5s"
  const fRede2 = criarFake([{ ok: false, tentarDepois: false }, { ok: false, tentarDepois: true }]);
  assert.deepEqual(await fRede2.vivo.responder({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b", sorteioId: s, nome: "Gabigol", vaga: "ATA" }), { ok: false, motivo: "rede" });

  // 5. Fora do prazo (ambos 401 e sem lance gravado) -> motivo "tempo", nunca "pegado"
  const fPrazo = criarFake([{ ok: false, tentarDepois: false }, { ok: false, tentarDepois: false }]);
  assert.deepEqual(await fPrazo.vivo.responder({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b", sorteioId: s, nome: "Gabigol", vaga: "ATA" }), { ok: false, motivo: "tempo" });

  // 6. Gravação chegou mas resposta se perdeu: nova tentativa leva 401, lê o próprio lance e devolve ok!
  const salvo = { n: "Gabigol", v: "ATA", p: kGabi, em: 20100, pena: 0 };
  const bancoSalvo = {
    async gravarValor() { return { ok: false, tentarDepois: false }; },
    async ler(caminho) {
      if (caminho.endsWith("/lances/0/b")) return { ok: true, valor: salvo };
      if (caminho.endsWith("/vivo/estado")) return { ok: true, valor: "fim" };
      return { ok: true, valor: null };
    },
  };
  const vSalvo = V.criar({ banco: bancoSalvo, pessoa: () => ({ uid: "ub", nome: "Beto" }) });
  const rResp = await vSalvo.responder({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b", sorteioId: s, nome: "Gabigol", vaga: "ATA" });
  assert.deepEqual(rResp, { ok: true, lance: salvo, jaExistia: true });
  const rPass = await vSalvo.passar({ salaId: "aaaaaaaaaaaaaaaaaaaaaa", r: 0, lado: "b" });
  assert.equal(rPass.ok, true);
  assert.equal(rPass.jaExistia, true);
  assert.deepEqual(rPass.lance, salvo);
  // encerrar(): recusado mas estado já é "fim" -> devolve ok!
  assert.deepEqual(await vSalvo.encerrar("aaaaaaaaaaaaaaaaaaaaaa"), { ok: true, jaExistia: true });
});

test("identificarLado diferencia falha de rede de não ser jogador da sala", async () => {
  const s = "aaaaaaaaaaaaaaaaaaaaaa";
  const vRede = V.criar({
    banco: { async ler(c) { return c.endsWith("/a") ? { ok: false, tentarDepois: true } : { ok: false, tentarDepois: false }; } },
    pessoa: () => ({ uid: "ana", nome: "Ana" }),
  });
  assert.deepEqual(await vRede.identificarLado(s), { ok: false, motivo: "rede" });

  const vFora = V.criar({
    banco: { async ler() { return { ok: false, tentarDepois: false }; } },
    pessoa: () => ({ uid: "caio", nome: "Caio" }),
  });
  assert.deepEqual(await vFora.identificarLado(s), { ok: true, lado: null });

  const vDono = V.criar({
    banco: { async ler(c) { return c.endsWith("/b") ? { ok: true, valor: "bia" } : { ok: false, tentarDepois: false }; } },
    pessoa: () => ({ uid: "bia", nome: "Bia" }),
  });
  assert.deepEqual(await vDono.identificarLado(s), { ok: true, lado: "b" });
});

test("aplicarEvento trata chaves com barra no patch como caminhos aninhados", () => {
  let estado = { estado: "esperando", jogadores: { a: { nome: "Ana", em: 1 } } };
  estado = V.aplicarEvento(estado, "patch", "/", { estado: "jogando", "rodadas/0/inicio": 1000 });
  assert.equal(estado.estado, "jogando");
  assert.equal(estado["rodadas/0/inicio"], undefined);
  assert.equal(Array.isArray(estado.rodadas), true);
  assert.equal(estado.rodadas[0].inicio, 1000);
  estado = V.aplicarEvento(estado, "patch", "/rodadas/0", { "pronto/a": 2000, "extra/b": 2500 });
  assert.equal(estado.rodadas[0].pronto.a, 2000);
  assert.equal(estado.rodadas[0].extra.b, 2500);
});

test("acompanhar aplica eventos put/patch do EventSource, reconecta em erro e fecha limpo", async () => {
  const abertos = [];
  class FakeES {
    constructor(url) { this.url = url; this.ev = {}; this.closed = false; abertos.push(this); }
    addEventListener(t, f) { (this.ev[t] ||= []).push(f); }
    emit(t, data) { for (const f of this.ev[t] || []) f(data); }
    close() { this.closed = true; }
  }
  const v = V.criar({ banco: B.criar({ url: "https://x.test", buscar: async () => ({ status: 200, json: async () => null }) }), url: "https://x.test", EventSourceImpl: FakeES });
  const estados = [], erros = [];
  const h = v.acompanhar("aaaaaaaaaaaaaaaaaaaaaa", (s) => estados.push(s), (e) => erros.push(e));
  assert.equal(abertos.length, 1);
  assert.equal(abertos[0].url, "https://x.test/salas/aaaaaaaaaaaaaaaaaaaaaa/vivo.json");
  assert.doesNotMatch(abertos[0].url, /auth=/);

  abertos[0].emit("put", { data: JSON.stringify({ path: "/", data: { estado: "esperando", jogadores: { a: { nome: "Ana" } } } }) });
  abertos[0].emit("patch", { data: JSON.stringify({ path: "/jogadores", data: { b: { nome: "Beto" } } }) });
  abertos[0].emit("put", { data: JSON.stringify({ path: "/rodadas/0/inicio", data: 12345 }) });
  assert.equal(estados.at(-1).jogadores.b.nome, "Beto");
  assert.equal(estados.at(-1).rodadas[0].inicio, 12345);

  abertos[0].emit("error");
  assert.equal(abertos[0].closed, true);
  assert.deepEqual(erros, ["rede"]);
  h.reconectar();
  assert.equal(abertos.length, 2);
  // Sair da página solta a conexão, e voltar pelo navegador a abre de novo.
  h.pausar();
  assert.equal(abertos[1].closed, true);
  h.reconectar();
  assert.equal(abertos.length, 3);
  abertos[2].emit("put", { data: JSON.stringify({ path: "/", data: { estado: "jogando" } }) });
  assert.equal(estados.at(-1).estado, "jogando");
  h.fechar();
  assert.equal(abertos[2].closed, true);
  h.reconectar();
  assert.equal(abertos.length, 3);
});

test("salaLembrada só devolve a sala para a mesma pessoa e por 3 horas", () => {
  const g = { sala: "a".repeat(22), uid: "ana", em: 1000 }, hora = 3600000;
  assert.equal(V.salaLembrada(g, "ana", 2000), g.sala);
  assert.equal(V.salaLembrada(g, "bia", 2000), null);
  assert.equal(V.salaLembrada(g, null, 2000), null);
  assert.equal(V.salaLembrada(g, "ana", 1000 + 3 * hora), null);
  assert.equal(V.salaLembrada({ ...g, sala: "<b>" }, "ana", 2000), null);
  assert.equal(V.salaLembrada(null, "ana", 2000), null);
});

test("lerResultado nunca devolve placar pela metade: qualquer leitura que falha vira erro", async () => {
  const sala = "a".repeat(22), seg = { a: "x".repeat(22), b: "y".repeat(22) };
  const vivo = { estado: "fim", pacote: "BR", disputa: "forca", clube: false, jogadores: { a: { nome: "Ana" }, b: { nome: "Bia" } },
    rodadas: [{ inicio: 1, pronto: { a: 2, b: 3 } }, { inicio: 30000, pronto: { a: 30002 } }, { inicio: 60000 }] };
  const montar = (falha) => {
    const lidos = [];
    const buscar = async (u) => {
      const caminho = new URL(u).pathname.replace(/^\/salas\/[^/]+\/|\.json$/g, "");
      lidos.push(caminho);
      if (caminho === falha) throw new Error("sem rede");
      const valor = caminho === "vivo" ? vivo : caminho.startsWith("segredos/") ? seg : {};
      return { ok: true, status: 200, json: async () => valor };
    };
    return { lidos, v: V.criar({ banco: B.criar({ url: "https://x.test", buscar }), url: "https://x.test" }) };
  };
  const bom = montar(null), r = await bom.v.lerResultado(sala);
  assert.equal(r.ok, true);
  assert.equal(r.ids.length, 3);
  assert.equal(bom.lidos.includes("lances/2"), false, "rodada sem resposta nenhuma não precisa de leitura");
  for (const falha of ["vivo", "segredos/0", "segredos/2", "lances/0", "trava/0", "lances/1"]) {
    assert.deepEqual(await montar(falha).v.lerResultado(sala), { ok: false, motivo: "rede" }, falha);
  }
});

test("julgar: quem sumiu por duas rodadas perde qualquer que seja o placar, e sala sem fim não tem resultado", () => {
  const seg = { a: "x".repeat(22), b: "y".repeat(22) }, id = V.sorteiosAte([seg], 0, { pacote: "BR" })[0];
  const [j] = R.sorteioDe(id).jogadores.values(), p = R.chavePessoa(j.nome, id);
  const sala = { segredos: [seg], lances: [{ b: { n: j.nome, v: j.vagas[0], p, em: 5000, pena: 0 }, a: { passou: true, em: 4000, pena: 0 } }], trava: [{ [p]: { lado: "b", em: 5000 } }],
    vivo: { estado: "fim", pacote: "BR", disputa: "forca", clube: false, jogadores: { a: { nome: "Ana" }, b: { nome: "Bia" } }, rodadas: [{ inicio: 1, pronto: { a: 4000, b: 5000 } }] } };
  assert.equal(V.julgar(sala).vencedor, "b");
  assert.equal(V.julgar({ ...sala, vivo: { ...sala.vivo, encerrada: { por: "a", r: 1 } } }).vencedor, "a");
  assert.equal(V.julgar({ ...sala, vivo: { ...sala.vivo, estado: "jogando" } }), null);
  assert.equal(V.julgar({ ...sala, segredos: null }), null);
  assert.equal(V.julgar(null), null);
});

test("letra inicial ao vivo: os dois veem as mesmas letras, sem repetir, uma para cada vaga do time", () => {
  const opcoes = { pacote: "TODOS", clube: false }, vistas = new Set();
  assert.equal(V.tipoDaSala(opcoes), "letra");
  for (let n = 0; n < 400; n++) {
    const segredos = Array.from({ length: 5 }, () => ({ a: novoId(), b: novoId() }));
    const ids = V.sorteiosAte(segredos, 4, opcoes);
    assert.deepEqual(V.sorteiosAte(segredos, 4, opcoes), ids);
    assert.equal(new Set(ids.map((id) => id[0])).size, 5);
    assert.deepEqual(ids.map((id) => R.sorteioDe(id).vaga).sort(), [...R.FORMACAO].sort());
    // Cada rodada só depende das anteriores: os segredos seguintes não mudam o que já saiu.
    for (let r = 0; r < 5; r++) assert.deepEqual(V.sorteiosAte(segredos.slice(0, r + 1), r, opcoes), ids.slice(0, r + 1));
    vistas.add(ids[0]);
  }
  assert.ok(vistas.size > 40, "a primeira rodada varia");
});
test("nome com posição escrita vai ao banco sem parênteses e volta como a mesma pessoa", async () => {
  const aceito = /^[^ <>&"`=\\/{}()[\];]{1}[^<>&"`=\\/{}()[\];]{0,39}$/;
  let vistos = 0;
  for (const mapa of [R.clubes, R.letras().por]) for (const [id, s] of mapa) for (const j of s.jogadores.values()) {
    const vai = j.nome.replace(/[()]/g, "");
    assert.match(vai, aceito);
    if (vai !== j.nome) vistos++;
    assert.equal(R.avaliar([], id, vai).jogador, j, `${id} ${j.nome}`);
    assert.match(R.chavePessoa(j.nome, id), /^[a-z0-9_]{1,48}$/);
  }
  assert.ok(vistos > 50);
  const mapas = [], banco = { gravarValor: async (m) => { mapas.push(m); return { ok: true, valor: {} }; } };
  await V.criar({ banco, pessoa: () => ({ uid: "u" }) }).responder({ salaId: "s", r: 0, lado: "a", sorteioId: "P-MEI", nome: "Pinga (defensor)", vaga: "MEI" });
  const lance = mapas[0]["salas/s/lances/0/a"], trava = { [lance.p]: { lado: "a" } };
  assert.equal(lance.n, "Pinga defensor");
  assert.deepEqual(V.conferirLance("a", "P-MEI", { ...lance, em: 1 }, trava, []).item, { v: "MEI", s: "P-MEI", n: "Pinga (defensor)" });
});

test("o relógio grava a rodada seguinte e o fim uma vez só, e o outro aparelho só se o aviso não chegar", async () => {
  const pedidos = [];
  let resposta = { ok: true, valor: {} };
  const aparelho = (lado) => {
    const banco = { gravarValor: async (m) => { pedidos.push(lado); return resposta; }, gravar: async () => { pedidos.push(lado); return resposta; }, ler: async () => ({ ok: true, valor: null }) };
    return V.criar({ banco, pessoa: () => ({ uid: lado, nome: lado }) }).conduzir("s".repeat(22), lado);
  };
  const respondida = (inicio) => ({ inicio, pronto: { a: inicio + 1000, b: inicio + 1000 } });
  // O estado não muda entre uma batida e outra: é o aviso da sala que ainda não chegou.
  const bater = async (relogio, estado, r, de, ate) => {
    for (let agora = de; agora <= ate; agora += 100) { relogio(estado, r, agora); await new Promise(setImmediate); }
  };
  const uma = { estado: "jogando", rodadas: [respondida(0)] }, liberada = 1000 + V.INTERVALO;
  const a = aparelho("a"), b = aparelho("b");
  await bater(a, uma, 0, 0, liberada - 100);
  assert.deepEqual(pedidos, [], "antes do intervalo ninguém grava");
  await bater(a, uma, 0, liberada, liberada + 3000);
  assert.deepEqual(pedidos.splice(0), ["a"], "quem criou a sala grava, e não repete");
  await bater(b, uma, 0, liberada, liberada + V.FOLGA - 100);
  assert.deepEqual(pedidos, [], "o outro dá tempo de o aviso chegar");
  await bater(b, uma, 0, liberada + V.FOLGA, liberada + 5000);
  assert.deepEqual(pedidos.splice(0), ["b"], "quem criou a sala sumiu: o outro grava, uma vez");

  const cinco = { estado: "jogando", rodadas: [0, 1, 2, 3, 4].map((i) => respondida(i * 10000)) }, acabou = 41000 + V.INTERVALO;
  await bater(a, cinco, 4, acabou, acabou + 3000);
  await bater(b, cinco, 4, acabou, acabou + V.FOLGA - 100);
  assert.deepEqual(pedidos.splice(0), ["a"]);

  // Recusado ou sem internet: insiste, mas não a cada batida do relógio.
  resposta = { ok: false, tentarDepois: true };
  await bater(aparelho("a"), uma, 0, liberada, liberada + 2500);
  assert.equal(pedidos.length, 3);
});
