// Testes de ataque e fluxo completo do modo Ao Vivo no emulador real do Firebase Realtime Database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js");
const R = require("../regras.js");
const V = require("../vivo.js");
const { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho, consulta) => pedir("GET", caminho, { uid, consulta });
const apagar = (uid, caminho) => pedir("DELETE", caminho, { uid });

async function passa(p, nome = "") { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome = "") { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

// Cliente SSE real em Node (sem dependência externa) falando direto com o emulador do RTDB.
class RealEventSource {
  constructor(url) {
    this.url = url;
    this.ouvintes = {};
    this.ctrl = new AbortController();
    this._iniciar();
  }
  addEventListener(tipo, fn) { (this.ouvintes[tipo] ||= []).push(fn); }
  close() { this.ctrl.abort(); }
  _emitir(tipo, ev) { for (const f of this.ouvintes[tipo] || []) f(ev); }
  async _iniciar() {
    try {
      const r = await fetch(this.url, { headers: { Accept: "text/event-stream" }, signal: this.ctrl.signal });
      if (!r.ok || !r.body) { this._emitir("error", {}); return; }
      const leitor = r.body.getReader(), dec = new TextDecoder();
      let buf = "", tipo = "message", dados = [];
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        for (let idx; (idx = buf.indexOf("\n")) >= 0;) {
          const linha = buf.slice(0, idx).replace(/\r$/, "");
          buf = buf.slice(idx + 1);
          if (linha === "") {
            if (dados.length) this._emitir(tipo, { data: dados.join("\n") });
            tipo = "message";
            dados = [];
          } else if (linha.startsWith("event:")) tipo = linha.slice(6).trim();
          else if (linha.startsWith("data:")) dados.push(linha.slice(5).trimStart());
        }
      }
    } catch {
      if (!this.ctrl.signal.aborted) this._emitir("error", {});
    }
  }
}

function cliente(uid, nome = uid) {
  const banco = Banco.criar({ url: BANCO, buscar, token: async () => (uid ? token(uid) : null) });
  return V.criar({ banco, pessoa: () => (uid ? { uid, nome } : null), url: BANCO, consulta: `ns=${NS}`, EventSourceImpl: RealEventSource });
}

// Monta uma sala com Ana (a) e Bia (b) já na rodada 0 iniciada.
async function salaEmAndamento(opcoes = { pacote: "BR", disputa: "forca", clube: false }) {
  await admin.limpar();
  const ana = cliente("ana", "Ana"), bia = cliente("bia", "Bia");
  const c = await ana.criarSala(opcoes);
  assert.equal(c.ok, true, "criarSala");
  const e = await bia.entrarSala(c.sala, "Bia");
  assert.equal(e.ok, true, "entrarSala");
  const i0 = await ana.iniciarRodada(c.sala, 0);
  assert.equal(i0.ok, true, "iniciarRodada 0");
  const seg0 = await ana.lerSegredos(c.sala, 0);
  assert.equal(seg0.ok, true, "lerSegredos 0");
  const s0 = V.sorteioDaRodada({ 0: seg0.valor }, 0, opcoes);
  assert.ok(s0, "sorteio 0 calculado");
  return { ana, bia, sala: c.sala, s0, seg0: seg0.valor, opcoes };
}

function doisJogadores(sorteioId) {
  const lista = [...R.sorteioDe(sorteioId).jogadores.values()];
  return [lista[0], lista[1]];
}

