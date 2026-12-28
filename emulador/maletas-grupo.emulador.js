// Maletas valendo troféus do grupo, contra as regras de verdade, com ataques.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Grupos = require("../grupos.js"), V = require("../vivo.js"), C = require("../chamadas.js"), T = require("../trofeus.js"), A = require("../assistir.js");
const M = require("../maletas.js"), L = require("../maletas-vivo.js"), { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho) => pedir("GET", caminho, { uid });
async function passa(p, nome) { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome) { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }

async function pessoa(uid) {
  const jogador = novoId(), caixa = {};
  await admin.por(`usuarios/${uid}`, { nome: uid, jogador, termos: { v: 4, em: 1 } });
  const banco = Banco.criar({ url: BANCO, buscar, token: async () => token(uid) }), quem = () => ({ uid, nome: uid, jogador }), vivo = V.criar({ banco, pessoa: quem, url: BANCO });
  return { uid, vivo, grupos: Grupos.criar(banco, quem), malas: L.criar({ banco, pessoa: quem, vivo }), chamadas: C.criar({ banco, pessoa: quem }), banco, assistir: A.criar({ banco, pessoa: quem }),
    trofeus: T.criar({ banco, ler: (k, x) => (k in caixa ? caixa[k] : x), guardar: (k, v) => { caixa[k] = v; } }) };
}
async function turma() {
  await admin.limpar();
  const [ana, bia, caio, davi] = await Promise.all(["ana", "bia", "caio", "davi"].map(pessoa));
  const gid = await ana.grupos.criarGrupo("Turma"), { convite } = await admin.ler(`grupos/${gid}`);
  await bia.grupos.entrar(convite);
  await caio.grupos.entrar(convite);
  return { ana, bia, caio, davi, gid, lista: [{ gid, nome: "Turma" }] };
}
const opcoes = (grupo) => ({ tema: "messitodosb", disputa: "forca", primeiro: "a", grupo });
// Joga as jogadas até `ate`, ficando sempre com a primeira escolha que vale.
async function jogarAte(sala, quem, ate = L.JOGADAS) {
  const seg = {};
  for (let n = 0; n < ate; n++) {
    const jogo = (await quem.a.malas.ler(sala)).valor, q = L.quemJoga(jogo.primeiro, n);
    const v = L.jogadaQualquer(L.montar(sala, jogo, seg, "a"), n, () => 0);
    assert.deepEqual(await quem[q].malas.jogar(sala, n, v, q), { ok: true }, `jogada ${n}`);
    if (n % 5) seg[n] = await quem.a.malas.lerSegredos(sala, n);
  }
}
async function partida(a, b, grupo) {
  const c = await a.malas.criarSala(opcoes(grupo));
  assert.ok(c.ok, `criarSala ${c.motivo}`);
  assert.ok((await b.malas.entrarSala(c.sala)).ok, "entrarSala");
  await jogarAte(c.sala, { a, b });
  return c.sala;
}
const mes = () => T.temporada(Date.now());

test("desafio de maletas: o grupo vê, só um do grupo aceita, e quem é de fora não entra nem sabendo a sala", async () => {
  const { ana, bia, caio, davi, gid, lista } = await turma(), { sala } = await ana.malas.criarSala(opcoes(gid));
  assert.equal((await ana.chamadas.publicar(gid, L.chave(sala))).ok, true);
  assert.equal((await ana.chamadas.publicar(gid, L.chave(sala))).ok, true, "renovar o sinal");
  const [d] = await bia.chamadas.leitor(lista)();
  assert.deepEqual([d.nome, d.sala, d.maletas, d.tema], ["ana", sala, true, "messitodosb"]);
  assert.equal((await davi.malas.entrarSala(sala)).ok, false, "de fora não entra");
  const entradas = await Promise.all([bia, caio].map((p) => p.malas.entrarSala(sala)));
  assert.equal(entradas.filter((e) => e.ok).length, 1);
  assert.equal((await ana.chamadas.publicar(gid, L.chave(sala))).ok, false, "sala cheia não renova");
  assert.equal((await ana.chamadas.retirar(gid)).ok, true);
});

