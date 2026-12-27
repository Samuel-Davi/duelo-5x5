// Troféus, código de jogador e revanche contra as regras de verdade, com ataques.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Grupos = require("../grupos.js"), V = require("../vivo.js"), T = require("../trofeus.js"), { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const ler = (uid, caminho, consulta) => pedir("GET", caminho, { uid, consulta });
async function recusa(p, nome) { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

async function pessoa(uid) {
  const jogador = novoId(), caixa = {};
  await admin.por(`usuarios/${uid}`, { nome: uid, jogador, termos: { v: 4, em: 1 } });
  const contas = { lidas: 0 }, banco = Banco.criar({ url: BANCO, buscar, token: async () => token(uid) });
  const contado = { ...banco, ler: (c, ...x) => { if (c.startsWith("salas/")) contas.lidas++; return banco.ler(c, ...x); } };
  return { uid, jogador, contas, grupos: Grupos.criar(banco, () => ({ uid, nome: uid })), vivo: V.criar({ banco, pessoa: () => ({ uid, nome: uid, jogador }), url: BANCO }),
    trofeus: T.criar({ banco: contado, ler: (k, x) => (k in caixa ? caixa[k] : x), guardar: (k, v) => { caixa[k] = v; } }) };
}
async function turma() {
  await admin.limpar();
  const [ana, bia, caio] = await Promise.all(["ana", "bia", "caio"].map(pessoa));
  const gid = await ana.grupos.criarGrupo("Turma");
  await bia.grupos.entrar((await admin.ler(`grupos/${gid}`)).convite);
  return { ana, bia, caio, gid };
}
// Partida em que só `vence` acerta um nome na primeira rodada e os dois passam nas outras.
async function jogar(a, b, vence = "a", opcoes = {}) {
  const c = await a.vivo.criarSala(opcoes);
  assert.equal(c.ok, true, `criarSala ${c.motivo}`);
  const e = await b.vivo.entrarSala(c.sala);
  assert.equal(e.ok, true, `entrarSala ${e.motivo}`);
  await terminar(c.sala, { a, b }, vence);
  return c.sala;
}
async function terminar(sala, quem, vence) {
  for (let r = 0; r < 5; r++) {
    assert.equal((await quem.a.vivo.iniciarRodada(sala, r)).ok, true, `iniciar ${r}`);
    for (const lado of ["a", "b"]) {
      if (r === 0 && lado === vence) {
        const s = V.sorteioDaRodada({ 0: (await quem[lado].vivo.lerSegredos(sala, 0)).valor }, 0, await admin.ler(`salas/${sala}/vivo`));
        const [j] = require("../regras.js").sorteioDe(s).jogadores.values();
        assert.equal((await quem[lado].vivo.responder({ salaId: sala, r, lado, sorteioId: s, nome: j.nome, vaga: j.vagas[0] })).ok, true);
      } else assert.equal((await quem[lado].vivo.passar({ salaId: sala, r, lado })).ok, true);
    }
    const p = await admin.ler(`salas/${sala}/vivo/rodadas/${r}/pronto`);
    await admin.por(`salas/${sala}/vivo/rodadas/${r}/pronto`, { a: p.a - 4100, b: p.b - 4100 });
  }
  assert.equal((await quem.a.vivo.encerrar(sala)).ok, true, "encerrar");
}
const mes = () => T.temporada(Date.now());

test("código de jogador: cada um grava só o próprio e só os dois da sala leem", async () => {
  const { ana, bia } = await turma(), { sala } = await ana.vivo.criarSala({});
  await recusa(por("caio", `pares/${sala}/ids/b`, (await admin.ler("usuarios/caio")).jogador), "código de quem não está na sala");
  assert.equal((await bia.vivo.entrarSala(sala)).ok, true);
  assert.deepEqual((await ana.vivo.lerPar(sala)).ids, { a: ana.jogador, b: bia.jogador });
  assert.deepEqual((await bia.vivo.lerPar(sala)).ids, { a: ana.jogador, b: bia.jogador });
  await recusa(ler("caio", `pares/${sala}`), "ler sendo de fora");
  await recusa(ler(null, `pares/${sala}`), "ler sem conta");
  await recusa(ler("ana", "pares"), "listar todas as salas");
  await recusa(por("ana", `pares/${sala}/ids/a`, novoId()), "trocar o próprio código depois");
  await admin.por(`pares/${sala}/ids`, null);
  await recusa(por("ana", `pares/${sala}/ids/a`, bia.jogador), "se passar por outra pessoa");
  await recusa(por("ana", `pares/${sala}/ids/b`, ana.jogador), "gravar no lado do rival");
});

test("sala de quem ainda usa a versão antiga do jogo continua funcionando", async () => {
  await admin.limpar();
  const ana = await pessoa("ana"), bia = await pessoa("bia");
  const velho = { ...bia, vivo: V.criar({ banco: Banco.criar({ url: BANCO, buscar, token: async () => token("bia") }), pessoa: () => ({ uid: "bia", nome: "bia" }), url: BANCO }) };
  const sala = await jogar(ana, velho, "a"), par = await ana.vivo.lerPar(sala);
  assert.deepEqual(par.ids, { a: ana.jogador });
  assert.equal((await velho.vivo.lerResultado(sala)).vencedor, "a");
});

test("revanche: um pede, o outro cai na mesma sala, e só depois do fim", async () => {
  const { ana, bia, gid } = await turma(), opcoes = { pacote: "BR", nome: "x", grupo: gid };
  const aberta = await ana.vivo.criarSala({}), nova = novoId();
  await bia.vivo.entrarSala(aberta.sala);
  await recusa(por("ana", `pares/${aberta.sala}/revanche`, { sala: nova, por: "a", em: AGORA }), "revanche sem a partida acabar");
  const sala = await jogar(ana, bia, "a", { grupo: gid });
  await recusa(por("ana", `pares/${sala}/revanche`, { sala: nova, por: "a", em: AGORA }), "apontar para sala que não existe");
  await recusa(por("ana", `pares/${sala}/revanche`, { sala: aberta.sala, por: "a", em: AGORA }), "apontar para sala que já existia");
  const x = await ana.vivo.criarSala({ revanche: { sala, lado: "b" } });
  assert.equal(x.ok, false, "pedir em nome do rival");
  const f = await (await pessoa("davi")).vivo.criarSala({ revanche: { sala, lado: "a" } });
  assert.equal(f.ok, false, "pedir sendo de fora");

  assert.equal(await bia.vivo.revancheAberta(sala), null);
  const p = await bia.vivo.pedirRevanche(sala, "b", opcoes);
  assert.deepEqual([p.ok, p.lado], [true, "a"]);
  assert.deepEqual([(await ana.vivo.revancheAberta(sala)).sala, (await ana.vivo.revancheAberta(sala)).por], [p.sala, "b"]);
  assert.deepEqual(await bia.vivo.pedirRevanche(sala, "b", opcoes), { ok: true, sala: p.sala, lado: "a" }, "pedir de novo volta para a mesma sala");
  const e = await ana.vivo.pedirRevanche(sala, "a", opcoes);
  assert.deepEqual([e.ok, e.sala, e.lado], [true, p.sala, "b"]);
  assert.equal(await admin.ler(`salas/${p.sala}/vivo/grupo`), gid, "a revanche também vale troféus");
  await terminar(p.sala, { a: bia, b: ana }, "a");
  assert.equal(await ana.vivo.revancheAberta(sala), null);
  assert.equal((await ana.vivo.pedirRevanche(sala, "a", opcoes)).motivo, "usada");
});

test("revanche pedida pelos dois ao mesmo tempo cai em uma sala só", async () => {
  const { ana, bia } = await turma(), sala = await jogar(ana, bia);
  for (let i = 0; i < 4; i++) {
    const [a, b] = await Promise.all([ana.vivo.pedirRevanche(sala, "a", { nome: "ana" }), bia.vivo.pedirRevanche(sala, "b", { nome: "bia" })]);
    assert.equal(a.ok && b.ok, true, `${a.motivo} ${b.motivo}`);
    assert.equal(a.sala, b.sala);
    assert.notEqual(a.lado, b.lado);
    assert.equal(Object.keys((await admin.ler(`salas/${a.sala}`)).donos).length, 2);
    await admin.por(`pares/${sala}/revanche`, null);
  }
});

test("sala valendo troféus: só gente do grupo cria, entra e lê o resultado inteiro", async () => {
  const { ana, bia, caio, gid } = await turma();
  assert.equal((await caio.vivo.criarSala({ grupo: gid })).ok, false, "criar para grupo dos outros");
  const { sala } = await ana.vivo.criarSala({ grupo: gid });
  assert.equal((await caio.vivo.entrarSala(sala)).ok, false, "entrar sem ser do grupo");
  await recusa(por("ana", `salas/${sala}/vivo/grupo`, novoId()), "trocar o grupo da sala");
  const amistoso = await ana.vivo.criarSala({});
  await recusa(por("ana", `salas/${amistoso.sala}/vivo/grupo`, gid), "transformar amistoso em valendo");
  assert.equal((await bia.vivo.entrarSala(sala)).ok, true);
  await recusa(ler("bia", `salas/${sala}`), "ler a sala inteira antes do fim");
  await recusa(ler("bia", `salas/${sala}/segredos/4`), "ler o sorteio futuro");
  await terminar(sala, { a: ana, b: bia }, "a");
  assert.equal((await ler("bia", `salas/${sala}`)).ok, true);
  await recusa(ler("caio", `salas/${sala}`), "de fora, ler a sala inteira");
  await recusa(ler(null, `salas/${sala}`), "sem conta, ler a sala inteira");
  const fim = await jogar(ana, bia, "a");
  await recusa(ler("ana", `salas/${fim}`), "amistoso não abre a sala inteira");
});

test("troféus: registro só de partida de verdade, uma vez, e a conta sai igual para todos", async () => {
  const { ana, bia, caio, gid } = await turma();
  const aberta = await ana.vivo.criarSala({ grupo: gid });
  await bia.vivo.entrarSala(aberta.sala);
  await ana.vivo.iniciarRodada(aberta.sala, 0);
  const ini = await admin.ler(`salas/${aberta.sala}/vivo/rodadas/0/inicio`);
  await recusa(por("ana", `trofeus/${gid}/${aberta.sala}`, { a: "ana", b: "bia", em: ini }), "partida em andamento");
  const amistoso = await jogar(ana, bia);
  await recusa(por("ana", `trofeus/${gid}/${amistoso}`, { a: "ana", b: "bia", em: await admin.ler(`salas/${amistoso}/vivo/rodadas/0/inicio`) }), "amistoso");

  const sala = await jogar(ana, bia, "a", { grupo: gid }), em = await admin.ler(`salas/${sala}/vivo/rodadas/0/inicio`), certo = { a: "ana", b: "bia", em };
  await recusa(por("ana", `trofeus/${gid}/${sala}`, { ...certo, a: "bia", b: "ana" }), "lados trocados");
  await recusa(por("ana", `trofeus/${gid}/${sala}`, { ...certo, em: em - 86400000 }), "outro dia");
  await recusa(por("ana", `trofeus/${gid}/${sala}`, { ...certo, v: "a" }), "gravar o vencedor");
  await recusa(por("caio", `trofeus/${gid}/${sala}`, certo), "quem não jogou");
  await recusa(por("ana", `trofeus/${gid}/${novoId()}`, certo), "sala inventada");
  await recusa(por("ana", `trofeus/${novoId()}/${sala}`, certo), "outro grupo");
  await Promise.all([ana.trofeus.registrar(gid, sala), bia.trofeus.registrar(gid, sala)]);
  await ana.trofeus.registrar(gid, sala);
  await recusa(pedir("DELETE", `trofeus/${gid}/${sala}`, { uid: "bia" }), "perdedora apaga a derrota");
  await recusa(pedir("DELETE", `trofeus/${gid}`, { uid: "ana" }), "dona zera os troféus sem apagar o grupo");
  await recusa(por("bia", `salas/${sala}/lances/1/b`, { passou: true, em: AGORA, pena: 0 }), "mudar a partida depois");
  await recusa(ler("caio", `trofeus/${gid}`), "de fora, ler os troféus");

  const volta = await jogar(bia, ana, "a", { grupo: gid });
  await bia.trofeus.registrar(gid, volta);
  const [pa, pb] = await Promise.all([ana.trofeus.abrir(gid, mes()), bia.trofeus.abrir(gid, mes())]);
  assert.deepEqual([...pa.pessoas], [...pb.pessoas]);
  // Ana vence do zero (+30); depois Bia, com 0, vence quem tem 30 (+32), e Ana perde 27.
  assert.deepEqual([pa.pessoas.get("ana").trofeus, pa.pessoas.get("bia").trofeus], [3, 32]);
  assert.deepEqual([pa.mudou.get(sala).a, pa.mudou.get(volta).a, pa.mudou.get(volta).b], [30, 32, -27]);
  const antes = ana.contas.lidas;
  await ana.trofeus.abrir(gid, mes());
  assert.equal(ana.contas.lidas, antes, "a segunda abertura não baixa as partidas de novo");
  assert.equal((await ana.trofeus.abrir(gid, T.temporada(Date.now(), 1))).pessoas.size, 0);
  await assert.rejects(caio.trofeus.abrir(gid, mes()), { motivo: "fora" });

  // Quem entra depois vê a mesma conta; quem sai deixa de ver.
  await caio.grupos.entrar((await admin.ler(`grupos/${gid}`)).convite);
  assert.deepEqual([...(await caio.trofeus.abrir(gid, mes())).pessoas], [...pa.pessoas]);
  await bia.grupos.sair(gid);
  await assert.rejects(bia.trofeus.abrir(gid, mes()), { motivo: "fora" });
  await ana.grupos.apagar(gid);
  assert.equal(await admin.ler("trofeus"), null, "apagar o grupo leva os troféus");
});

test("troféus: partida de letra inicial conta como as outras", async () => {
  const { ana, bia, gid } = await turma();
  const letra = await jogar(ana, bia, "b", { grupo: gid, pacote: "TODOS" }), clube = await jogar(ana, bia, "a", { grupo: gid });
  await Promise.all([ana.trofeus.registrar(gid, letra), bia.trofeus.registrar(gid, clube)]);
  const [pa, pb] = await Promise.all([ana.trofeus.abrir(gid, mes()), bia.trofeus.abrir(gid, mes())]);
  assert.deepEqual([...pa.pessoas], [...pb.pessoas]);
  assert.deepEqual([pa.mudou.get(letra).a, pa.mudou.get(letra).b], [0, 30]);
  assert.equal(pa.mudou.get(clube).vale, true);
});