test("ao vivo: privacidade (sem uid em vivo, donos isolado) e segredos futuros bloqueados", async () => {
  await admin.limpar();
  const ana = cliente("ana", "Ana"), bia = cliente("bia", "Bia");
  const { sala } = await ana.criarSala({ pacote: "BR", disputa: "forca", clube: false });

  // `vivo` é público por link, mas NÃO contém uid nem ids.
  const vivoPublico = await passa(ler(null, `salas/${sala}/vivo`), "plateia lê vivo");
  assert.ok(!JSON.stringify(vivoPublico).includes("ana"), "uid não pode aparecer em vivo");
  assert.equal(vivoPublico.ids, undefined, "ids não são gravados na sala");

  // `donos` não é listável nem visível a terceiros ou ao rival.
  await recusa(ler(null, "salas"), "listar salas");
  await recusa(ler(null, `salas/${sala}`), "ler raiz da sala");
  await recusa(ler(null, `salas/${sala}/donos`), "plateia lê donos");
  await recusa(ler(null, `salas/${sala}/donos/a`), "plateia lê donos/a");
  await recusa(ler("bia", `salas/${sala}/donos/a`), "bia lê donos/a");
  assert.equal(await passa(ler("ana", `salas/${sala}/donos/a`), "ana lê próprio dono"), "ana");

  // Sem os 5 segredos de Bia, a partida não pode começar.
  await recusa(juntos("ana", { [`salas/${sala}/vivo/estado`]: "jogando", [`salas/${sala}/vivo/rodadas/0/inicio`]: AGORA }), "iniciar sem jogador b");

  // Bia tenta entrar gravando só 4 segredos -> recusado!
  await recusa(juntos("bia", {
    [`salas/${sala}/donos/b`]: "bia",
    [`salas/${sala}/vivo/jogadores/b`]: { nome: "Bia", em: AGORA },
    [`salas/${sala}/segredos/0/b`]: novoId(),
    [`salas/${sala}/segredos/1/b`]: novoId(),
    [`salas/${sala}/segredos/2/b`]: novoId(),
    [`salas/${sala}/segredos/3/b`]: novoId(),
  }), "entrar sem os 5 segredos");

  // Ana não pode entrar como b também.
  await recusa(juntos("ana", {
    [`salas/${sala}/donos/b`]: "ana",
    [`salas/${sala}/vivo/jogadores/b`]: { nome: "Ana2", em: AGORA },
    ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`salas/${sala}/segredos/${i}/b`, novoId()])),
  }), "mesmo uid nos dois lados");

  // Bia entra normalmente.
  assert.equal((await bia.entrarSala(sala, "Bia")).ok, true);
  assert.deepEqual(await ana.identificarLado(sala), { ok: true, lado: "a" });
  assert.deepEqual(await bia.identificarLado(sala), { ok: true, lado: "b" });
  assert.deepEqual(await cliente("caio", "Caio").identificarLado(sala), { ok: true, lado: null });

  // Antes da rodada 0 começar: ninguém lê o segredo do rival (nem plateia).
  await recusa(ler("bia", `salas/${sala}/segredos/0`), "bia lê segredos/0 antes do início");
  await recusa(ler("bia", `salas/${sala}/segredos/0/a`), "bia lê segredo de ana antes do início");
  await recusa(ler("ana", `salas/${sala}/segredos/0/b`), "ana lê segredo de bia antes do início");
  await recusa(ler(null, `salas/${sala}/segredos/0`), "plateia lê segredos/0 antes do início");
  // Cada um lê só o próprio segredo.
  assert.match(await passa(ler("ana", `salas/${sala}/segredos/0/a`), "ana lê próprio segredo"), /^[a-z0-9]{22}$/);

  // Inicia rodada 0 -> segredos/0 libera, segredos/1..4 continuam bloqueados!
  assert.equal((await ana.iniciarRodada(sala, 0)).ok, true);
  const s0 = await passa(ler("bia", `salas/${sala}/segredos/0`), "bia lê segredos/0 após início");
  assert.ok(s0.a && s0.b);
  assert.ok((await passa(ler(null, `salas/${sala}/segredos/0`), "plateia lê segredos/0 após início")).a);
  for (const r of [1, 2, 3, 4]) {
    await recusa(ler("bia", `salas/${sala}/segredos/${r}`), `bia lê segredos/${r} futuro`);
    await recusa(ler("bia", `salas/${sala}/segredos/${r}/a`), `bia lê segredos/${r}/a futuro`);
    await recusa(ler("ana", `salas/${sala}/segredos/${r}/b`), `ana lê segredos/${r}/b futuro`);
    await recusa(ler(null, `salas/${sala}/segredos/${r}`), `plateia lê segredos/${r} futuro`);
  }
});

