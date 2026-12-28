// Assistir partidas do grupo contra as regras de verdade: três contas do grupo, uma de fora, e ataques.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Grupos = require("../grupos.js"), V = require("../vivo.js"), A = require("../assistir.js"), R = require("../regras.js"), { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho, consulta) => pedir("GET", caminho, { uid, consulta });
const tirar = (uid, caminho) => pedir("DELETE", caminho, { uid });
async function passa(p, nome) { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome) { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

async function pessoa(uid) {
  const jogador = novoId();
  await admin.por(`usuarios/${uid}`, { nome: uid, jogador, termos: { v: 5, em: 1 } });
  const banco = Banco.criar({ url: BANCO, buscar, token: async () => token(uid) }), quem = () => ({ uid, nome: uid, jogador });
  return { uid, grupos: Grupos.criar(banco, quem), vivo: V.criar({ banco, pessoa: quem, url: BANCO }), lista: A.criar({ banco, pessoa: quem }) };
}
// Ana, Bia e Caio no grupo; Davi fora.
async function turma() {
  await admin.limpar();
  const [ana, bia, caio, davi] = await Promise.all(["ana", "bia", "caio", "davi"].map(pessoa));
  const gid = await ana.grupos.criarGrupo("Turma"), { convite } = await admin.ler(`grupos/${gid}`);
  await bia.grupos.entrar(convite);
  await caio.grupos.entrar(convite);
  return { ana, bia, caio, davi, gid };
}
async function partida(opcoes = {}) {
  const t = await turma(), { sala } = await t.ana.vivo.criarSala({ grupo: t.gid, ...opcoes });
  assert.equal((await t.bia.vivo.entrarSala(sala)).ok, true);
  assert.equal((await t.ana.vivo.iniciarRodada(sala, 0)).ok, true);
  assert.equal((await t.ana.lista.publicar(t.gid, sala)).ok, true);
  return { ...t, sala };
}
async function sorteioDe(sala, r) {
  const segredos = {};
  for (let i = 0; i <= r; i++) segredos[i] = await admin.ler(`salas/${sala}/segredos/${i}`);
  return V.sorteiosAte(segredos, r, { pacote: "BR", clube: false })[r];
}
function responder(p, sala, r, lado, sorteioId, indice) {
  const j = [...R.sorteioDe(sorteioId).jogadores.values()][indice];
  return p.vivo.responder({ salaId: sala, r, lado, sorteioId, nome: j.nome, vaga: j.vagas[0] });
}
// Espera o intervalo entre rodadas passar adiantando os horários gravados, só no emulador.
async function adiantar(sala, r) {
  const rodada = await admin.ler(`salas/${sala}/vivo/rodadas/${r}`);
  await admin.por(`salas/${sala}/vivo/rodadas/${r}`, { inicio: rodada.inicio - 60000, pronto: { a: rodada.pronto.a - 60000, b: rodada.pronto.b - 60000 } });
}

test("assistir: o terceiro do grupo acha a partida, vê rodada a rodada e chega ao mesmo resultado", async () => {
  const { ana, bia, caio, gid, sala } = await partida();
  assert.deepEqual(await caio.lista.leitor(gid)(), [{ sala, nomes: ["ana", "bia"], rodada: 1, disputa: "forca" }]);
  assert.deepEqual(await ana.lista.leitor(gid)(), [], "quem joga não vê a própria partida");
  assert.equal((await bia.lista.publicar(gid, sala)).ok, true);
  assert.equal((await caio.lista.leitor(gid)()).length, 1, "o sinal dos dois vira uma linha só");

  const olhar = A.plateia(caio.vivo, sala);
  for (let r = 0; r < V.RODADAS; r++) {
    if (r) assert.equal((await ana.vivo.iniciarRodada(sala, r)).ok, true, `iniciar ${r}`);
    const s = await sorteioDe(sala, r);
    assert.equal((await olhar()).ids[r], s, "vê o mesmo sorteio que os jogadores");
    assert.equal((await responder(ana, sala, r, "a", s, 0)).ok, true);
    assert.equal((await olhar()).lances[r], undefined, "com um só respondido, nada aparece");
    assert.equal((await responder(bia, sala, r, "b", s, 1)).ok, true);
    const depois = await olhar();
    assert.ok(depois.lances[r].a.n && depois.lances[r].b.n, "com os dois, aparecem as respostas");
    await adiantar(sala, r);
  }
  assert.equal((await ana.vivo.encerrar(sala)).ok, true);
  assert.equal((await olhar()).vivo.estado, "fim");
  const [visto, dosJogadores] = await Promise.all([caio.vivo.lerResultado(sala), bia.vivo.lerResultado(sala)]);
  assert.equal(visto.ok, true);
  assert.deepEqual([visto.times, visto.vencedor], [dosJogadores.times, dosJogadores.vencedor]);
  assert.deepEqual(await caio.lista.leitor(gid)(), [], "partida encerrada sai da lista mesmo sem o sinal ser apagado");
  await ana.lista.retirar(gid);
  await bia.lista.retirar(gid);
  assert.equal(await admin.ler("assistir"), null);
});

test("assistir: nem o espectador, nem quem é de fora, nem visitante leem resposta antes da hora", async () => {
  const { ana, sala } = await partida();
  const s0 = await sorteioDe(sala, 0);
  assert.equal((await responder(ana, sala, 0, "a", s0, 0)).ok, true);
  for (const quem of ["caio", "davi", null]) {
    for (const c of ["lances/0", "lances/0/a", "trava/0", "extra/0", "lances", "trava", "segredos/1", "segredos/1/a", "donos", "donos/a", "relogio"]) await recusa(ler(quem, `salas/${sala}/${c}`), `${quem} lê ${c}`);
    await recusa(ler(quem, `salas/${sala}`), `${quem} lê a sala inteira`);
    await recusa(ler(quem, `salas/${sala}`, { shallow: true }), `${quem} lista a sala`);
    await recusa(ler(quem, `salas/${sala}/lances`, { orderBy: JSON.stringify("$key") }), `${quem} consulta os lances`);
    await recusa(ler(quem, `pares/${sala}`), `${quem} lê pares`);
  }
});

test("assistir: o espectador não grava nada na partida", async () => {
  const { gid, sala } = await partida();
  const antes = await admin.ler(`salas/${sala}`), s0 = await sorteioDe(sala, 0);
  const j = [...R.sorteioDe(s0).jogadores.values()][0], k = R.chavePessoa(j.nome, s0);
  const base = `salas/${sala}`;
  for (const lado of ["a", "b"]) {
    await recusa(por("caio", `${base}/donos/${lado}`, "caio"), `ocupar a vaga ${lado}`);
    await recusa(por("caio", `${base}/relogio/${lado}`, AGORA), "mexer no relógio");
    await recusa(juntos("caio", { [`${base}/trava/0/${k}`]: { lado, em: AGORA }, [`${base}/lances/0/${lado}`]: { n: j.nome, v: j.vagas[0], p: k, em: AGORA, pena: 0 }, [`${base}/vivo/rodadas/0/pronto/${lado}`]: AGORA }), "responder pelo jogador");
    await recusa(juntos("caio", { [`${base}/lances/0/${lado}`]: { passou: true, em: AGORA, pena: 0 }, [`${base}/vivo/rodadas/0/pronto/${lado}`]: AGORA }), "passar pelo jogador");
    await recusa(juntos("caio", { [`${base}/extra/0/${lado}`]: { p: k, em: AGORA }, [`${base}/vivo/rodadas/0/extra/${lado}`]: AGORA }), "dar tempo extra");
    await recusa(juntos("caio", { [`${base}/vivo/estado`]: "fim", [`${base}/vivo/encerrada`]: { por: lado, r: 1, em: AGORA } }), "encerrar por abandono");
    await recusa(por("caio", `pares/${sala}/revanche`, { sala: novoId(), por: lado, em: AGORA }), "pedir revanche");
  }
  await recusa(por("caio", `${base}/vivo/estado`, "fim"), "encerrar a partida");
  await recusa(por("caio", `${base}/vivo/rodadas/1/inicio`, AGORA), "começar rodada");
  await recusa(por("caio", `${base}/vivo/jogadores/b/nome`, "caio"), "trocar o nome de quem joga");
  await recusa(tirar("caio", `${base}/vivo`), "apagar a partida");
  await recusa(tirar("caio", base), "apagar a sala");
  await recusa(por("caio", `trofeus/${gid}/${sala}`, { a: "ana", b: "bia", em: 1 }), "registrar troféus");
  await recusa(por("caio", `assistir/${gid}/caio`, { sala, em: AGORA }), "sinal de quem não joga");
  await recusa(por("caio", `assistir/${gid}/ana`, { sala, em: AGORA }), "sinal em nome de quem joga");
  await recusa(tirar("caio", `assistir/${gid}/ana`), "tirar o sinal de quem joga");
  await recusa(tirar("caio", `assistir/${gid}`), "apagar a lista");
  assert.deepEqual(await admin.ler(base), antes, "a sala continua igual");
});

test("assistir: quem não é do grupo não vê a lista nem entra nela", async () => {
  const { davi, gid, sala } = await partida();
  await recusa(ler("davi", `assistir/${gid}`), "de fora lê a lista");
  await recusa(ler("davi", `assistir/${gid}/ana`), "de fora lê um sinal");
  await recusa(ler(null, `assistir/${gid}`), "visitante lê a lista");
  await recusa(ler("davi", "assistir"), "listar todos os grupos");
  await recusa(ler(null, "assistir"), "visitante lista tudo");
  await recusa(por("davi", `assistir/${gid}/davi`, { sala, em: AGORA }), "de fora publica");
  await recusa(tirar("davi", `assistir/${gid}/ana`), "de fora tira um sinal");
  assert.deepEqual(await davi.lista.leitor(gid)(), []);
  assert.equal((await ler("ana", `assistir/${gid}`)).ok, true, "membro lê");
});

test("assistir: membro removido perde a lista e a sala inteira", async () => {
  const { ana, bia, caio, gid, sala } = await partida();
  assert.equal((await caio.lista.leitor(gid)()).length, 1);
  await ana.grupos.remover(gid, "caio");
  await recusa(ler("caio", `assistir/${gid}`), "removido lê a lista");
  assert.deepEqual(await caio.lista.leitor(gid)(), []);
  await ana.grupos.remover(gid, "bia");
  assert.equal((await bia.lista.publicar(gid, sala)).ok, false, "jogador removido não se anuncia mais");
  // Terminada a partida, a sala inteira só abre para quem continua no grupo.
  await admin.por(`salas/${sala}/vivo/estado`, "fim");
  await recusa(ler("caio", `salas/${sala}`), "removido lê a sala inteira");
  assert.equal((await ler("ana", `salas/${sala}`)).ok, true);
  // Limite conhecido, igual ao link de hoje: quem já tem o código da sala continua lendo a parte pública.
  assert.equal((await ler("caio", `salas/${sala}/vivo`)).ok, true);
});

test("assistir: o sinal só vale para partida do grupo, correndo, de quem joga, com a hora do banco", async () => {
  const { ana, bia, gid } = await turma();
  const meu = `assistir/${gid}/ana`, certo = (sala) => ({ sala, em: AGORA });
  const esperando = (await ana.vivo.criarSala({ grupo: gid })).sala;
  await recusa(por("ana", meu, certo(esperando)), "sala ainda esperando");
  const amistoso = (await ana.vivo.criarSala({})).sala;
  await bia.vivo.entrarSala(amistoso);
  await ana.vivo.iniciarRodada(amistoso, 0);
  await recusa(por("ana", meu, certo(amistoso)), "amistoso");
  const outro = await ana.grupos.criarGrupo("Outra"), alheia = (await ana.vivo.criarSala({ grupo: outro })).sala;
  await recusa(por("ana", meu, certo(alheia)), "sala de outro grupo");
  await bia.vivo.entrarSala(esperando);
  await ana.vivo.iniciarRodada(esperando, 0);
  await recusa(por("ana", meu, certo(novoId())), "sala inventada");
  await recusa(por("ana", meu, { sala: "../x", em: AGORA }), "código torto");
  await recusa(por("ana", meu, { sala: 7, em: AGORA }), "código que não é texto");
  await recusa(por("ana", meu, { sala: esperando, em: Date.now() + 86400000 }), "horário no futuro");
  await recusa(por("ana", meu, { ...certo(esperando), nome: "<b>" }), "campo a mais");
  await recusa(por("ana", meu, { sala: esperando }), "sem horário");
  await recusa(por("ana", `assistir/${gid}`, { ana: certo(esperando) }), "gravar o grupo inteiro");
  await passa(por("ana", meu, certo(esperando)), "o sinal certo");
  await admin.por(`salas/${esperando}/vivo/estado`, "fim");
  await recusa(por("ana", meu, certo(esperando)), "renovar partida encerrada");
  await passa(tirar("ana", meu), "a própria pessoa apaga");
});

test("assistir: sair do grupo e apagar o grupo levam o sinal junto", async () => {
  const { ana, bia, gid, sala } = await partida();
  await bia.lista.publicar(gid, sala);
  await bia.grupos.sair(gid);
  assert.deepEqual(Object.keys(await admin.ler(`assistir/${gid}`)), ["ana"]);
  await ana.grupos.apagar(gid);
  assert.equal(await admin.ler("assistir"), null);
});
