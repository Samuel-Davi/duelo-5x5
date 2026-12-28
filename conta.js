// Conta opcional com Google. Do Google só fica o uid; nome no jogo e termos são escolhidos pela pessoa.
// Guardado no aparelho: conta = { uid, nome, jogador, termos }; dono = uid da última conta que entrou aqui.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const { novoId } = raiz.Rede || (no ? require("./rede.js") : {});
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});

  const TEXTOS = {
    bloqueado: "O navegador bloqueou a janela do Google. Toque no botão de novo.",
    fechado: "Você fechou a janela antes de terminar. Se quiser, tente de novo.",
    navegador: "Abra no Chrome ou no Safari para entrar.",
    // O SDK guarda a falha até recarregar: sem isso, "tente de novo" nunca funcionaria.
    rede: "Não deu certo agora. Confira a internet, recarregue a página e tente de novo.",
    outra: "Escolha a mesma conta Google com que você entrou.",
    grupo: "Você é dono de um grupo. Passe ou apague o grupo antes de apagar a conta.",
  };
  const MOTIVOS = {
    "auth/popup-blocked": "bloqueado", "auth/popup-closed-by-user": "fechado", "auth/cancelled-popup-request": "fechado", "auth/user-cancelled": "fechado",
    "auth/operation-not-supported-in-this-environment": "navegador", "auth/web-storage-unsupported": "navegador", "auth/user-mismatch": "outra",
  };
  // O erro original pode trazer e-mail ou token: só o motivo sai daqui.
  const erro = (motivo, x) => Object.assign(new Error(TEXTOS[motivo]), { motivo }, x);
  const traduzir = (e) => (e && e.motivo ? e : erro(MOTIVOS[e && e.code] || "rede"));

  // O Google recusa o login nas janelas internas de outros aplicativos.
  const DENTRO_DE_APP = /Instagram|FBAN|FBAV|FB_IAB|\bLine\/|Twitter|TikTok|musical_ly|Bytedance|Snapchat|Pinterest|LinkedInApp|; wv\)|(?:iPhone|iPad|iPod)(?!.*Safari\/)/i;
  // Guardados à parte quando outra pessoa entra no mesmo aparelho.
  const DA_PESSOA = ["eu", "historico", "duelos", "ultimoTime"];

  const valida = (c) => (c && typeof c.uid === "string" && typeof c.nome === "string" && R.ID.test(c.jogador) ? c : null);

  function criar({ config, carregar, banco, guardar, ler, aceitar, janela = raiz }) {
    const ligada = Boolean(config) && (janela.location || {}).protocol !== "file:";
    const ouvintes = new Set();
    let eu = ligada ? valida(ler("conta", null)) : null;
    let entrando = null, sdk = null;

    // Cópia: uma tela pode se redesenhar no aviso e registrar outro ouvinte.
    const avisar = () => { for (const f of [...ouvintes]) f(eu); };
    const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    function mudar(nova) {
      if (igual(eu, nova)) return;
      eu = nova;
      guardar("conta", nova);
      avisar();
    }
    const fichaDe = (uid, u) => valida({ uid, nome: R.limparNome(u.nome) || "Jogador", jogador: u.jogador, termos: (u.termos || {}).v || 0, ...(u.fechada === true ? { fechada: true } : {}) });

    // Carrega o SDK uma vez. Se falhar, a próxima chamada tenta de novo.
    function abrirSdk() {
      return (sdk ||= (async () => {
        const f = await carregar();
        if (!f.apps.length) f.initializeApp(config);
        const auth = f.auth();
        await new Promise((pronto) => auth.onAuthStateChanged((u) => {
          // A sessão acabou aqui ou em outra aba.
          if (!u && eu && !entrando) mudar(null);
          pronto();
        }));
        return { auth, provedor: () => { const p = new f.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return p; } };
      })().catch((e) => { sdk = null; throw e; }));
    }

    // null só para visitante. Com conta e sem token, dá erro: assim ninguém grava como visitante por engano.
    async function token(renovar) {
      const uid = entrando || (eu && eu.uid);
      if (!uid) return null;
      const { auth } = await abrirSdk();
      const u = auth.currentUser;
      if (!u || u.uid !== uid) throw erro("rede");
      return u.getIdToken(Boolean(renovar));
    }

    // Separa os dados de duas pessoas que usam o mesmo aparelho.
    function assumir(ficha) {
      const antes = ler("dono", null), meus = ler(`de:${ficha.uid}`, {});
      if (antes && antes !== ficha.uid) {
        guardar(`de:${antes}`, Object.fromEntries(DA_PESSOA.map((k) => [k, ler(k, null)])));
        for (const k of DA_PESSOA) guardar(k, meus[k] ?? null);
      } else if (!antes) {
        // Aparelho sem dono: o que foi jogado como visitante se soma ao que estava guardado.
        for (const k of ["historico", "duelos"]) if (meus[k]) guardar(k, [...meus[k], ...ler(k, [])]);
      }
      guardar(`de:${ficha.uid}`, null);
      guardar("dono", ficha.uid);
      guardar("eu", ficha.jogador);
      guardar("nome", ficha.nome);
      mudar(ficha);
    }

    async function entrarJa() {
      if (eu) return eu;
      if (!ligada || DENTRO_DE_APP.test((janela.navigator || {}).userAgent || "")) throw erro("navegador");
      let auth = null;
      try {
        const s = await abrirSdk();
        auth = s.auth;
        const { user } = await auth.signInWithPopup(s.provedor());
        const uid = entrando = user.uid;
        const r = await banco.ler(`usuarios/${uid}`);
        if (!r.ok) throw erro("rede");
        let dados = r.valor;
        if (!dados) {
          const sim = await aceitar();
          if (!sim) {
            // Sem aceite, nem o cadastro no Firebase fica.
            await user.delete().catch(() => auth.signOut());
            return null;
          }
          const deOutro = ler("dono", uid) !== uid, meu = ler("eu", null);
          dados = { nome: R.limparNome(sim.nome) || "Jogador", jogador: !deOutro && R.ID.test(meu) ? meu : novoId(), termos: { v: sim.v, em: AGORA } };
          if (!(await banco.gravar({ [`usuarios/${uid}`]: dados })).ok) throw erro("rede");
        }
        const ficha = fichaDe(uid, dados);
        if (!ficha) throw erro("rede");
        assumir(ficha);
        return eu;
      } catch (e) {
        if (auth && auth.currentUser) await auth.signOut().catch(() => {});
        throw traduzir(e);
      } finally { entrando = null; }
    }

    async function sair() {
      if (!eu) return;
      mudar(null);
      try { await (await abrirSdk()).auth.signOut(); } catch { /* sem internet: o jogo já esqueceu a conta */ }
    }

    async function apagar() {
      if (!eu) return false;
      const { uid } = eu;
      const lerTudo = async (caminhos) => {
        const r = await Promise.all(caminhos.map((c) => banco.ler(c)));
        if (r.some((x) => !x.ok)) throw erro("rede");
        return r.map((x) => x.valor || {});
      };
      try {
        const { auth, provedor } = await abrirSdk(), user = auth.currentUser;
        if (!user || user.uid !== uid) throw erro("rede");
        await user.reauthenticateWithPopup(provedor());
        const [grupos, dias, aceite] = await lerTudo([`meus_grupos/${uid}`, `diario/${uid}`, `pesquisa_aceite/${uid}`]);
        const dentro = Object.keys(grupos).filter((g) => grupos[g] === "dentro"), turmas = dentro.filter((g) => g !== "geral");
        const meus = (await lerTudo(turmas.map((g) => `grupos/${g}`))).map((x, i) => ({ gid: turmas[i], nome: x.nome, dono: x.dono })).filter((x) => x.dono === uid);
        if (meus.length) throw erro("grupo", { grupos: meus.map(({ gid, nome }) => ({ gid, nome })) });
        // Hoje entra sempre: outra aba pode ter começado o desafio agora.
        const jogados = new Set([...Object.keys(dias).map(Number), Math.floor((Date.now() - 10800000) / 86400000)]);
        const caminhos = [...["usuarios", "historico", "votos", "diario", "pesquisa_aceite", "comp", "compRanking", "fila", "vitrine", "torcida"].map((x) => `${x}/${uid}`), ...dentro.map((g) => `membros/${g}/${uid}`)];
        if (R.ID.test(aceite.pid)) caminhos.push(`pesquisa/${aceite.pid}`);
        // O sinal de plateia que ficou para trás: só quem é dono do código sabe qual é.
        const gids = Object.keys(grupos), plateias = await lerTudo(gids.map((g) => `plateia_chaves/${g}/${uid}`));
        // A torcida que esta pessoa mandou só é achada pelo mesmo registro: `j` é quem ela acompanhava.
        plateias.forEach((p, i) => { if (p.chave) caminhos.push(`plateia/${gids[i]}/${p.sala}/${p.chave}`); if (p.j) caminhos.push(`torcida/${p.j}/${uid}`); });
        for (const g of gids) {
          caminhos.push(`meus_grupos/${uid}/${g}`, `chamadas/${g}/${uid}`, `assistir/${g}/${uid}`, `plateia_chaves/${g}/${uid}`);
          for (const d of jogados) caminhos.push(`times/${g}/${d}/${uid}`, `placar/${g}/${Math.floor((d + 3) / 7)}/${uid}`);
        }
        // Um pedido só: ou some tudo, ou nada muda e a pessoa repete.
        if (!(await banco.gravar(Object.fromEntries(caminhos.map((c) => [c, null])))).ok) throw erro("rede");
        // Antes de user.delete(), que já avisa as telas.
        for (const k of [...DA_PESSOA, "dono", "nome", "comp", "compPendente", "compEu", "compRelogio", "compConf", "compArena"]) guardar(k, null);
        for (const k of ["dia", "vivoSala", "maletaSala", "placa"]) if ((ler(k, null) || {}).uid === uid) guardar(k, null);
        guardar("diaPendente", (ler("diaPendente", null) || []).filter((d) => d.uid !== uid));
        await user.delete();
      } catch (e) { throw traduzir(e); }
      mudar(null);
      return true;
    }

    async function renomear(nome) {
      const limpo = R.limparNome(nome);
      if (!eu || !limpo) return false;
      const { uid } = eu;
      if (!(await banco.gravar({ [`usuarios/${uid}/nome`]: limpo })).ok) return false;
      if (eu && eu.uid === uid) { guardar("nome", limpo); mudar({ ...eu, nome: limpo }); }
      return true;
    }

    // Novo aceite, quando os termos mudam.
    async function aceitarTermos(v) {
      if (!eu) return false;
      const { uid } = eu;
      if (!(await banco.gravar({ [`usuarios/${uid}/termos`]: { v, em: AGORA } })).ok) return false;
      if (eu && eu.uid === uid) mudar({ ...eu, termos: v });
      return true;
    }

    // Deixar ou não os grupos assistirem. `fechada` no banco é o que as regras conferem.
    async function fechar(sim) {
      if (!eu) return false;
      const { uid } = eu;
      if (!(await banco.gravar({ [`usuarios/${uid}/fechada`]: sim ? true : null })).ok) return false;
      if (eu && eu.uid === uid) {
        const { fechada, ...resto } = eu;
        mudar(sim ? { ...resto, fechada: true } : resto);
      }
      return true;
    }

    // Ao abrir a página com a conta guardada: confere se ela ainda existe e se o nome mudou.
    async function conferir() {
      if (!eu) return;
      const { uid } = eu, r = await banco.ler(`usuarios/${uid}`);
      if (!r.ok || !eu || eu.uid !== uid) return;
      const ficha = r.valor && fichaDe(uid, r.valor);
      if (!ficha) return sair();
      if (ficha.nome !== eu.nome) guardar("nome", ficha.nome);
      mudar(ficha);
    }

    if (ligada && janela.addEventListener) janela.addEventListener("storage", (e) => {
      if (e.key !== null && !String(e.key).endsWith(":conta")) return;
      const nova = valida(ler("conta", null));
      if (igual(eu, nova)) return;
      eu = nova;
      avisar();
    });
    // Espera quem chamou terminar de ligar banco e conta.
    if (eu) Promise.resolve().then(conferir).catch(() => {});

    const umaVez = (f) => { let emCurso = null; return () => (emCurso ||= f().finally(() => { emCurso = null; })); };
    return { ligada, atual: () => eu, entrar: umaVez(entrarJa), sair, apagar: umaVez(apagar), renomear, aceitarTermos, fechar, token, aoMudar: (f) => { ouvintes.add(f); return () => ouvintes.delete(f); } };
  }

  // Põe os dois arquivos do SDK na página, em ordem, só quando alguém for entrar.
  function carregarDe(pasta, janela = raiz) {
    const por = (arquivo) => new Promise((pronto, falhou) => {
      const s = janela.document.createElement("script");
      s.src = `${pasta}${arquivo}?v=13.5.1`;
      s.onload = pronto;
      s.onerror = () => { s.remove(); falhou(new Error("SDK não carregou")); };
      janela.document.head.append(s);
    });
    return async () => {
      if (!janela.firebase) await por("firebase-app-compat.js");
      if (!janela.firebase || !janela.firebase.auth) await por("firebase-auth-compat.js");
      return janela.firebase;
    };
  }

  const api = { criar, carregarDe, TEXTOS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Conta = api;
})(typeof window !== "undefined" ? window : globalThis);