test("ao vivo: ataques de sigilo, trava, falsificação, atraso e troca de resposta", async () => {
  const { ana, bia, sala, s0 } = await salaEmAndamento();
  const [j1, j2] = doisJogadores(s0);
  const k1 = R.chavePessoa(j1.nome, s0), k2 = R.chavePessoa(j2.nome, s0);

  // Ana responde j1.
  const ra = await ana.responder({ salaId: sala, r: 0, lado: "a", sorteioId: s0, nome: j1.nome, vaga: j1.vagas[0] });
  assert.equal(ra.ok, true);

  // 1. Ler resposta do rival antes do fim da rodada: RECUSADO (em lances/0 e em lances/0/a)!
  await recusa(ler("bia", `salas/${sala}/lances/0`), "bia lê lances/0 antes do fim");
  await recusa(ler("bia", `salas/${sala}/lances/0/a`), "bia lê lances/0/a antes do fim");
  await recusa(ler(null, `salas/${sala}/lances/0`), "plateia lê lances/0 antes do fim");
  await recusa(ler("bia", `salas/${sala}/trava/0`), "bia lê trava/0 antes do fim");
  await recusa(ler(null, `salas/${sala}/trava/0`), "plateia lê trava/0 antes do fim");
  // Mas Ana consegue ler o próprio lance (retomada após recarga).
  assert.equal((await passa(ler("ana", `salas/${sala}/lances/0/a`), "ana lê próprio lance")).n, j1.nome);

  // 2. Trocar uma resposta já gravada ou apagar: RECUSADO!
  await recusa(juntos("ana", {
    [`salas/${sala}/trava/0/${k2}`]: { lado: "a", em: AGORA },
    [`salas/${sala}/lances/0/a`]: { n: j2.nome, v: j2.vagas[0], p: k2, em: AGORA, pena: 0 },
    [`salas/${sala}/vivo/rodadas/0/pronto/a`]: AGORA,
  }), "ana troca resposta");
  await recusa(apagar("ana", `salas/${sala}/lances/0/a`), "ana apaga resposta");

  // 3. Responder pelo rival: RECUSADO!
  await recusa(juntos("ana", {
    [`salas/${sala}/trava/0/${k2}`]: { lado: "b", em: AGORA },
    [`salas/${sala}/lances/0/b`]: { n: j2.nome, v: j2.vagas[0], p: k2, em: AGORA, pena: 0 },
    [`salas/${sala}/vivo/rodadas/0/pronto/b`]: AGORA,
  }), "ana responde por bia");

  // 4. Travar um nome e gravar outro (ou travar sem lance): RECUSADO!
  await recusa(juntos("bia", {
    [`salas/${sala}/trava/0/${k2}`]: { lado: "b", em: AGORA },
    [`salas/${sala}/lances/0/b`]: { n: j1.nome, v: j1.vagas[0], p: k1, em: AGORA, pena: 0 },
    [`salas/${sala}/vivo/rodadas/0/pronto/b`]: AGORA,
  }), "bia trava k2 e grava p=k1");
  await recusa(por("bia", `salas/${sala}/trava/0/${k2}`, { lado: "b", em: AGORA }), "bia trava sem gravar lance");

  // 5. Sobrescrever trava de Ana: RECUSADO!
  await recusa(juntos("bia", {
    [`salas/${sala}/trava/0/${k1}`]: { lado: "b", em: AGORA },
    [`salas/${sala}/lances/0/b`]: { n: j1.nome, v: j1.vagas[0], p: k1, em: AGORA, pena: 0 },
    [`salas/${sala}/vivo/rodadas/0/pronto/b`]: AGORA,
  }), "bia sobrescreve trava de ana");

  // 6. Responder atrasado (after LIMITE = inicio + 23500): RECUSADO!
  const inicioOriginal = await admin.ler(`salas/${sala}/vivo/rodadas/0/inicio`);
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - V.LIMITE_BASE - 500);
  await recusa(juntos("bia", {
    [`salas/${sala}/trava/0/${k2}`]: { lado: "b", em: AGORA },
    [`salas/${sala}/lances/0/b`]: { n: j2.nome, v: j2.vagas[0], p: k2, em: AGORA, pena: 0 },
    [`salas/${sala}/vivo/rodadas/0/pronto/b`]: AGORA,
  }), "bia responde depois do LIMITE");

  // Depois do LIMITE, leitura de lances/0 e trava/0 libera para bia e plateia!
  const revTimeout = await passa(ler(null, `salas/${sala}/lances/0`), "plateia lê lances/0 após LIMITE");
  assert.equal(revTimeout.a.n, j1.nome);

  // Restaura inicio para testar revelação por ambos prontos + intervalo de 4000ms.
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, inicioOriginal);
  const rb = await bia.responder({ salaId: sala, r: 0, lado: "b", sorteioId: s0, nome: j2.nome, vaga: j2.vagas[0] });
  assert.equal(rb.ok, true);

  // Ambos prontos -> lances/0 e trava/0 liberados!
  const rev = await ana.lerRevelacao(sala, 0);
  assert.equal(rev.ok, true);
  assert.equal(rev.lances.a.n, j1.nome);
  assert.equal(rev.lances.b.n, j2.nome);

  // 7. Iniciar rodada 1 antes dos 4000 ms de intervalo: RECUSADO!
  await recusa(por("ana", `salas/${sala}/vivo/rodadas/1/inicio`, AGORA), "rodada 1 antes do intervalo");

  // Recua pronto.a e pronto.b em 4100 ms -> agora rodada 1 passa!
  const p0 = await admin.ler(`salas/${sala}/vivo/rodadas/0/pronto`);
  await admin.por(`salas/${sala}/vivo/rodadas/0/pronto`, { a: p0.a - 4100, b: p0.b - 4100 });
  const i1 = await bia.iniciarRodada(sala, 1);
  assert.equal(i1.ok, true, "rodada 1 após 4000 ms");
});

