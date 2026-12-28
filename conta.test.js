const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const C = require("./conta.js");
const { novoId } = require("./rede.js");

const CONFIG = { apiKey: "chave", authDomain: "x.test", projectId: "demo-duelo" };
const codigo = (c) => Object.assign(new Error(`Firebase: ana@exemplo.com (${c})`), { code: c });
const volta = () => new Promise((r) => setTimeout(r, 25));

// Aparelho (armazenamento), Google e banco falsos. O mesmo Google e o mesmo banco servem a vários aparelhos.
function mundo() {
  const nuvem = { usuarios: {}, contasGoogle: new Set() }, chamadas = [];
  const estado = { conta: "ana", erro: null, bancoFora: false, erroAoApagar: null, sdkFora: false };
  function aparelho({ local = {}, aceitar = async () => ({ nome: "Ana", v: 1 }), agente = "Mozilla/5.0 Chrome/140 Safari/537.36", config = CONFIG } = {}) {
    const ouvintes = {}, janela = { navigator: { userAgent: agente }, location: { protocol: "https:" }, addEventListener: (n, f) => { ouvintes[n] = f; } };
    const guardar = (k, v) => { if (v === null) delete local[k]; else local[k] = JSON.parse(JSON.stringify(v)); };
    const ler = (k, p) => local[k] ?? p;
    let mudou = [], logado = null;
    const usuario = (uid) => ({
      uid, email: "ana@exemplo.com", displayName: "Ana Sobrenome", photoURL: "foto",
      getIdToken: async (r) => { chamadas.push(`token:${Boolean(r)}`); return `t-${uid}`; },
      reauthenticateWithPopup: async () => { chamadas.push("reautenticar"); if (estado.erro) throw codigo(estado.erro); },
      delete: async () => { if (estado.erroAoApagar) throw codigo(estado.erroAoApagar); chamadas.push("apagarGoogle"); nuvem.contasGoogle.delete(uid); entrarComo(null); },
    });
    function entrarComo(u) { logado = u; auth.currentUser = u; for (const f of mudou) f(u); }
    const auth = {
      currentUser: null,
      onAuthStateChanged: (f) => { mudou.push(f); setTimeout(() => f(logado), 0); },
      signInWithPopup: async (p) => { chamadas.push("janela"); assert.deepEqual(p.escopos, []); if (estado.erro) throw codigo(estado.erro); nuvem.contasGoogle.add(estado.conta); entrarComo(usuario(estado.conta)); return { user: logado }; },
      signOut: async () => { chamadas.push("sair"); entrarComo(null); },
    };
    const sessao = (uid) => { logado = auth.currentUser = usuario(uid); };
    class GoogleAuthProvider { constructor() { this.escopos = []; } addScope(e) { this.escopos.push(e); } setCustomParameters() {} }
    const firebase = { apps: [], initializeApp(c) { assert.deepEqual(c, CONFIG); this.apps.push(1); }, auth: Object.assign(() => auth, { GoogleAuthProvider }) };
    const pediu = [];
    const banco = {
      pediu,
      async ler(c) {
        await conta.token(false); pediu.push(`ler ${c}`);
        if (estado.bancoFora) return { ok: false, tentarDepois: true };
        const [a, b, d] = c.split("/");
        return { ok: true, valor: ((nuvem[a] || {})[b] || {})[d] ?? (d ? null : (nuvem[a] || {})[b] ?? null) };
      },
      async gravar(mapa) {
        await conta.token(false); pediu.push(mapa);
        if (estado.bancoFora) return { ok: false, tentarDepois: true };
        for (const [c, v] of Object.entries(mapa)) { const [a, b, ...r] = c.split("/"); if (r.length) { if (v === null && nuvem[a] && nuvem[a][b]) delete nuvem[a][b][r.join("/")]; } else if (v === null) delete (nuvem[a] || {})[b]; else (nuvem[a] ||= {})[b] = v; }
        return { ok: true };
      },
    };
    const conta = C.criar({ config, carregar: async () => { chamadas.push("sdk"); if (estado.sdkFora) throw new Error("sem rede"); return firebase; }, banco, guardar, ler, aceitar: (...x) => { chamadas.push("aceite"); return aceitar(...x); }, janela });
    return { conta, local, banco, sessao, ouvintes, auth, entrarComo };
  }
  return { nuvem, estado, chamadas, aparelho };
}