test("sala: o grupo e a lista só entram na criação, por quem é do grupo", async () => {
  const { ana, davi, gid } = await turma();
  assert.equal((await davi.malas.criarSala(opcoes(gid))).ok, false, "criar para grupo dos outros");
  const amistoso = (await ana.malas.criarSala(opcoes())).sala;
  await recusa(por("ana", `malas/${amistoso}/jogo/grupo`, gid), "transformar amistoso em valendo");
  await recusa(por("ana", `malas/${amistoso}/jogo/gente`, M.elenco("messitodosb")), "lista depois");
  const { sala } = await ana.malas.criarSala(opcoes(gid));
  await recusa(por("ana", `malas/${sala}/jogo/grupo`, novoId()), "trocar o grupo");
  await recusa(por("ana", `malas/${sala}/jogo/gente`, M.elenco("ramostodosb")), "trocar a lista");
  const s = novoId(), segredos = Object.fromEntries(Array.from({ length: 25 }, (_, n) => n).filter((n) => n % 5).map((n) => [n, novoId()]));
  const criacao = (mais) => ({ [`malas/${s}/donos/a`]: "ana", [`malas/${s}/segredos/a`]: segredos, [`malas/${s}/jogo`]: { criada: AGORA, tema: "messitodosb", disputa: "forca", primeiro: "a", jogadores: { a: { nome: "Ana", em: AGORA } }, ...mais } });
  await recusa(juntos("ana", criacao({ grupo: gid })), "grupo sem a lista");
  await recusa(juntos("ana", criacao({ grupo: gid, gente: "x".repeat(8001) })), "lista gigante");
  await recusa(juntos("ana", criacao({ grupo: gid, gente: 5 })), "lista que não é texto");
  await passa(juntos("ana", criacao({ grupo: gid, gente: M.elenco("messitodosb") })), "completa");
});

test("desafios: ninguém publica maletas de outro, de outro grupo, amistosa, inventada ou já cheia", async () => {
  const { ana, bia, gid } = await turma(), { sala } = await ana.malas.criarSala(opcoes(gid)), meu = `chamadas/${gid}/bia`;
  const certa = { sala: L.chave(sala), em: AGORA };
  await recusa(por("bia", `chamadas/${gid}/ana`, certa), "em nome de outra pessoa");
  await recusa(por("bia", meu, certa), "com a sala de outra pessoa");
  await recusa(por("bia", meu, { sala: L.chave(novoId()), em: AGORA }), "sala inventada");
  await recusa(por("bia", meu, { sala: L.chave((await bia.malas.criarSala(opcoes())).sala), em: AGORA }), "amistoso");
  const outro = await bia.grupos.criarGrupo("Outra");
  await recusa(por("bia", meu, { sala: L.chave((await bia.malas.criarSala(opcoes(outro))).sala), em: AGORA }), "sala de outro grupo");
  await recusa(por("ana", `chamadas/${gid}/ana`, { sala, em: AGORA }), "maletas sem o _m");
  await bia.malas.entrarSala(sala);
  await recusa(por("ana", `chamadas/${gid}/ana`, certa), "sala já cheia");
});