test("ao vivo: tempo extra (+5000 ms) por nome repetido, ataques e novo LIMITE", async () => {
  const { ana, bia, sala, s0 } = await salaEmAndamento();
  const [j1, j2] = doisJogadores(s0);
  const k1 = R.chavePessoa(j1.nome, s0), k2 = R.chavePessoa(j2.nome, s0);

  // 1. Pedir extra SEM o rival ter travado aquele nome: RECUSADO!
  await recusa(juntos("bia", {
    [`salas/${sala}/extra/0/b`]: { p: k1, em: AGORA },
    [`salas/${sala}/vivo/rodadas/0/extra/b`]: AGORA,
  }), "extra sem trava do rival");

  // Ana trava j1.
  assert.equal((await ana.responder({ salaId: sala, r: 0, lado: "a", sorteioId: s0, nome: j1.nome, vaga: j1.vagas[0] })).ok, true);

  // 2. Pedir extra com nome que o rival NÃO travou: RECUSADO!
  await recusa(juntos("bia", {
    [`salas/${sala}/extra/0/b`]: { p: k2, em: AGORA },
    [`salas/${sala}/vivo/rodadas/0/extra/b`]: AGORA,
  }), "extra com nome não travado");

  // 3. Pedir extra depois de já ter respondido (Ana já respondeu): RECUSADO!
  await recusa(juntos("ana", {
    [`salas/${sala}/extra/0/a`]: { p: k1, em: AGORA },
    [`salas/${sala}/vivo/rodadas/0/extra/a`]: AGORA,
  }), "extra depois de responder");

  // 4. Pedir extra pelo lado do rival: RECUSADO!
  await recusa(juntos("ana", {
    [`salas/${sala}/extra/0/b`]: { p: k1, em: AGORA },
    [`salas/${sala}/vivo/rodadas/0/extra/b`]: AGORA,
  }), "ana pede extra por bia");

  // 5. Pedir extra DEPOIS do LIMITE (23500 ms): RECUSADO!
  const inicioOrig = await admin.ler(`salas/${sala}/vivo/rodadas/0/inicio`);
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - V.LIMITE_BASE - 500);
  await recusa(juntos("bia", {
    [`salas/${sala}/extra/0/b`]: { p: k1, em: AGORA },
    [`salas/${sala}/vivo/rodadas/0/extra/b`]: AGORA,
  }), "extra depois do LIMITE");

  // 6. Tentar o mesmo nome nos últimos segundos (22000 ms < 23500 ms): ganha +5000 ms!
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - 22000);
  const resRep = await bia.responder({ salaId: sala, r: 0, lado: "b", sorteioId: s0, nome: j1.nome, vaga: j1.vagas[0] });
  assert.equal(resRep.ok, false);
  assert.equal(resRep.motivo, "pegado");
  assert.equal(resRep.extra, true);
  assert.equal(resRep.extraRegistro.p, k1);

  // Plateia vê que b ganhou tempo em vivo, mas NÃO consegue ler extra/0 (que tem a chave do nome)!
  const vivoAgora = await passa(ler(null, `salas/${sala}/vivo`), "plateia vê vivo");
  assert.ok(Number.isFinite(vivoAgora.rodadas[0].extra.b), "vivo mostra que b ganhou extra");
  assert.equal(vivoAgora.rodadas[0].extra.p, undefined, "vivo não vaza a chave p");
  await recusa(ler(null, `salas/${sala}/extra/0`), "plateia lê extra/0 antes do fim");
  await recusa(ler("ana", `salas/${sala}/extra/0/b`), "ana lê extra/0/b antes do fim");
  // Bia consegue recuperar o próprio extra ao recarregar a página!
  const meuExtra = await bia.lerMeuExtra(sala, 0, "b");
  assert.equal(meuExtra.ok, true);
  assert.equal(meuExtra.valor.p, k1);

  // 7. Pedir extra duas vezes na mesma rodada: RECUSADO!
  await recusa(juntos("bia", {
    [`salas/${sala}/extra/0/b`]: { p: k1, em: AGORA },
    [`salas/${sala}/vivo/rodadas/0/extra/b`]: AGORA,
  }), "pedir extra duas vezes");

  // 8. Agora estamos entre 23500 e 28500 (ex.: 26000 ms desde o início):
  //    - resposta de Ana AINDA NÃO é revelada (novo LIMITE = 28500)!
  //    - próxima rodada AINDA NÃO pode começar!
  //    - Bia AINDA CONSEGUE responder usando os 5000 ms extras!
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - 26000);
  await recusa(ler("bia", `salas/${sala}/lances/0`), "lances/0 ainda fechado antes do novo LIMITE");
  await recusa(ler(null, `salas/${sala}/lances/0`), "plateia não lê lances/0 antes do novo LIMITE");
  await recusa(por("ana", `salas/${sala}/vivo/rodadas/1/inicio`, AGORA), "rodada 1 bloqueada antes do novo LIMITE");

  // Mesmo em 28600 ms (> 28500, mas < 28500 + 4000), rodada 1 ainda não pode começar por causa do intervalo!
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - 29000);
  await recusa(por("ana", `salas/${sala}/vivo/rodadas/1/inicio`, AGORA), "rodada 1 bloqueada no intervalo pós-LIMITE extra");
  // E depois de 28500 + 4000, liberaria; voltamos para 26000 para Bia responder dentro do tempo extra!
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - 26000);
  const rb = await bia.responder({ salaId: sala, r: 0, lado: "b", sorteioId: s0, nome: j2.nome, vaga: j2.vagas[0], meuExtra: resRep.extraRegistro, limite: inicioOrig + V.LIMITE_EXTRA });
  assert.equal(rb.ok, true, "bia responde dentro dos +5000 ms extras");

  // Com os dois prontos, revelação libera na hora!
  const rev = await bia.lerRevelacao(sala, 0);
  assert.equal(rev.ok, true);
  assert.equal(rev.lances.a.n, j1.nome);
  assert.equal(rev.lances.b.n, j2.nome);
});