test("sem projeto configurado ou por file://, não há contas e nada é carregado", async () => {
  const m = mundo(), { conta } = m.aparelho({ config: null, local: { conta: { uid: "ana", nome: "Ana", jogador: novoId(), termos: 1 } } });
  assert.equal(conta.ligada, false);
  assert.equal(conta.atual(), null);
  assert.equal(await conta.token(), null);
  await assert.rejects(conta.entrar(), { motivo: "navegador" });
  await conta.sair();
  assert.deepEqual(m.chamadas, []);
  assert.equal(C.criar({ config: CONFIG, janela: { location: { protocol: "file:" } }, ler: (k, p) => p }).ligada, false);
});
test("abrir a página sem ter entrado antes não carrega o Google", async () => {
  const m = mundo(), { conta } = m.aparelho();
  await volta();
  assert.equal(conta.ligada, true);
  assert.equal(await conta.token(), null);
  assert.deepEqual(m.chamadas, []);
});
test("primeira entrada: a conta só é gravada depois do aceite, com o código deste aparelho", async () => {
  const m = mundo(), eu = novoId();
  let antes;
  const a = m.aparelho({ local: { eu }, aceitar: async () => { antes = JSON.stringify(m.nuvem.usuarios) + JSON.stringify(a.local); return { nome: " <b>Aninha ", v: 3 }; } });
  const avisos = [];
  a.conta.aoMudar((x) => avisos.push(x));
  const r = await a.conta.entrar();
  assert.equal(antes, `{}${JSON.stringify({ eu })}`);
  assert.deepEqual(r, { uid: "ana", nome: "bAninha", jogador: eu, termos: 3 });
  assert.deepEqual(a.conta.atual(), r);
  assert.deepEqual(avisos, [r]);
  assert.deepEqual(m.nuvem.usuarios.ana, { nome: "bAninha", jogador: eu, termos: { v: 3, em: { ".sv": "timestamp" } } });
  // Nada do Google vai para o banco nem para o armazenamento do jogo.
  assert.doesNotMatch(JSON.stringify([m.nuvem.usuarios, a.local, a.banco.pediu]), /exemplo|Sobrenome|foto/);
});
test("cancelar o aceite sai, não grava nada e não deixa conta criada no Google Firebase", async () => {
  const m = mundo(), a = m.aparelho({ aceitar: async () => null });
  assert.equal(await a.conta.entrar(), null);
  assert.equal(a.conta.atual(), null);
  assert.deepEqual([m.nuvem.usuarios, m.nuvem.contasGoogle.size, a.local], [{}, 0, {}]);
  assert.equal(a.auth.currentUser, null);
  // Se apagar falhar, ao menos sai.
  m.estado.erroAoApagar = "auth/network-request-failed";
  assert.equal(await a.conta.entrar(), null);
  assert.equal(a.auth.currentUser, null);
});
test("uma tela que se redesenha no aviso e volta a ouvir não entra em repetição", async () => {
  const a = mundo().aparelho();
  let vezes = 0, parar;
  const tela = () => { vezes++; parar(); parar = a.conta.aoMudar(tela); };
  parar = a.conta.aoMudar(tela);
  await a.conta.entrar();
  assert.equal(vezes, 1);
});
test("outro celular adota o código da conta, sem novo aceite", async () => {
  const m = mundo(), eu = novoId();
  await m.aparelho({ local: { eu } }).conta.entrar();
  const b = m.aparelho({ local: { eu: novoId(), nome: "x" }, aceitar: () => assert.fail("já aceitou") });
  assert.equal((await b.conta.entrar()).jogador, eu);
  assert.deepEqual([b.local.eu, b.local.nome], [eu, "Ana"]);
});
test("duas pessoas no mesmo aparelho não misturam código nem histórico", async () => {
  const m = mundo(), eu = novoId(), a = m.aparelho({ local: { eu, historico: ["da Ana"], duelos: ["x"] } });
  await a.conta.entrar();
  assert.deepEqual(a.local.historico, ["da Ana"]);
  await a.conta.sair();
  assert.deepEqual(a.local.historico, ["da Ana"], "sair não apaga o que está no aparelho");
  m.estado.conta = "bia";
  const bia = await a.conta.entrar();
  assert.notEqual(bia.jogador, eu);
  assert.equal(a.local.eu, bia.jogador);
  assert.equal(a.local.historico, undefined);
  a.local.historico = ["da Bia"];
  await a.conta.sair();
  m.estado.conta = "ana";
  assert.equal((await a.conta.entrar()).jogador, eu);
  assert.deepEqual([a.local.historico, a.local.duelos], [["da Ana"], ["x"]]);
});
test("quem volta depois que outra pessoa apagou a conta dela recebe só o que é seu", async () => {
  const m = mundo(), eu = novoId(), a = m.aparelho({ local: { eu, historico: ["da Ana"], duelos: ["x"] } });
  await a.conta.entrar(); await a.conta.sair();
  m.estado.conta = "bia";
  await a.conta.entrar();
  Object.assign(a.local, { historico: ["da Bia"], duelos: ["da Bia"] });
  // Quem redesenha a tela no aviso já encontra tudo limpo.
  let noAviso;
  a.conta.aoMudar(() => { noAviso ??= JSON.stringify(a.local); });
  await a.conta.apagar();
  assert.doesNotMatch(noAviso, /da Bia/);
  assert.equal(a.local.nome, undefined);
  a.local.historico = ["de visitante"];
  m.estado.conta = "ana";
  assert.equal((await a.conta.entrar()).jogador, eu);
  assert.deepEqual([a.local.historico, a.local.duelos, a.local["de:ana"]], [["da Ana", "de visitante"], ["x"], undefined]);
});
test("cada erro do login vira um motivo com o texto certo, sem detalhe técnico", async () => {
  const casos = { "auth/popup-blocked": ["bloqueado", /bloqueou/], "auth/popup-closed-by-user": ["fechado", /fechou/], "auth/cancelled-popup-request": ["fechado", /fechou/], "auth/user-cancelled": ["fechado", /fechou/],
    "auth/operation-not-supported-in-this-environment": ["navegador", /Abra no Chrome ou no Safari para entrar/], "auth/web-storage-unsupported": ["navegador", /Chrome/], "auth/network-request-failed": ["rede", /internet/], "auth/internal-error": ["rede", /internet/], "outro": ["rede", /internet/] };
  for (const [c, [motivo, texto]] of Object.entries(casos)) {
    const m = mundo(), a = m.aparelho();
    m.estado.erro = c;
    await assert.rejects(a.conta.entrar(), (e) => { assert.equal(e.motivo, motivo, c); assert.match(e.message, texto); assert.doesNotMatch(e.message + e.stack, /auth\/|exemplo/); return true; });
    assert.equal(a.conta.atual(), null);
    m.estado.erro = null;
    assert.ok(await a.conta.entrar(), "o botão volta a funcionar");
  }
});
test("navegador dentro de aplicativo é avisado antes de abrir a janela", async () => {
  for (const agente of ["Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E Instagram 300.0", "Mozilla/5.0 (Linux; Android 14; wv) Chrome/140 Mobile Safari/537.36", "Mozilla/5.0 (iPhone) AppleWebKit/605 [FBAN/FBIOS;FBAV/400]", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"]) {
    const m = mundo();
    await assert.rejects(m.aparelho({ agente }).conta.entrar(), { motivo: "navegador" });
    assert.deepEqual(m.chamadas, []);
  }
  for (const agente of ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0"]) assert.ok(await mundo().aparelho({ agente }).conta.entrar(), agente);
});
test("SDK que não carregou é tentado de novo; banco fora do ar não deixa meia conta", async () => {
  const m = mundo(), a = m.aparelho();
  m.estado.sdkFora = true;
  await assert.rejects(a.conta.entrar(), { motivo: "rede" });
  m.estado.sdkFora = false; m.estado.bancoFora = true;
  await assert.rejects(a.conta.entrar(), { motivo: "rede" });
  assert.deepEqual([a.conta.atual(), a.auth.currentUser, a.local], [null, null, {}]);
  assert.ok(!m.chamadas.includes("aceite"), "sem saber se a conta existe, não pede aceite");
  m.estado.bancoFora = false;
  assert.ok(await a.conta.entrar());
});
test("dois toques no botão abrem uma janela só", async () => {
  const m = mundo(), a = m.aparelho();
  const [x, y] = await Promise.all([a.conta.entrar(), a.conta.entrar()]);
  assert.deepEqual(x, y);
  assert.equal(m.chamadas.filter((c) => c === "janela").length, 1);
});
test("deixar de ser assistido: grava no banco, fica na ficha e volta em outro aparelho", async () => {
  const m = mundo(), a = m.aparelho();
  assert.equal(await a.conta.fechar(true), false, "sem conta não grava");
  await a.conta.entrar();
  assert.equal(a.conta.atual().fechada, undefined);
  assert.equal(await a.conta.fechar(true), true);
  assert.deepEqual(a.banco.pediu.at(-1), { "usuarios/ana/fechada": true });
  assert.deepEqual([a.conta.atual().fechada, a.local.conta.fechada], [true, true]);
  assert.equal(await a.conta.fechar(false), true);
  assert.deepEqual(a.banco.pediu.at(-1), { "usuarios/ana/fechada": null });
  assert.equal("fechada" in a.conta.atual(), false);
  m.estado.bancoFora = true;
  assert.equal(await a.conta.fechar(true), false);
  assert.equal("fechada" in a.conta.atual(), false, "sem gravar, a ficha não muda");
  m.estado.bancoFora = false;
  m.nuvem.usuarios.ana.fechada = true;
  const b = m.aparelho({ local: { conta: a.local.conta } });
  b.sessao("ana");
  await volta();
  assert.equal(b.conta.atual().fechada, true);
});

test("quem já entrou volta logado, e a conta é conferida no banco", async () => {
  const m = mundo(), jogador = novoId(), local = { conta: { uid: "ana", nome: "Velho", jogador, termos: 1 } };
  m.nuvem.usuarios.ana = { nome: "Novo", jogador, termos: { v: 1, em: 5 } };
  const a = m.aparelho({ local });
  a.sessao("ana");
  assert.equal(a.conta.atual().nome, "Velho");
  const avisos = [];
  a.conta.aoMudar((x) => avisos.push(x && x.nome));
  await volta();
  assert.deepEqual([a.conta.atual().nome, avisos], ["Novo", ["Novo"]]);
  assert.equal(await a.conta.token(true), "t-ana");
});
test("sessão perdida ou conta apagada em outro aparelho: sai", async () => {
  for (const preparar of [(a) => a.entrarComo(null), (a) => a.sessao("ana")]) {
    const m = mundo(), a = m.aparelho({ local: { conta: { uid: "ana", nome: "Ana", jogador: novoId(), termos: 1 } } });
    preparar(a);
    await volta();
    assert.equal(a.conta.atual(), null);
    assert.equal(a.local.conta, undefined);
  }
});
test("sem internet ao abrir, continua logado e o token dá erro em vez de virar visitante", async () => {
  const m = mundo();
  m.estado.sdkFora = true;
  const a = m.aparelho({ local: { conta: { uid: "ana", nome: "Ana", jogador: novoId(), termos: 1 } } });
  await volta();
  assert.equal(a.conta.atual().uid, "ana");
  await assert.rejects(a.conta.token());
});
test("o token nunca é o de outra pessoa", async () => {
  const m = mundo(), jogador = novoId();
  m.nuvem.usuarios.ana = { nome: "Ana", jogador, termos: { v: 1 } };
  const a = m.aparelho({ local: { conta: { uid: "ana", nome: "Ana", jogador, termos: 1 } } });
  a.sessao("ana"); await volta();
  a.auth.currentUser = { uid: "bia", getIdToken: async () => "t-bia" };
  await assert.rejects(a.conta.token());
});
test("sair e entrar em uma aba aparecem na outra", async () => {
  const m = mundo(), a = m.aparelho(), b = m.aparelho({ local: a.local });
  const avisos = [];
  b.conta.aoMudar((x) => avisos.push(x && x.uid));
  await a.conta.entrar(); b.sessao("ana"); b.ouvintes.storage({ key: "duelo5x5:conta" });
  b.ouvintes.storage({ key: "duelo5x5:nome" });
  assert.equal(b.conta.atual().uid, "ana");
  await a.conta.sair(); b.ouvintes.storage({ key: "duelo5x5:conta" });
  assert.equal(b.conta.atual(), null);
  assert.deepEqual(avisos, ["ana", null]);
});
test("quem para de ouvir não é mais avisado", async () => {
  const m = mundo(), a = m.aparelho();
  a.conta.aoMudar(() => assert.fail("não devia avisar"))();
  await a.conta.entrar();
});

// ---------- Apagar ----------
const HOJE = Math.floor((Date.now() - 10800000) / 86400000);
async function comTudo() {
  const comp = { uid: "ana", n: 1 };
  const m = mundo(), a = m.aparelho({ local: { historico: ["x"], comp, compPendente: comp, compEu: { uid: "ana", t: 30 }, compConf: { ana: {} }, compArena: { ana: 400 } } });
  await a.conta.entrar();
  Object.assign(m.nuvem, { meus_grupos: { ana: { geral: "saiu", ["g".repeat(22)]: "dentro" } }, grupos: { ["g".repeat(22)]: { nome: "Turma", dono: "bia" } }, diario: { ana: { 20811: 1, 20812: 1, 20815: 1 } }, pesquisa_aceite: { ana: { pid: "p".repeat(22), v: 1 } }, plateia_chaves: { ["g".repeat(22)]: { ana: { sala: "s".repeat(22), chave: "k".repeat(22), j: "bia" } } } });
  return { m, a, g: "g".repeat(22) };
}
test("apagar pede o login de novo, apaga todos os caminhos em um pedido e depois a conta", async () => {
  const { m, a, g } = await comTudo();
  assert.equal(await a.conta.apagar(), true);
  const mapas = a.banco.pediu.filter((x) => typeof x === "object").slice(1);
  assert.equal(mapas.length, 1);
  assert.ok(Object.values(mapas[0]).every((v) => v === null));
  const c = Object.keys(mapas[0]);
  for (const x of ["comp/ana", "compRanking/ana", "fila/ana", "usuarios/ana", "historico/ana", "votos/ana", "diario/ana", "pesquisa_aceite/ana", `pesquisa/${"p".repeat(22)}`, `membros/${g}/ana`, `meus_grupos/ana/${g}`, "meus_grupos/ana/geral", `chamadas/${g}/ana`, `assistir/${g}/ana`, `plateia_chaves/${g}/ana`, `plateia/${g}/${"s".repeat(22)}/${"k".repeat(22)}`,
    ...[g, "geral"].flatMap((q) => [`placar/${q}/2973/ana`, `placar/${q}/2974/ana`, `times/${q}/20811/ana`, `times/${q}/20815/ana`, `times/${q}/${HOJE}/ana`])]) assert.ok(c.includes(x), x);
  // A vitrine, a torcida recebida e a que a pessoa mandou para quem acompanhava.
  for (const x of ["vitrine/ana", "torcida/ana", "torcida/bia/ana"]) assert.ok(c.includes(x), x);
  const ordem = m.chamadas.filter((x) => ["reautenticar", "apagarGoogle"].includes(x));
  assert.deepEqual(ordem, ["reautenticar", "apagarGoogle"]);
  assert.equal(a.conta.atual(), null);
  for (const k of ["conta", "eu", "historico", "dono", "comp", "compPendente", "compEu", "compConf", "compArena"]) assert.equal(a.local[k], undefined, k);
});
test("dono de grupo é avisado antes de perder qualquer coisa", async () => {
  const { m, a, g } = await comTudo();
  m.nuvem.grupos[g].dono = "ana";
  await assert.rejects(a.conta.apagar(), (e) => { assert.equal(e.motivo, "grupo"); assert.deepEqual(e.grupos, [{ gid: g, nome: "Turma" }]); return true; });
  assert.ok(m.nuvem.usuarios.ana && a.conta.atual() && m.nuvem.contasGoogle.has("ana"));
});
test("falha no meio de apagar: a conta continua e dá para repetir", async () => {
  const { m, a } = await comTudo();
  m.estado.erro = "auth/popup-closed-by-user";
  await assert.rejects(a.conta.apagar(), { motivo: "fechado" });
  m.estado.erro = "auth/user-mismatch";
  await assert.rejects(a.conta.apagar(), { motivo: "outra" });
  m.estado.erro = null; m.estado.bancoFora = true;
  await assert.rejects(a.conta.apagar(), { motivo: "rede" });
  assert.ok(m.nuvem.usuarios.ana && a.conta.atual());
  m.estado.bancoFora = false; m.estado.erroAoApagar = "auth/network-request-failed";
  await assert.rejects(a.conta.apagar(), { motivo: "rede" });
  assert.ok(a.conta.atual(), "ainda dá para repetir");
  m.estado.erroAoApagar = null;
  assert.equal(await a.conta.apagar(), true);
  assert.equal(m.nuvem.contasGoogle.size, 0);
});
test("entrar durante a exclusão não devolve o resultado da exclusão", async () => {
  const { a } = await comTudo(), ficha = a.conta.atual();
  const [x, y] = await Promise.all([a.conta.apagar(), a.conta.entrar()]);
  assert.deepEqual([x, y], [true, ficha]);
});

// ---------- Arquivos do Google ----------
test("vendor é cópia exata da versão anotada e entrega o que a conta usa", () => {
  const pasta = path.join(__dirname, "vendor"), leia = fs.readFileSync(path.join(pasta, "LEIA.md"), "utf8");
  const janela = { console, setTimeout, clearTimeout, TextEncoder, TextDecoder, URL, fetch() {}, Headers, navigator: { userAgent: "x" }, addEventListener() {}, atob, btoa };
  janela.self = janela.window = janela;
  const contexto = vm.createContext(janela);
  for (const f of ["firebase-app-compat.js", "firebase-auth-compat.js"]) {
    const c = fs.readFileSync(path.join(pasta, f));
    assert.ok(leia.includes(require("node:crypto").createHash("sha256").update(c).digest("hex")), f);
    vm.runInContext(c.toString(), contexto);
  }
  assert.equal(janela.firebase.SDK_VERSION, "13.5.1");
  for (const f of ["signInWithPopup", "signOut", "onAuthStateChanged"]) assert.equal(typeof janela.firebase.auth.Auth.prototype[f], "function", f);
  assert.equal(typeof new janela.firebase.auth.GoogleAuthProvider().setCustomParameters, "function");
});
test("carregarDe põe os dois arquivos na ordem e tira o que falhou", async () => {
  const postos = [], janela = {};
  let falhar = true;
  janela.document = { createElement: () => ({ remove() { postos.splice(postos.indexOf(this), 1); } }), head: { append(s) { postos.push(s); setTimeout(() => (falhar ? s.onerror() : (postos.length === 2 && (janela.firebase = { auth: 1 }), s.onload())), 0); } } };
  const carregar = C.carregarDe("vendor/", janela);
  await assert.rejects(carregar());
  assert.equal(postos.length, 0);
  falhar = false;
  assert.equal(await carregar(), janela.firebase);
  assert.deepEqual(postos.map((s) => s.src.split("?")[0]), ["vendor/firebase-app-compat.js", "vendor/firebase-auth-compat.js"]);
  await carregar();
  assert.equal(postos.length, 2, "não carrega de novo");
});