test("antes do fim nem o grupo lê os segredos ou quem é quem; depois, só o grupo, e os códigos de jogador não", async () => {
  const { ana, bia, caio, davi, gid } = await turma(), { sala } = await ana.malas.criarSala(opcoes(gid));
  await bia.malas.entrarSala(sala);
  await jogarAte(sala, { a: ana, b: bia }, 24);
  for (const uid of ["ana", "bia", "caio", "davi"]) for (const c of ["donos", "segredos"]) await recusa(ler(uid, `malas/${sala}/${c}`), `${uid} ${c} antes do fim`);
  await passa(por("bia", `malas/${sala}/jogo/passos/24`, { n: 24, v: -1, por: "b", em: AGORA }), "última jogada");
  await passa(ler("caio", `malas/${sala}/donos`), "membro lê os donos");
  await passa(ler("caio", `malas/${sala}/segredos`), "membro lê os segredos");
  for (const uid of ["davi", null]) for (const c of ["donos", "segredos"]) await recusa(ler(uid, `malas/${sala}/${c}`), `${uid} ${c}`);
  await recusa(ler("caio", `malas/${sala}/ids`), "códigos de jogador");
  await recusa(ler("caio", `malas/${sala}`), "a sala inteira");
});

test("troféus: só partida acabada, do próprio grupo, por quem jogou, sem vencedor gravado", async () => {
  const { ana, bia, caio, davi, gid } = await turma();
  const inacabada = (await ana.malas.criarSala(opcoes(gid))).sala;
  await bia.malas.entrarSala(inacabada);
  await jogarAte(inacabada, { a: ana, b: bia }, 24);
  const inicio = async (s) => admin.ler(`malas/${s}/jogo/jogadores/b/em`);
  await recusa(por("ana", `trofeus/${gid}/${L.chave(inacabada)}`, { a: "ana", b: "bia", em: await inicio(inacabada) }), "partida inacabada");

  const amistoso = await partida(ana, bia);
  await recusa(por("ana", `trofeus/${gid}/${L.chave(amistoso)}`, { a: "ana", b: "bia", em: await inicio(amistoso) }), "amistoso");

  const sala = await partida(ana, bia, gid), chave = L.chave(sala), certo = { a: "ana", b: "bia", em: await inicio(sala) };
  await recusa(por("ana", `trofeus/${gid}/${chave}`, { ...certo, a: "bia", b: "ana" }), "lados trocados");
  await recusa(por("ana", `trofeus/${gid}/${chave}`, { ...certo, em: certo.em - 86400000 }), "outro dia");
  await recusa(por("ana", `trofeus/${gid}/${chave}`, { ...certo, v: "a" }), "gravar o vencedor");
  await recusa(por("caio", `trofeus/${gid}/${chave}`, certo), "partida de outras pessoas");
  await recusa(por("caio", `trofeus/${gid}/${chave}`, { ...certo, b: "caio" }), "se pôr no lugar de um dos dois");
  await recusa(por("davi", `trofeus/${gid}/${chave}`, certo), "de fora");
  await recusa(por("ana", `trofeus/${gid}/${sala}`, certo), "sem o _m, como se fosse sala comum");
  await recusa(por("ana", `trofeus/${gid}/${L.chave(novoId())}`, certo), "sala inventada");
  const outro = await ana.grupos.criarGrupo("Outra");
  await bia.grupos.entrar((await admin.ler(`grupos/${outro}`)).convite);
  await recusa(por("ana", `trofeus/${outro}/${chave}`, certo), "outro grupo");

  await Promise.all([ana.trofeus.registrar(gid, chave), bia.trofeus.registrar(gid, chave)]);
  await ana.trofeus.registrar(gid, chave);
  await recusa(pedir("DELETE", `trofeus/${gid}/${chave}`, { uid: "bia" }), "apagar a derrota");
  await recusa(por("bia", `malas/${sala}/jogo/passos/24`, { n: 24, v: -1, por: "b", em: AGORA }), "mudar a partida depois");

  // Quem não jogou refaz o mesmo vencedor que os dois.
  const jogo = (await ana.malas.ler(sala)).valor, v = L.julgar(sala, jogo, await admin.ler(`malas/${sala}/segredos`));
  const contas = await Promise.all([ana, bia, caio].map((p) => p.trofeus.abrir(gid, mes())));
  assert.deepEqual([...contas[0].pessoas], [...contas[2].pessoas]);
  assert.deepEqual([...contas[1].pessoas], [...contas[2].pessoas]);
  assert.deepEqual([contas[2].mudou.get(chave).a, contas[2].mudou.get(chave).b], [v === "a" ? 30 : 0, v === "b" ? 30 : 0]);
  await ana.grupos.apagar(gid);
  assert.equal(await admin.ler(`trofeus/${gid}`), null, "apagar o grupo leva os troféus");
});