test("ao vivo: encerrar partida quando rival some por 2 rodadas seguidas (e recusar antes)", async () => {
  const { ana, sala, s0 } = await salaEmAndamento();
  const [j1] = doisJogadores(s0);

  // Ana responde rodada 0; Bia não responde.
  assert.equal((await ana.responder({ salaId: sala, r: 0, lado: "a", sorteioId: s0, nome: j1.nome, vaga: j1.vagas[0] })).ok, true);

  // Força fim da rodada 0 + intervalo de 4000 ms.
  await admin.por(`salas/${sala}/vivo/rodadas/0/inicio`, Date.now() - V.LIMITE_BASE - V.INTERVALO - 200);
  // Só 1 rodada sem resposta -> encerrar deve ser RECUSADO!
  await recusa(juntos("ana", {
    [`salas/${sala}/vivo/estado`]: "fim",
    [`salas/${sala}/vivo/encerrada`]: { por: "a", r: 1, em: AGORA },
  }), "encerrar antes da rodada 1 existir");

  // Inicia rodada 1.
  assert.equal((await ana.iniciarRodada(sala, 1)).ok, true);
  // Rodada 1 ainda em andamento -> encerrar deve ser RECUSADO!
  await recusa(juntos("ana", {
    [`salas/${sala}/vivo/estado`]: "fim",
    [`salas/${sala}/vivo/encerrada`]: { por: "a", r: 1, em: AGORA },
  }), "encerrar com rodada 1 ainda aberta");

  // Rodada 1 termina sem resposta de Bia -> agora Ana pode encerrar!
  await admin.por(`salas/${sala}/vivo/rodadas/1/inicio`, Date.now() - V.LIMITE_BASE - 200);
  const vivo = (await ana.lerVivo(sala)).valor;
  const rAbandono = V.rivalSumiu(vivo, "a", Date.now());
  assert.equal(rAbandono, 1);

  const enc = await ana.encerrar(sala, { lado: "a", r: rAbandono });
  assert.equal(enc.ok, true, "encerrar após 2 rodadas seguidas sem o rival");
  const final = await admin.ler(`salas/${sala}/vivo`);
  assert.equal(final.estado, "fim");
  assert.equal(final.encerrada.por, "a");
  assert.equal(final.encerrada.r, 1);
});

