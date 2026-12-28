// Assistir qualquer partida e torcer, contra as regras de verdade: aviso em outros grupos, vitrine, plateia e torcida.
const test = require("node:test");
const assert = require("node:assert/strict");
const { BANCO, NS, token, pedir, admin } = require("./apoio.js");
const Banco = require("../banco.js"), Grupos = require("../grupos.js"), V = require("../vivo.js"), L = require("../maletas-vivo.js"), M = require("../maletas.js"), { novoId } = require("../rede.js");

const AGORA = { ".sv": "timestamp" };
const buscar = (u, o) => fetch(`${u}${u.includes("?") ? "&" : "?"}ns=${NS}`, o);
const por = (uid, caminho, corpo) => pedir("PUT", caminho, { uid, corpo });
const juntos = (uid, corpo) => pedir("PATCH", "", { uid, corpo });
const ler = (uid, caminho, consulta) => pedir("GET", caminho, { uid, consulta });
const tirar = (uid, caminho) => pedir("DELETE", caminho, { uid });
async function passa(p, nome) { const r = await p; assert.ok(r.ok, `devia passar: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); return r.valor; }
async function recusa(p, nome) { const r = await p; assert.equal(r.status, 401, `devia ser recusado: ${nome} ${r.status} ${JSON.stringify(r.valor)}`); }
const termos = (uid, v) => admin.por(`usuarios/${uid}/termos/v`, v);

async function pessoa(uid) {
  const jogador = novoId();
  await admin.por(`usuarios/${uid}`, { nome: uid, jogador, termos: { v: 7, em: 1 } });
  const banco = Banco.criar({ url: BANCO, buscar, token: async () => token(uid) }), quem = () => ({ uid, nome: uid, jogador });
  return { uid, jogador, banco, grupos: Grupos.criar(banco, quem), vivo: V.criar({ banco, pessoa: quem, url: BANCO }) };
}
// "Turma": ana, bia e caio. "Firma": ana e duda. "Só da Bia": bia e edu. Davi não está em nenhum grupo com eles.
async function turmas() {
  await admin.limpar();
  const [ana, bia, caio, duda, edu, davi] = await Promise.all(["ana", "bia", "caio", "duda", "edu", "davi"].map(pessoa));
  const criar = async (dono, nome, ...outros) => {
    const gid = await dono.grupos.criarGrupo(nome), { convite } = await admin.ler(`grupos/${gid}`);
    for (const p of outros) await p.grupos.entrar(convite);
    return gid;
  };
  const turma = await criar(ana, "Turma", bia, caio), firma = await criar(ana, "Firma", duda), daBia = await criar(bia, "Da Bia", edu);
  return { ana, bia, caio, duda, edu, davi, turma, firma, daBia };
}
// Ana x Bia numa sala da "Turma" (ou amistosa), correndo.
async function sala(t, grupo = t.turma) {
  const { sala: s } = await t.ana.vivo.criarSala(grupo ? { grupo } : {});
  assert.equal((await t.bia.vivo.entrarSala(s)).ok, true);
  assert.equal((await t.ana.vivo.iniciarRodada(s, 0)).ok, true);
  return s;
}
const aviso = (gid, uid, dados) => por(uid, `assistir/${gid}/${uid}`, { em: AGORA, ...dados });

// ---------- Vitrine ----------
const nomeada = (extra = {}) => ({ tipo: "nomes", criada: 1000, em: AGORA, nome: "ana", rival: { nome: "Zé Prancheta", robo: true, nivel: 61 }, disputa: "forca", comp: "vale", pacote: "BR", clube: false,
  rodadas: { 0: { s: "fla19", a: { v: "GOL", n: "Diego Alves" } }, 1: { s: "A-ATA", trocou: true, a: { m: "tempo" } }, 2: { s: "san00" } }, ...extra });
const deMaletas = (extra = {}) => ({ tipo: "maletas", criada: 1000, em: AGORA, nome: "ana", rival: { nome: "Computador", robo: true, nivel: "normal" }, disputa: "forca",
  tema: [...M.temas.keys()][0], primeiro: "a", rodadas: { 0: { vaga: 0, a: { 0: 2 }, b: { 0: 4 }, ok: { a: true, b: false } } }, maletas: { 0: { 2: { 0: "fla19", 1: "Diego Alves" } } }, ...extra });
const mostrar = (uid, cod, estado) => por(uid, `vitrine/${uid}`, { [cod]: estado });

test("vitrine: só o dono grava e lista; com o código, qualquer conta lê a partida", async () => {
  const { caio } = await turmas(), cod = novoId();
  await passa(mostrar("ana", cod, nomeada()), "jogo de nomes");
  await passa(mostrar("ana", cod, nomeada({ fim: "saiu" })), "saiu");
  await passa(mostrar("ana", cod, nomeada({ fim: "acabou", times: { a: { t: 1200, j: { 0: { v: "GOL", s: "fla19", n: "Diego Alves" } } }, b: { t: 9000, j: { 4: { v: "ATA", s: "san00", n: "Fulano de Tal (ATA)", x: 1 } } } } })), "fim com os times");
  await passa(mostrar("ana", cod, deMaletas()), "maletas");
  await passa(mostrar("ana", cod, deMaletas({ maletas: undefined, rodadas: undefined })), "maletas sem nada aberto");
  assert.equal((await passa(ler(caio.uid, `vitrine/ana/${cod}`), "conta com o código")).tipo, "maletas");
  await passa(ler("ana", "vitrine/ana"), "dono lista");
  await recusa(ler("caio", "vitrine/ana"), "outra conta lista");
  await recusa(ler(null, `vitrine/ana/${cod}`), "sem login");
  await recusa(ler("caio", "vitrine"), "listar todos");
  await recusa(por("caio", `vitrine/ana/${cod}`, nomeada()), "gravar na vitrine de outra pessoa");
  await recusa(tirar("caio", "vitrine/ana"), "apagar a de outra pessoa");
  await passa(tirar("ana", "vitrine/ana"), "o dono apaga");
});

test("vitrine: formato fechado", async () => {
  await turmas();
  const cod = novoId(), nao = (estado, nome) => recusa(mostrar("ana", cod, estado), nome);
  await nao(nomeada({ reserva: ["san00"] }), "reserva");
  await nao(nomeada({ ids: ["fla19"] }), "sorteios futuros");
  await nao(nomeada({ rival: { nome: "Zé", robo: true, time: [{ n: "Diego Alves" }] } }), "time do robô");
  await nao(nomeada({ rival: { nome: "Zé", robo: false } }), "robô tem de ser robô");
  await nao(nomeada({ rival: { nome: "Zé" } }), "sem robo");
  await nao(nomeada({ rival: { nome: "<b>", robo: true } }), "nome de rival torto");
  await nao(nomeada({ nome: "<img>" }), "nome torto");
  await nao(nomeada({ times: { a: { t: 1 }, b: { t: 1 } } }), "times sem fim");
  await nao(nomeada({ fim: "saiu", times: { a: { t: 1 }, b: { t: 1 } } }), "times de quem saiu");
  await nao(nomeada({ em: 5 }), "hora inventada");
  await nao(nomeada({ fim: "outro" }), "fim desconhecido");
  await nao(nomeada({ disputa: "sorte" }), "disputa desconhecida");
  await nao(nomeada({ rodadas: { 5: { s: "fla19" } } }), "sexta rodada");
  await nao(nomeada({ rodadas: { 0: { s: "um texto muito comprido" } } }), "sorteio comprido");
  await nao(nomeada({ rodadas: { 0: { s: "fla19", a: { v: "GOL", n: "x".repeat(41) } } } }), "resposta comprida");
  await nao(nomeada({ rodadas: { 0: { s: "fla19", digitando: "Die" } } }), "o que está sendo digitado");
  await nao(deMaletas({ maletas: { 0: { 5: { 0: "fla19", 1: "X" } } } }), "sexta maleta");
  await nao(deMaletas({ maletas: { 0: { 0: { 0: "fla19", 1: "X", 2: 90 } } } }), "campo a mais na maleta");
  await recusa(mostrar("ana", "curto", nomeada()), "código curto");
});

test("vitrine: o que o jogo monta de verdade passa em todos os passos", async () => {
  await turmas();
  const Vit = require("../vitrine.js"), R = require("../regras.js"), K = require("../competitivo.js");
  const passo = async (P, nome, fim) => passa(mostrar("ana", P.vitrine, { ...Vit.deNomes(P, { nome: "ana", fim }), em: AGORA }), `${nome} ${JSON.stringify(P.rival.time)}`);
  const jogar = async (P, rotulo) => {
    for (let r = 0; r < R.RODADAS; r++) {
      Object.assign(P, { rodada: r, atual: P.ids[r], fase: "girar" });
      await passo(P, `${rotulo} girando ${r}`);
      P.fase = "jogando";
      await passo(P, `${rotulo} jogando ${r}`);
      const s = R.sorteioDe(P.atual), livres = R.vagasLivres(P.time);
      const j = [...s.jogadores.values()].find((x) => x.vagas.some((v) => livres.includes(v)) && !P.time.some((y) => y.n === x.nome));
      P.fase = "resposta";
      const escolhido = r === 2 || !j ? null : { v: j.vagas.find((v) => livres.includes(v)), s: P.atual, n: j.nome };
      if (escolhido) P.time.push(escolhido);
      Vit.anotar(P, escolhido);
      await passo(P, `${rotulo} resposta ${r}`);
    }
    await passo(P, `${rotulo} saiu`, "saiu");
    await passo(P, `${rotulo} fim sem times`, "semTimes");
    await passo(P, `${rotulo} fim`, "acabou");
  };
  const base = (extra) => ({ vitrine: novoId(), criada: Date.now(), trocou: false, time: [], historico: [], tempo: 12345.6, passou: false, ...extra });
  for (const tipo of ["epoca", "clube", "letra"]) {
    for (let i = 0; i < 3; i++) {
      const nova = tipo === "letra" ? R.sortearLetras(Math.random, []) : R.sortear(i % 2 ? "EU" : "BR", Math.random, [], [], tipo === "clube");
      const rival = R.montarComputador(nova.ids, "dificil", Math.random, "alto");
      await jogar(base({ modo: "pc", nivel: "dificil", disputa: "alto", ids: nova.ids, reserva: nova.reserva, pacote: i % 2 ? "EU" : "BR", rival }), `${tipo} contra o computador`);
    }
  }
  for (let i = 0; i < 6; i++) {
    const p = K.partidaDe(`prova:${i}:${Math.random()}`, i * 300);
    await jogar(base({ modo: "comp", treino: i % 2 === 1, nivel: p.nivel, disputa: p.disputa, pacote: p.pacote, ids: p.ids, reserva: p.reserva, rival: p.rival }), `competitivo ${i}`);
  }
});

test("vitrine: as maletas de verdade passam em todas as jogadas, de qualquer tema", async () => {
  await turmas();
  const Vit = require("../vitrine.js"), temas = [...M.temas.keys()];
  const passo = (m, fim) => passa(mostrar("ana", m.vitrine, { ...Vit.deMaletas(m, { nome: "ana", fim }), em: AGORA }), m.tema);
  const m = { ...M.criar({ tema: temas[0], nivel: "dificil", disputa: "baixo" }), vitrine: novoId(), criada: Date.now(), aberta: true, reveladas: 0 };
  await passo(m);
  for (let fim = false; !fim;) {
    const { quem, acao } = M.vez(m), livre = () => [0, 1, 2, 3, 4].find((k) => ![...m.rodadas.at(-1).a, ...m.rodadas.at(-1).b].includes(k));
    if (acao === "mostrar" || acao === "fim") { m.reveladas = m.rodadas.length; fim = acao === "fim"; if (!fim) M.proxima(m); }
    else if (quem === "b") M.computador(m);
    else if (acao === "vaga") M.escolherVaga(m, "a", M.vagasQueFaltam(m)[0]);
    else if (acao === "abrir") M.abrir(m, "a", livre());
    else M.trocar(m, "a", livre());
    await passo(m);
  }
  await passo(m, "acabou");
  // Todos os nomes de todos os temas cabem nas regras.
  for (const tema of temas) await passo({ ...M.criar({ tema, nivel: "facil", disputa: "alto" }), vitrine: novoId(), criada: 1, aberta: true, reveladas: 1, rodadas: [{ vaga: 0, a: [1], b: [2], ok: { a: true, b: true } }] });
});

// ---------- Aviso ----------
test("aviso: entre duas pessoas vai a todos os grupos quando as duas aceitaram os termos novos", async () => {
  const t = await turmas(), s = await sala(t);
  await passa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "grupo da sala");
  await passa(aviso(t.firma, "ana", { sala: s, lado: "a" }), "outro grupo de Ana");
  await passa(aviso(t.daBia, "bia", { sala: s, lado: "b" }), "outro grupo de Bia");
  await recusa(aviso(t.firma, "ana", { sala: s, lado: "b" }), "lado de outra pessoa");
  await recusa(aviso(t.firma, "ana", { sala: s, lado: "c" }), "lado inventado");
  await recusa(aviso(t.firma, "duda", { sala: s }), "quem não joga");
  await termos("bia", 6);
  await recusa(aviso(t.firma, "ana", { sala: s, lado: "a" }), "adversário sem os termos novos");
  await passa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "no grupo da sala continua");
  await termos("ana", 5);
  await passa(aviso(t.turma, "ana", { sala: s }), "v=26: grupo da sala, sem lado");
  await recusa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "lado sem os termos novos");
});

test("aviso: partida amistosa vai aos grupos; sala sem começar ou terminada, não", async () => {
  const t = await turmas(), s = await sala(t, null);
  await passa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "amistosa");
  await passa(aviso(t.daBia, "bia", { sala: s, lado: "b" }), "amistosa da Bia");
  const parada = (await t.ana.vivo.criarSala({})).sala;
  await recusa(aviso(t.turma, "ana", { sala: parada, lado: "a" }), "esperando");
  await admin.por(`salas/${s}/vivo/estado`, "fim");
  await recusa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "terminada");
});

test("aviso: quem desligou a opção, de qualquer lado, não aparece para ninguém", async () => {
  const t = await turmas(), s = await sala(t);
  await passa(por("bia", "usuarios/bia/fechada", true), "Bia desliga");
  await recusa(aviso(t.turma, "bia", { sala: s, lado: "b" }), "quem desligou");
  await recusa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "adversário de quem desligou, mesmo no grupo da sala");
  await recusa(aviso(t.turma, "ana", { sala: s }), "v=26 também");
  await recusa(por("ana", "usuarios/bia/fechada", null), "ligar pelos outros");
  await recusa(por("bia", "usuarios/bia/fechada", false), "só existe true");
  await recusa(ler("ana", "usuarios/bia/fechada"), "ninguém lê a opção dos outros");
  await passa(tirar("bia", "usuarios/bia/fechada"), "liga de novo");
  await passa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "volta a aparecer");
});

test("aviso: o ranking geral nunca recebe", async () => {
  const t = await turmas(), s = await sala(t, null);
  await t.ana.grupos.entrarNoGeral();
  await t.bia.grupos.entrarNoGeral();
  await recusa(aviso("geral", "ana", { sala: s, lado: "a" }), "geral");
});

test("aviso de maletas entre pessoas: os mesmos limites", async () => {
  const t = await turmas(), rede = (p) => L.criar({ banco: p.banco, pessoa: () => ({ uid: p.uid, nome: p.uid, jogador: p.jogador }), vivo: p.vivo });
  const { sala: s } = await rede(t.ana).criarSala({ disputa: "forca", fama: "todos", tema: [...M.temas.keys()][0], grupo: t.turma });
  await recusa(aviso(t.turma, "ana", { sala: L.chave(s), lado: "a" }), "sem adversário");
  assert.equal((await rede(t.bia).entrarSala(s)).ok, true);
  await passa(aviso(t.turma, "ana", { sala: L.chave(s), lado: "a" }), "grupo da sala");
  await passa(aviso(t.firma, "ana", { sala: L.chave(s), lado: "a" }), "outro grupo");
  await passa(por("bia", "usuarios/bia/fechada", true), "Bia desliga");
  await recusa(aviso(t.firma, "ana", { sala: L.chave(s), lado: "a" }), "adversária desligou");
});

test("aviso de vitrine: precisa da própria vitrine aberta", async () => {
  const t = await turmas(), cod = novoId(), s = `${cod}_s`;
  await recusa(aviso(t.turma, "ana", { sala: s }), "sem vitrine");
  await passa(mostrar("ana", cod, nomeada()), "vitrine");
  await passa(aviso(t.turma, "ana", { sala: s }), "com vitrine");
  await passa(aviso(t.firma, "ana", { sala: s }), "em outro grupo");
  await recusa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "vitrine não tem lado");
  await recusa(aviso(t.turma, "bia", { sala: s }), "vitrine de outra pessoa");
  await recusa(aviso(t.turma, "davi", { sala: s }), "de fora do grupo");
  await termos("ana", 6);
  await recusa(aviso(t.turma, "ana", { sala: s }), "sem os termos novos");
  await termos("ana", 7);
  await passa(por("ana", "usuarios/ana/fechada", true), "desliga");
  await recusa(aviso(t.turma, "ana", { sala: s }), "opção desligada");
  await passa(tirar("ana", "usuarios/ana/fechada"), "liga");
  await passa(mostrar("ana", cod, nomeada({ fim: "saiu" })), "saiu");
  await recusa(aviso(t.turma, "ana", { sala: s }), "vitrine encerrada");
  // O primeiro aviso pode ir no mesmo pedido em que a vitrine nasce.
  const novo = novoId();
  await passa(juntos("ana", { [`vitrine/ana`]: { [novo]: nomeada() }, [`assistir/${t.turma}/ana`]: { sala: `${novo}_s`, em: AGORA } }), "tudo junto");
});

// ---------- Plateia de quem segue um jogador ----------
const seguir = (gid, sala, uid, j, chave = novoId()) => ({ [`plateia_chaves/${gid}/${uid}`]: { sala, chave, j }, [`plateia/${gid}/${sala}/${chave}`]: AGORA });

test("plateia: quem segue um jogador entra em partida amistosa e de vitrine do grupo", async () => {
  const t = await turmas(), s = await sala(t, null), cod = novoId(), v = `${cod}_s`;
  await recusa(juntos("caio", seguir(t.turma, s, "caio", "ana")), "antes do aviso");
  await passa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "aviso");
  await passa(juntos("caio", seguir(t.turma, s, "caio", "ana")), "amistosa");
  await recusa(juntos("davi", seguir(t.turma, s, "davi", "ana")), "de fora");
  await recusa(juntos("bia", seguir(t.turma, s, "bia", "ana")), "quem joga não é plateia");
  await recusa(juntos("ana", seguir(t.turma, s, "ana", "ana")), "seguir a si mesma");
  assert.equal(Object.keys(await passa(ler("ana", `plateia/${t.turma}/${s}`), "Ana lê")).length, 1);
  await passa(mostrar("duda", cod, nomeada({ nome: "duda" })), "vitrine");
  await passa(aviso(t.firma, "duda", { sala: v }), "aviso de vitrine");
  await passa(juntos("ana", seguir(t.firma, v, "ana", "duda")), "vitrine");
  await recusa(juntos("duda", seguir(t.firma, v, "duda", "duda")), "o próprio dono da vitrine");
  await passa(ler("duda", `plateia/${t.firma}/${v}`), "dono da vitrine lê pelo aviso");
  await recusa(ler("caio", `plateia/${t.turma}/${s}`), "quem assiste não lê");
  await recusa(ler("edu", `plateia/${t.firma}/${v}`), "outra pessoa não lê");
  await recusa(tirar("caio", `plateia/${t.firma}/${v}`), "nem apaga");
  await passa(mostrar("duda", cod, nomeada({ nome: "duda", fim: "saiu" })), "acaba");
  await recusa(juntos("caio", seguir(t.firma, v, "caio", "duda")), "caio não é da Firma");
  await passa(tirar("duda", `plateia/${t.firma}/${v}`), "dono limpa");
  await recusa(juntos("ana", seguir(t.firma, v, "ana", "duda")), "partida acabada");
});

// ---------- Torcida ----------
const torcida = (gid, sala, nome, r = "palmas") => ({ r, nome, g: gid, sala, em: AGORA });
// Ana joga uma partida amistosa avisada na Turma; Caio segue Ana.
async function seguindo() {
  const t = await turmas(), s = await sala(t, null);
  await passa(aviso(t.turma, "ana", { sala: s, lado: "a" }), "aviso de Ana");
  await passa(juntos("caio", seguir(t.turma, s, "caio", "ana")), "Caio segue");
  return { ...t, s };
}
const torcer = (de, para, dados) => por(de, `torcida/${para}/${de}`, dados);
const envelhecer = (para, de) => admin.por(`torcida/${para}/${de}/em`, Date.now() - 6000);

test("torcida: quem segue torce; só o jogador lê e apaga", async () => {
  const t = await seguindo(), certa = torcida(t.turma, t.s, "caio");
  await passa(torcer("caio", "ana", certa), "a certa");
  await recusa(torcer("caio", "ana", certa), "de novo em menos de 5 s");
  await envelhecer("ana", "caio");
  for (const r of ["vai", "golaco", "calma"]) { await passa(torcer("caio", "ana", { ...certa, r }), r); await envelhecer("ana", "caio"); }
  assert.equal((await passa(ler("ana", "torcida/ana"), "Ana lê")).caio.r, "calma");
  await recusa(ler("caio", "torcida/ana"), "quem torceu não lê a lista");
  await recusa(ler("caio", "torcida/ana/caio"), "nem a própria");
  await recusa(ler("bia", "torcida/ana"), "adversária não lê");
  await recusa(ler(null, "torcida/ana"), "visitante");
  await recusa(por("ana", "torcida/ana/caio", certa), "o jogador não altera");
  await recusa(por("ana", "torcida/ana", { caio: certa }), "nem a lista toda");
  await recusa(tirar("davi", "torcida/ana/caio"), "de fora não apaga");
  await passa(tirar("ana", "torcida/ana"), "o jogador apaga");
});

test("torcida: o que é recusado", async () => {
  const t = await seguindo(), certa = torcida(t.turma, t.s, "caio"), nao = (dados, nome, de = "caio", para = "ana") => recusa(torcer(de, para, dados), nome);
  await nao({ ...certa, r: "vaia" }, "reação fora das quatro");
  await nao({ ...certa, r: "Responde Pelé" }, "texto livre");
  await nao({ ...certa, texto: "Pelé" }, "campo a mais");
  await nao({ ...certa, nome: "Ana" }, "nome diferente do do grupo");
  await nao({ ...certa, em: Date.now() + 3600000 }, "hora inventada");
  await nao({ ...certa, sala: novoId() }, "outra sala");
  await nao({ ...certa, g: t.firma }, "grupo de que não faz parte");
  await nao(torcida("geral", t.s, "caio"), "geral");
  await nao(torcida(t.turma, t.s, "davi"), "de fora", "davi");
  await nao(certa, "em nome de outra pessoa", "bia");
  await nao(torcida(t.turma, t.s, "bia"), "sem seguir", "bia");
  await nao(torcida(t.turma, t.s, "ana"), "torcer por si", "ana");
  await nao(torcida(t.turma, t.s, "caio"), "para quem não está seguindo", "caio", "bia");
  await termos("ana", 6);
  await nao(certa, "jogador sem os termos novos");
  await termos("ana", 7);
  await termos("caio", 6);
  await nao(certa, "torcedor sem os termos novos");
  await termos("caio", 7);
  await passa(tirar("ana", `assistir/${t.turma}/ana`), "Ana sai do aviso");
  await nao(certa, "jogador sem aviso nesse grupo");
});

test("torcida: trocar de jogador leva junto a torcida do anterior", async () => {
  const t = await seguindo(), mapa = `plateia_chaves/${t.turma}/caio`, { chave } = await admin.ler(mapa);
  await passa(aviso(t.turma, "bia", { sala: t.s, lado: "b" }), "aviso de Bia");
  await passa(torcer("caio", "ana", torcida(t.turma, t.s, "caio")), "por Ana");
  await recusa(por("caio", mapa, { sala: t.s, chave, j: "bia" }), "trocar deixando a torcida");
  await recusa(juntos("caio", { [mapa]: null, [`plateia/${t.turma}/${t.s}/${chave}`]: null }), "sair deixando a torcida");
  await recusa(tirar("caio", "torcida/ana/caio"), "apagar a torcida continuando a seguir");
  await passa(juntos("caio", { [mapa]: { sala: t.s, chave, j: "bia" }, "torcida/ana/caio": null }), "trocar apagando");
  await passa(torcer("caio", "bia", torcida(t.turma, t.s, "caio")), "por Bia");
  await passa(juntos("caio", { [mapa]: null, [`plateia/${t.turma}/${t.s}/${chave}`]: null, "torcida/bia/caio": null }), "sair");
  assert.equal(await admin.ler("torcida"), null);
});

test("torcida: quem sai do grupo não torce mais", async () => {
  const t = await seguindo();
  await passa(torcer("caio", "ana", torcida(t.turma, t.s, "caio")), "antes");
  await t.caio.grupos.sair(t.turma);
  assert.equal(await admin.ler("torcida"), null, "a torcida que ele mandou saiu junto");
  await recusa(torcer("caio", "ana", torcida(t.turma, t.s, "caio")), "depois de sair");
});

// ---------- Fim da partida, apagar a conta ----------
test("fim: um pedido só retira o aviso, limpa a plateia e apaga a torcida recebida", async () => {
  const t = await seguindo();
  await passa(torcer("caio", "ana", torcida(t.turma, t.s, "caio")), "torcida");
  await passa(juntos("ana", { [`assistir/${t.turma}/ana`]: null, [`plateia/${t.turma}/${t.s}`]: null, "torcida/ana": null }), "limpeza");
  assert.equal(await admin.ler("torcida"), null);
  assert.equal(await admin.ler("plateia"), null);
  assert.equal(await admin.ler("assistir"), null);
});

test("apagar a conta: não sobra vitrine nem torcida, e a conta não sai antes delas", async () => {
  const t = await turmas(), cod = novoId();
  await passa(mostrar("ana", cod, nomeada()), "vitrine");
  const fora = ["historico", "votos", "diario", "meus_grupos", "pesquisa_aceite", "comp", "compRanking", "fila"];
  const zerar = async () => { for (const n of fora) await admin.por(`${n}/ana`, null); };
  await zerar();
  await recusa(tirar("ana", "usuarios/ana"), "com vitrine");
  await passa(tirar("ana", "vitrine/ana"), "vitrine");
  await admin.por("torcida/ana/caio", torcida(t.turma, "x".repeat(22), "caio"));
  await recusa(tirar("ana", "usuarios/ana"), "com torcida recebida");
  await passa(tirar("ana", "torcida/ana"), "torcida");
  await passa(tirar("ana", "usuarios/ana"), "conta");
});

test("apagar a conta: o pedido único leva a torcida mandada, exista ela ou não", async () => {
  // O mesmo pedido que conta.apagar monta com o registro da própria pessoa.
  const pedido = async (u) => {
    const { sala: s, chave } = await admin.ler(`plateia_chaves/${u.turma}/caio`);
    return { [`plateia/${u.turma}/${s}/${chave}`]: null, [`plateia_chaves/${u.turma}/caio`]: null, "torcida/ana/caio": null, "torcida/caio": null, "vitrine/caio": null };
  };
  await passa(juntos("caio", await pedido(await seguindo())), "sem torcida mandada");
  const u = await seguindo();
  await passa(torcer("caio", "ana", torcida(u.turma, u.s, "caio")), "torcida");
  await passa(juntos("caio", await pedido(u)), "com torcida mandada");
  assert.equal(await admin.ler("torcida"), null);
});