test("revanche mantém o grupo e a lista, e o limite do dia soma os dois modos", async () => {
  const { ana, bia, gid } = await turma(), sala = await partida(ana, bia, gid);
  const nova = await bia.malas.pedirRevanche(sala, "b", { tema: "ramostodosb", disputa: "forca", grupo: gid });
  assert.deepEqual([nova.ok, nova.lado], [true, "a"]);
  const entrou = await ana.malas.pedirRevanche(sala, "a", { tema: "messitodosb", disputa: "forca", grupo: gid });
  assert.deepEqual([entrou.ok, entrou.sala, entrou.lado], [true, nova.sala, "b"]);
  const jogo = await admin.ler(`malas/${nova.sala}/jogo`);
  assert.deepEqual([jogo.grupo, jogo.gente], [gid, M.elenco("ramostodosb")]);
  await jogarAte(nova.sala, { a: bia, b: ana });
  await ana.trofeus.registrar(gid, L.chave(sala));
  await ana.trofeus.registrar(gid, L.chave(nova.sala));
  // Mais duas partidas registradas no mesmo dia: a quarta não conta.
  for (const s of [await partida(ana, bia, gid), await partida(bia, ana, gid)]) await bia.trofeus.registrar(gid, L.chave(s));
  const { mudou } = await ana.trofeus.abrir(gid, mes());
  assert.deepEqual([...mudou.values()].map((m) => m.vale), [true, true, true, false]);
});

test("o site publicado hoje continua valendo com as regras novas", async () => {
  const { ana, bia, gid } = await turma(), { sala } = await ana.malas.criarSala(opcoes());
  const jogo = await admin.ler(`malas/${sala}/jogo`);
  assert.deepEqual([jogo.grupo, jogo.gente], [undefined, undefined], "amistoso como hoje");
  assert.ok((await bia.malas.entrarSala(sala)).ok);
  await jogarAte(sala, { a: ana, b: bia });
  const comum = (await ana.vivo.criarSala({ grupo: gid })).sala;
  assert.equal((await ana.chamadas.publicar(gid, comum)).ok, true, "desafio comum como hoje");
});

test("assistir maletas: o terceiro do grupo acha a partida, vê o que os jogadores veem e ela sai da lista no fim", async () => {
  const { ana, bia, caio, gid } = await turma(), { sala } = await ana.malas.criarSala(opcoes(gid)), k = L.chave(sala);
  assert.equal((await ana.assistir.publicar(gid, k)).ok, false, "sem adversário não há o que assistir");
  assert.ok((await bia.malas.entrarSala(sala)).ok);
  assert.equal((await ana.assistir.publicar(gid, k)).ok, true);
  assert.equal((await bia.assistir.publicar(gid, k)).ok, true);
  assert.deepEqual(await caio.assistir.leitor(gid)(), [{ sala: k, nomes: ["ana", "bia"], rodada: 1, disputa: "forca", de: [{ uid: "ana" }, { uid: "bia" }], maletas: true }]);
  assert.deepEqual(await ana.assistir.leitor(gid)(), [], "quem joga não vê a própria");
  const olhar = A.plateiaDeMaletas({ banco: caio.banco, rede: caio.malas }, sala);
  assert.equal((await olhar()).feitas, 0);
  await jogarAte(sala, { a: ana, b: bia });
  const visto = await olhar(), jogo = (await bia.malas.ler(sala)).valor, seg = {};
  for (let n = 0; n < 25; n++) if (n % 5) seg[n] = await bia.malas.lerSegredos(sala, n);
  assert.deepEqual([visto.fim, visto.m], [true, L.montar(sala, jogo, seg, "a")]);
  assert.deepEqual(await caio.assistir.leitor(gid)(), [], "encerrada sai mesmo com o sinal lá");
  assert.equal((await ana.assistir.publicar(gid, k)).ok, false, "encerrada não se anuncia mais");
  assert.ok((await ana.assistir.retirar(gid)).ok && (await bia.assistir.retirar(gid)).ok);
  assert.equal(await admin.ler("assistir"), null);
});