test("ao vivo: rival que sumiu e voltou a responder não pode mais ser encerrado por ausência antiga", async () => {
  for (const volta of [2, 3, 4]) {
    const { ana, bia, sala } = await salaEmAndamento();
    const fechar = (r) => admin.por(`salas/${sala}/vivo/rodadas/${r}/inicio`, Date.now() - V.LIMITE_BASE - V.INTERVALO - 200);
    for (let r = 0; r <= volta; r++) {
      if (r) assert.equal((await ana.iniciarRodada(sala, r)).ok, true, `iniciar ${r}`);
      if (r < volta) await fechar(r);
    }
    assert.equal((await bia.passar({ salaId: sala, r: volta, lado: "b" })).ok, true, "Bia voltou");
    assert.equal(V.rivalSumiu((await ana.lerVivo(sala)).valor, "a", Date.now()), null);
    // Mesmo com o cliente adulterado, o banco recusa toda ausência anterior à volta.
    for (let r = 1; r < volta; r++) {
      assert.deepEqual(await ana.encerrar(sala, { lado: "a", r }), { ok: false, motivo: "recusado" }, `volta ${volta}, ausência ${r}`);
    }
    assert.equal(await admin.ler(`salas/${sala}/vivo/estado`), "jogando");
  }
});

test("ao vivo: rival continua ausente com rodada aberta, dá para encerrar e os dois leem o mesmo resultado", async () => {
  const { ana, bia, sala } = await salaEmAndamento();
  for (const r of [0, 1, 2]) {
    if (r) assert.equal((await ana.iniciarRodada(sala, r)).ok, true);
    if (r < 2) await admin.por(`salas/${sala}/vivo/rodadas/${r}/inicio`, Date.now() - V.LIMITE_BASE - V.INTERVALO - 200);
  }
  assert.equal((await ana.passar({ salaId: sala, r: 2, lado: "a" })).ok, true);
  const vivo = (await ana.lerVivo(sala)).valor;
  assert.equal(V.rivalSumiu(vivo, "a", Date.now()), 1);
  assert.equal((await ana.encerrar(sala, { lado: "a", r: 1 })).ok, true);
  await recusa(juntos("bia", { [`salas/${sala}/lances/2/b`]: { passou: true, em: AGORA, pena: 0 }, [`salas/${sala}/vivo/rodadas/2/pronto/b`]: AGORA }), "responder depois de encerrada");
  // Depois do fim nada mais muda, então a rodada que ficou aberta já pode ser lida.
  const [a, b] = await Promise.all([ana.lerResultado(sala), bia.lerResultado(sala)]);
  assert.equal(a.ok, true);
  assert.deepEqual([a.ids.length, a.vencedor, a.abandono], [3, "a", "a"]);
  assert.deepEqual(a, b);
});

test("ao vivo: sincronizarRelogio e passar rodada funcionam contra as regras reais", async () => {
  const { ana, bia, sala, s0 } = await salaEmAndamento();
  const sync = await ana.sincronizarRelogio(sala, "a");
  assert.equal(sync.ok, true);
  assert.ok(Number.isFinite(sync.desvio));
  await recusa(por("bia", `salas/${sala}/relogio/a`, AGORA), "bia não mexe no relógio de ana");

  const pa = await ana.passar({ salaId: sala, r: 0, lado: "a", pena: 5000, motivo: "passou" });
  const pb = await bia.passar({ salaId: sala, r: 0, lado: "b", pena: 5000, motivo: "tempo" });
  assert.equal(pa.ok, true);
  assert.equal(pb.ok, true);

  const rev = await ana.lerRevelacao(sala, 0);
  assert.equal(rev.ok, true);
  const conf = V.conferirRodada(s0, rev.lances, rev.trava);
  assert.equal(conf.a.motivo, "passou");
  assert.equal(conf.b.motivo, "tempo");
});

for (const [modo, opcoes] of [["clube e época", { pacote: "BR", disputa: "forca", clube: false }], ["letra inicial", { pacote: "TODOS", disputa: "alto", clube: false }]])
test(`ao vivo (SSE real), ${modo}: partida completa de 5 rodadas comparando estado dos avisos com GET em cada passo`, async () => {
  await admin.limpar();
  const ana = cliente("ana", "Ana"), bia = cliente("bia", "Bia");
  const c = await ana.criarSala(opcoes);
  assert.equal(c.ok, true);
  const sala = c.sala;

  let vivoA = null, vivoB = null;
  const subA = ana.acompanhar(sala, (v) => { vivoA = v; });
  const subB = bia.acompanhar(sala, (v) => { vivoB = v; });

  async function conferirIgualAoGet(etapa) {
    const esperado = (await passa(ler(null, `salas/${sala}/vivo`), `GET ${etapa}`));
    for (let i = 0; i < 40; i++) {
      try {
        assert.deepEqual(vivoA, esperado);
        assert.deepEqual(vivoB, esperado);
        return esperado;
      } catch {
        await new Promise((r) => setTimeout(r, 40));
      }
    }
    assert.deepEqual(vivoA, esperado, `SSE de Ana divergiu do GET em: ${etapa}`);
    assert.deepEqual(vivoB, esperado, `SSE de Bia divergiu do GET em: ${etapa}`);
    return esperado;
  }

  try {
    await conferirIgualAoGet("sala criada");

    assert.equal((await bia.entrarSala(sala, "Bia")).ok, true);
    await conferirIgualAoGet("bia entrou");

    const segredos = {};
    const timeA = [], timeB = [], sorteios = [], lancesTodas = {}, travasTodas = {};

    for (let r = 0; r < 5; r++) {
      if (r > 0) {
        // Recua pronto da rodada anterior em 4100 ms para passar do intervalo sem dormir 4s por rodada.
        const pPrev = await admin.ler(`salas/${sala}/vivo/rodadas/${r - 1}/pronto`);
        await admin.por(`salas/${sala}/vivo/rodadas/${r - 1}/pronto`, { a: pPrev.a - 4100, b: pPrev.b - 4100 });
        await conferirIgualAoGet(`intervalo pronto rodada ${r - 1}`);
      }
      assert.equal((await (r % 2 === 0 ? ana : bia).iniciarRodada(sala, r)).ok, true, `iniciar rodada ${r}`);
      await conferirIgualAoGet(`inicio rodada ${r}`);

      const seg = await ana.lerSegredos(sala, r);
      assert.equal(seg.ok, true);
      segredos[r] = seg.valor;
      const sId = V.sorteioDaRodada(segredos, r, opcoes);
      assert.ok(sId);
      sorteios.push(sId);

      // Acha jogadores válidos para Ana e Bia nas vagas ainda livres de cada uma.
      const acharValido = (time, excluir) => {
        for (const j of R.sorteioDe(sId).jogadores.values()) {
          if (excluir && R.mesmaPessoa(j.nome, sId, excluir, sId)) continue;
          const av = R.avaliar(time, sId, j.nome);
          if (!av.erro) return { nome: av.jogador.nome, vaga: av.vagas[0] };
        }
        return null;
      };

      const pickA = acharValido(timeA, null);
      assert.ok(pickA);
      const ra = await ana.responder({ salaId: sala, r, lado: "a", sorteioId: sId, nome: pickA.nome, vaga: pickA.vaga });
      assert.equal(ra.ok, true, `ana responde rodada ${r}`);
      await conferirIgualAoGet(`ana respondeu rodada ${r}`);

      if (r === 1) {
        // Na rodada 1, Bia tenta o mesmo nome de Ana (ganha +5s!) e depois responde outro.
        const rep = await bia.responder({ salaId: sala, r, lado: "b", sorteioId: sId, nome: pickA.nome, vaga: pickA.vaga });
        assert.equal(rep.ok, false);
        assert.equal(rep.motivo, "pegado");
        assert.equal(rep.extra, true);
        await conferirIgualAoGet(`bia ganhou extra rodada ${r}`);

        const pickB = acharValido(timeB, pickA.nome);
        assert.ok(pickB);
        const rb = await bia.responder({ salaId: sala, r, lado: "b", sorteioId: sId, nome: pickB.nome, vaga: pickB.vaga, meuExtra: rep.extraRegistro });
        assert.equal(rb.ok, true);
      } else if (r === 3) {
        // Na rodada 3, Bia passa a rodada.
        const pb = await bia.passar({ salaId: sala, r, lado: "b" });
        assert.equal(pb.ok, true);
      } else {
        const pickB = acharValido(timeB, pickA.nome);
        assert.ok(pickB);
        const rb = await bia.responder({ salaId: sala, r, lado: "b", sorteioId: sId, nome: pickB.nome, vaga: pickB.vaga });
        assert.equal(rb.ok, true);
      }
      await conferirIgualAoGet(`bia respondeu rodada ${r}`);

      const rev = await ana.lerRevelacao(sala, r);
      assert.equal(rev.ok, true);
      lancesTodas[r] = rev.lances;
      travasTodas[r] = rev.trava;
      const conf = V.conferirRodada(sId, rev.lances, rev.trava, { a: timeA, b: timeB });
      if (conf.a.item) timeA.push(conf.a.item);
      if (conf.b.item) timeB.push(conf.b.item);
    }

    // Encerra a partida (os dois tentam; ambos devem receber ok!).
    assert.equal((await ana.encerrar(sala)).ok, true);
    assert.equal((await bia.encerrar(sala)).ok, true);
    const vivoFinal = await conferirIgualAoGet("fim da partida");

    const times = V.montarTimes(vivoFinal, sorteios, lancesTodas, travasTodas);
    assert.equal(times.a.time.length, 5);
    assert.equal(times.b.time.length, 4); // passou na rodada 3
    const comp = R.comparar(times.a, times.b, opcoes.disputa);
    assert.equal(comp.duelos.length, 5);
  } finally {
    subA.fechar();
    subB.fechar();
  }
});