test("assistir maletas: quem assiste não lê maleta fechada nem grava na partida", async () => {
  const { ana, bia, davi, gid } = await turma(), { sala } = await ana.malas.criarSala(opcoes(gid)), base = `malas/${sala}`, sinal = { sala: L.chave(sala), em: AGORA };
  await bia.malas.entrarSala(sala);
  await jogarAte(sala, { a: ana, b: bia }, 2);
  await passa(por("ana", `assistir/${gid}/ana`, sinal), "sinal de quem joga");
  await passa(ler("caio", `${base}/segredos/a/1`), "maleta já aberta");
  for (const quem of ["caio", "davi", null]) for (const c of ["segredos/a/3", "segredos/b/6", "segredos", "segredos/a", "donos", "donos/a", "ids", ""]) await recusa(ler(quem, `${base}/${c}`.replace(/\/$/, "")), `${quem} lê ${c}`);
  const antes = await admin.ler(base);
  for (const q of ["a", "b"]) {
    await recusa(por("caio", `${base}/jogo/passos/2`, { n: 2, v: 1, por: q, em: AGORA }), "jogar no lugar de alguém");
    await recusa(por("caio", `${base}/donos/${q}`, "caio"), "ocupar a vaga");
  }
  await recusa(por("caio", `assistir/${gid}/caio`, sinal), "sinal de quem não joga");
  await recusa(por("caio", `assistir/${gid}/ana`, sinal), "sinal em nome de quem joga");
  await recusa(por("davi", `assistir/${gid}/davi`, sinal), "sinal de fora");
  assert.deepEqual(await davi.assistir.leitor(gid)(), []);
  assert.deepEqual(await admin.ler(base), antes, "a partida continua igual");
});

test("assistir maletas: o sinal só vale para partida deste grupo, com o código certo", async () => {
  const { ana, bia, gid } = await turma(), meu = `assistir/${gid}/ana`;
  const jogando = async (grupo) => { const { sala } = await ana.malas.criarSala(opcoes(grupo)); assert.ok((await bia.malas.entrarSala(sala)).ok); return sala; };
  await recusa(por("ana", meu, { sala: L.chave(await jogando()), em: AGORA }), "amistoso");
  const outro = await ana.grupos.criarGrupo("Outra");
  await bia.grupos.entrar((await admin.ler(`grupos/${outro}`)).convite);
  await recusa(por("ana", meu, { sala: L.chave(await jogando(outro)), em: AGORA }), "partida de outro grupo");
  const sala = await jogando(gid);
  for (const [torto, porque] of [[sala, "sem dizer que é de maletas"], [`${sala}_m_m`, "marca repetida"], [`_m${sala}`, "marca no começo"], [L.chave(novoId()), "sala inventada"], ["_m", "só a marca"]]) await recusa(por("ana", meu, { sala: torto, em: AGORA }), porque);
  await recusa(por("ana", meu, { sala: L.chave(sala), em: Date.now() + 86400000 }), "hora no futuro");
  await passa(por("ana", meu, { sala: L.chave(sala), em: AGORA }), "o sinal certo");
  assert.ok((await ana.grupos.apagar(gid)) !== false);
  assert.equal(await admin.ler(`assistir/${gid}`), null, "apagar o grupo leva o sinal");
});