test("ao vivo, letra inicial: sala só nasce com opções que combinam, e o modo não muda depois", async () => {
  await admin.limpar();
  const ana = cliente("ana", "Ana");
  const pedido = (vivo) => {
    const sala = novoId();
    return [sala, juntos("ana", {
      [`salas/${sala}/donos/a`]: "ana",
      [`salas/${sala}/vivo`]: { criada: AGORA, pacote: "TODOS", disputa: "forca", clube: false, modoSala: "duelo", estado: "esperando", jogadores: { a: { nome: "Ana", em: AGORA } }, ...vivo },
      ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`salas/${sala}/segredos/${i}/a`, novoId()])),
    })];
  };
  const [sala, certo] = pedido({});
  await passa(certo, "letra inicial, time mais forte");
  for (const vivo of [{ disputa: "velho" }, { clube: true }, { disputa: "antigo" }, { pacote: "LETRA" }, { pacote: "todos" }, { pacote: true }, { letra: true }]) await recusa(pedido(vivo)[1], JSON.stringify(vivo));
  await passa(pedido({ pacote: "BR", disputa: "velho" })[1], "clube e época, mais velho, segue valendo");
  await passa(pedido({ pacote: "EU", clube: true })[1], "só o clube segue valendo");
  await recusa(por("ana", `salas/${sala}/vivo/pacote`, "BR"), "trocar o modo da sala pronta");
  assert.equal((await ana.criarSala({ pacote: "TODOS", disputa: "velho" })).motivo, "invalido");
  assert.equal((await ana.criarSala({ pacote: "TODOS", clube: true })).motivo, "invalido");
  assert.equal((await ana.criarSala({ pacote: "TODOS", disputa: "baixo" })).ok, true);
});
test("ao vivo: nome com a posição escrita entre parênteses é aceito e conferido", async () => {
  const { ana, bia, sala } = await salaEmAndamento({ pacote: "TODOS", disputa: "forca", clube: false });
  const r = await ana.responder({ salaId: sala, r: 0, lado: "a", sorteioId: "P-MEI", nome: "Pinga (defensor)", vaga: "MEI" });
  assert.equal(r.ok, true, r.motivo);
  assert.equal((await bia.passar({ salaId: sala, r: 0, lado: "b" })).ok, true);
  const rev = await bia.lerRevelacao(sala, 0);
  assert.equal(V.conferirRodada("P-MEI", rev.lances, rev.trava).a.item.n, "Pinga (defensor)");
});
