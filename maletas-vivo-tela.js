// Telas das maletas ao vivo. A mesa é a de maletas-tela.js; as jogadas e o banco ficam em maletas-vivo.js.
(function (raiz) {
  "use strict";
  const R = raiz.Regras, M = raiz.Maletas, V = raiz.Vivo, L = raiz.MaletasVivo;

  // `aoVivo`: vivo-tela.js, dono da tela de criar sala, do desafio aberto no grupo e da contagem de troféus.
  function criar({ h, visitas, icone, som, entrada, escolha, aoVivo, mostrar, avisar, quandoSair, aCada, ler, guardar, telaInicio, telaDuelos, limparEndereco, compartilhar, linkDe, conta, banco, bancoUrl, botaoEntrar, aoTrocarConta, garantirTermos, vence, EXPLICACAO, anotar, mesaDeJogo, sinalDaPartida, linhaDeAssistir }) {
    const vivo = V.criar({ banco, pessoa: conta.atual, url: bancoUrl }), rede = L.criar({ banco, pessoa: conta.atual, vivo });
    const chamadas = raiz.Chamadas.criar({ banco, pessoa: conta.atual, agora: vivo.agoraServidor });
    const btn = (classe, texto, onclick) => h("button", { class: classe, type: "button", onclick }, texto);
    const irParaInicio = () => { limparEndereco(); telaInicio(); };
    const tela = (...x) => mostrar(h("div", { class: "tela sala" }, ...entrada(...x)));
    const linha = (i, texto) => h("li", null, icone(i), h("span", null, texto));
    const titulo = (jogo) => M.temas.get(jogo.tema).titulo, fama = (jogo) => M.temas.get(jogo.tema).fama, quais = (jogo) => M.FAMAS[fama(jogo)].texto;
    const SEM_REDE = "Sem conexão agora. Confira a internet e tente de novo.", SEM_TERMOS = "Para jogar ao vivo é preciso aceitar os termos atuais.";
    const quadro = (jogo, ...mais) => h("div", { class: "quadro-modo compacto" }, h("h2", null, titulo(jogo)), h("p", null, `É quem pode estar dentro das maletas. ${quais(jogo)}.`), ...mais);
    const detalhes = (jogo) => h("ul", { class: "modo-detalhes" },
      linha("trofeu", `${vence(jogo.disputa)}. ${EXPLICACAO[jogo.disputa]}`),
      linha("maleta", "Cinco maletas por rodada, todas da mesma posição"),
      linha("mudar", "Uma troca por rodada, depois que os dois abrirem"),
      linha("relogio", `${L.TEMPO.resto / 1000} segundos por jogada`),
      jogo.grupo ? linha("trofeu", "Vale troféus no grupo") : null,
      linhaDeAssistir((texto) => linha("grupo", texto), jogo.grupo));
    const textoConvite = (jogo) => `Duelo 5x5 ao vivo, no modo Maletas. Tema: ${titulo(jogo)}. ${quais(jogo)}. ${vence(jogo.disputa)}. Entra na sala para jogar comigo:`;
    const irParaSala = (sala, ...resto) => { history.replaceState(null, "", linkDe("m", sala)); naSala(sala, ...resto); };
    const RECARREGAR = "Os jogadores das maletas mudaram. Recarregue a página e tente de novo. Se continuar, peça outra sala.";

    function telaErro(tit, mensagem, repetir) {
      tela({ placa: "Ao vivo", titulo: tit, voltar: irParaInicio, rotulo: "Início" }, [h("p", { role: "alert" }, mensagem)],
        [repetir ? btn("acao grande", "Tentar de novo", repetir) : null, btn(`acao ${repetir ? "escura" : "grande"}`, "Voltar ao início", irParaInicio)]);
    }

    // ---------- Criar ----------
    function temaNovo(nivel) {
      const antes = ler("temas", []), recentes = Array.isArray(antes) ? antes : [], id = M.sortearTema(Math.random, recentes, nivel);
      guardar("temas", [M.temas.get(id).base, ...recentes].slice(0, 12));
      return id;
    }
    // A tela de criar é a mesma das outras partidas ao vivo (vivo-tela.js); daqui vêm o nível e o tema.
    const telaCriar = (opcoes) => aoVivo.telaCriar({ tipo: "maletas", ...opcoes, disputa: opcoes.disputa === "antigo" ? "velho" : opcoes.disputa });
    function formulario(pref) {
      let tema = null;
      const caixa = h("div");
      const sortear = () => {
        tema = temaNovo(pref.fama);
        caixa.replaceChildren(quadro({ tema }, h("button", { class: "leve", type: "button", onclick: sortear }, "Sortear outro tema")));
      };
      const niveis = escolha("Jogadores nas maletas", "vivo-fama", Object.fromEntries(Object.entries(M.FAMAS).map(([k, f]) => [k, f.rotulo])), pref.fama, (v) => { pref.fama = v; sortear(); });
      return {
        no: h("div", { class: "pilha" }, niveis, caixa),
        // Só sorteia quando as maletas aparecem: senão o tema contaria como já visto.
        mostrar() { if (!tema) sortear(); },
        criar: (grupo) => rede.criarSala({ tema, disputa: pref.disputa === "velho" ? "antigo" : pref.disputa, grupo }),
      };
    }

    // ---------- Abrir pelo link (#m=<sala>) ----------
    async function abrirSala(sala) {
      let aqui = true;
      tela({ placa: "Ao vivo", titulo: "Abrindo a sala", voltar: irParaInicio, rotulo: "Início" }, [h("p", { role: "status" }, "Carregando a sala...")]);
      quandoSair(() => { aqui = false; });
      const semRede = () => telaErro("Sem conexão", SEM_REDE, () => abrirSala(sala));
      const r = await rede.ler(sala);
      if (!aqui) return;
      if (!r.ok && r.tentarDepois) return semRede();
      const jogo = r.valor;
      const esquecer = () => { if ((ler("maletaSala", null) || {}).sala === sala) guardar("maletaSala", null); };
      if (!jogo) { esquecer(); return telaErro("Sala não encontrada", "Esta sala não existe ou o link veio incompleto."); }
      if (typeof jogo.tema === "string" && M.antigo(jogo.tema)) { esquecer(); return telaErro("Esta partida não abre mais", "As listas de jogadores das maletas foram refeitas depois dela. O resultado continua no seu retrospecto."); }
      if (!L.conhecida(jogo)) return telaErro("Recarregue o jogo", "Esta sala foi criada em uma versão mais nova do jogo. Recarregue a página e abra o link de novo.");
      const { a, b } = jogo.jogadores, eu = conta.atual(), retorno = h("p", { role: "status" });
      const convite = (pe, ...corpo) => tela({ placa: "Ao vivo", titulo: b ? `${a.nome} x ${b.nome}` : `${a.nome} chamou você para as maletas`, lados: [a.nome, b ? b.nome : "Você"], voltar: irParaInicio }, [quadro(jogo), detalhes(jogo), ...corpo], [retorno, pe]);
      if (!eu) {
        convite(conta.ligada ? botaoEntrar("acao grande", "Entrar com o Google", retorno) : null,
          h("p", null, !conta.ligada ? "Abra o jogo pelo site para jogar ao vivo." : b ? "Esta sala já tem dois jogadores. Se um deles for você, entre com o Google para voltar à partida." : "Entre com o Google para entrar na sala."));
        return aoTrocarConta((agora) => { if (agora) abrirSala(sala); });
      }
      const meu = await rede.identificarLado(sala);
      if (!aqui) return;
      if (!meu.ok) return semRede();
      if (meu.lado) return naSala(sala, meu.lado, jogo);
      if (b) return telaErro(L.acabou(jogo) ? "Esta partida já terminou" : "Sala cheia", L.acabou(jogo) ? `A partida entre ${a.nome} e ${b.nome} já acabou.` : "Esta sala já está cheia. Só cabem dois jogadores.");
      if (jogo.grupo) {
        const g = await banco.ler(`grupos/${jogo.grupo}/nome`);
        if (!aqui) return;
        if (!g.ok) return g.tentarDepois ? semRede() : telaErro("Esta sala vale troféus de um grupo", `Só quem é do grupo pode entrar. Peça o convite do grupo a ${a.nome} e depois abra este link de novo.`);
      }
      const entrar = btn("acao grande", "Entrar e jogar", async () => {
        entrar.disabled = true;
        retorno.textContent = "Entrando na sala...";
        const e = (await garantirTermos()) ? await rede.entrarSala(sala) : { ok: false, motivo: "termos" };
        if (!aqui) return;
        if (e.ok) return naSala(sala, "b");
        entrar.disabled = false;
        retorno.textContent = e.motivo === "termos" ? SEM_TERMOS : e.motivo === "rede" ? SEM_REDE : e.motivo === "versao" ? RECARREGAR : "Esta sala já ficou cheia.";
      });
      convite(entrar, h("p", null, "A partida começa assim que você entrar."));
      // Desenhar o convite encerrou a tela de espera; esta aqui é a que vale agora.
      aqui = true;
      quandoSair(() => { aqui = false; });
      entrar.focus({ preventScroll: true });
      aoTrocarConta(() => abrirSala(sala));
    }

    // ---------- Dentro da sala: espera, partida e resultado ----------
    function naSala(sala, lado, inicial = null, revancheDe = null) {
      const ele = lado === "a" ? "b" : "a", segredos = {}, buscando = new Set();
      const revendo = L.acabou(inicial) && ler("historico", []).some((e) => e.duelo === sala);
      const aviso = h("p", { class: "vivo-rede", role: "alert" }), relogio = h("p", { class: "tempo-maleta" });
      // `vistas`: quantas jogadas a tela já mostrou. `automatica`: a última que o jogo fez por mim, porque o tempo acabou. `livreEm`: até quando a última fica à vista. `seguir`: hora de sair das maletas abertas.
      let jogo = inicial, vista = null, mesa = null, vistas = 0, livreEm = 0, seguirEm = null, enviando = false, automatica = -1, repetirEm = 0, viva = true, mudandoTela = false, fase = "", acesa = null;
      // `aberta`: desafio aberto no grupo, renovado enquanto a sala está vazia. `contagem`: os troféus desta partida.
      let aberta = lado === "a" && !L.acabou(inicial) && ler("vivoAberta", null) === sala, chamado = null, contagem = null;
      const chamarGrupo = async () => {
        if (!aberta || document.hidden || !jogo || !jogo.grupo || jogo.jogadores.b) return;
        const r = await chamadas.publicar(jogo.grupo, L.chave(sala));
        if (viva && aberta && chamado) chamado(r);
      };
      const pararDeChamar = () => {
        if (!aberta) return;
        aberta = false;
        if (jogo && jogo.grupo) chamadas.retirar(jogo.grupo);
      };
      // Enquanto a partida corre com a tela à vista, os grupos de quem joga sabem que dá para assistir.
      const plateia = sinalDaPartida(L.chave(sala), lado);
      const avisarGrupo = () => plateia.olhar({ grupo: jogo.grupo, estado: L.acabou(jogo) ? "fim" : jogo.jogadores.b ? "jogando" : "esperando" }, !document.hidden);
      function contarTrofeus() {
        if (contagem || !jogo.grupo || !L.acabou(jogo)) return;
        contagem = aoVivo.contarTrofeus(jogo.grupo, L.chave(sala), lado, jogo.jogadores.b.em);
        // Sem rede, fica pendente e entra quando o jogo abrir de novo; o aviso aparece no resultado.
        contagem.catch(() => {});
      }
      const nome = () => jogo.jogadores[ele].nome;
      const agora = rede.agora;
      if (!L.acabou(inicial)) guardar("maletaSala", { sala, uid: conta.atual().uid, em: Date.now() });

      const sub = rede.acompanhar(sala, (novo) => { if (!viva || !novo) return; aviso.textContent = ""; jogo = novo; atualizar(); },
        (motivo) => { aviso.textContent = motivo === "cancel" ? "Conexão com a sala encerrada. Recarregue a página." : "Sem conexão com a sala. Tentando voltar..."; });
      const manterAcesa = async () => {
        if (document.hidden || !navigator.wakeLock) return;
        try { const t = await navigator.wakeLock.request("screen"); if (viva) acesa = t; else t.release(); } catch { /* o navegador recusou: segue sem */ }
      };
      const aoVoltar = () => { if (document.hidden) return; manterAcesa(); chamarGrupo(); sub.reconectar(); rede.acertarRelogio(sala, lado); };
      const aoReabrir = (ev) => { if (ev.persisted) aoVoltar(); }, aoFechar = () => sub.pausar(), semInternet = () => { aviso.textContent = "Sem internet. Tentando voltar..."; };
      document.addEventListener("visibilitychange", aoVoltar);
      for (const [nomeDo, f] of [["online", aoVoltar], ["offline", semInternet], ["pagehide", aoFechar], ["pageshow", aoReabrir]]) addEventListener(nomeDo, f);
      function encerrar() {
        if (mudandoTela || !viva) return;
        viva = false;
        sub.fechar();
        pararDeChamar();
        plateia.parar();
        if (acesa) acesa.release().catch(() => {});
        document.removeEventListener("visibilitychange", aoVoltar);
        for (const [nomeDo, f] of [["online", aoVoltar], ["offline", semInternet], ["pagehide", aoFechar], ["pageshow", aoReabrir]]) removeEventListener(nomeDo, f);
      }
      // Troca de tela dentro da mesma sala: `mostrar` avisa que a pessoa saiu, mas a conexão continua.
      function trocarTela(f) {
        mudandoTela = true;
        f();
        mudandoTela = false;
        plateia.colar(document.getElementById("mesa"));
        if (!aviso.isConnected) document.getElementById("mesa").prepend(aviso);
        quandoSair(encerrar);
        aCada(200, tique);
        if (aberta) aCada(raiz.Chamadas.SINAL, chamarGrupo);
      }
      function sair() {
        if (fase === "mesa" && !confirm("Sair da partida? O tempo continua correndo. Dá para voltar pela tela inicial.")) return;
        irParaInicio();
      }

      function espera() {
        const situacao = h("p", { class: "vivo-status", role: "status" }, aberta ? "Chamando o grupo..." : revancheDe ? `Esperando ${revancheDe} aceitar...` : "Esperando seu adversário entrar pelo link...");
        const outros = h("div"), direto = Boolean(revancheDe) || aberta;
        chamado = !aberta ? null : (r) => {
          const texto = r.ok ? "Esperando alguém do grupo aceitar..." : r.tentarDepois ? "Sem conexão agora. Tentando chamar o grupo de novo..." : "Não deu para chamar o grupo. Mande o convite pelo link.";
          if (situacao.textContent !== texto) situacao.textContent = texto;
        };
        trocarTela(() => {
          tela({ placa: vence(jogo.disputa), titulo: revancheDe ? "Revanche pedida" : aberta ? "Desafio aberto no grupo" : "Sala criada", lados: [jogo.jogadores.a.nome, null], voltar: sair, rotulo: "Sair" },
            [situacao, outros,
              aberta ? h("p", null, "Quem é do grupo vê seu desafio ao abrir o jogo, e o primeiro que aceitar joga. Deixe esta tela aberta: se você sair, o desafio some.") : null,
              revancheDe ? h("p", null, `O pedido aparece para ${revancheDe} na tela do resultado. Se a pessoa já saiu de lá, mande o link.`) : aberta ? null : h("p", null, "A partida começa assim que a pessoa entrar. Deixe esta tela aberta."),
              quadro(jogo), detalhes(jogo)],
            compartilhar(direto ? "Avisar com o link" : "Mandar o convite", textoConvite(jogo), () => linkDe("m", sala), direto ? "acao escura" : "acao grande"));
          // Se outra pessoa do grupo chamou antes, um dos dois precisa aceitar: só quem chamou depois vê o outro desafio.
          if (aberta) aoVivo.avisarDesafios(outros, { grupos: [{ gid: jogo.grupo, nome: "" }], antesDe: jogo.criada, titulo: "Também esperando no grupo", ms: 5000 });
        });
        document.querySelector(".tela.sala").classList.add("esperando");
        chamarGrupo();
        avisar(aberta ? "Desafio aberto no grupo. Esperando alguém aceitar." : revancheDe ? `Revanche pedida. Esperando ${revancheDe} aceitar.` : "Sala criada. Mande o convite para seu adversário entrar.");
      }

      // ---------- Partida ----------
      const montar = (ate) => L.montar(sala, jogo, segredos, lado, ate);
      async function buscarSegredos() {
        const passos = L.passosDe(jogo);
        const faltam = passos.map((_, n) => n).filter((n) => n % 5 && !segredos[n] && !buscando.has(n) && (passos[n].v >= 0 || n % 5 === 4));
        if (!faltam.length || agora() < repetirEm) return;
        await Promise.all(faltam.map(async (n) => {
          buscando.add(n);
          const s = await rede.lerSegredos(sala, n);
          buscando.delete(n);
          if (s) segredos[n] = s; else repetirEm = agora() + 1000;
        }));
        if (viva) atualizar();
      }
      function abrirMesa() {
        trocarTela(() => {
          mesa = mesaDeJogo({
            rival: nome(), vezDe: `de ${nome()}`, etiqueta: nome(), icone: "amigo", trocou: "Trocou", aviso, tempo: relogio,
            partida: () => vista,
            agir: (acao, k) => jogar(acao === "ficar" ? -1 : k, lado),
            vezDele() {},
            revelou() { seguirEm = agora() + 8000; plateia.fimDaRodada(); },
            proxima() { seguirEm = null; M.proxima(vista); },
            sair, terminar,
          });
        });
      }
      async function jogar(v, q) {
        const n = L.passosDe(jogo).length;
        if (enviando || n >= L.JOGADAS) return;
        enviando = true;
        mesa.travar(true);
        const r = await rede.jogar(sala, n, v, lado);
        enviando = false;
        if (!viva) return;
        if (!r.ok) {
          repetirEm = agora() + 1500;
          if (r.motivo === "rede") aviso.textContent = "Sem conexão agora. Toque de novo.";
        }
        // O aviso do banco costuma chegar antes; se não chegou, lê a sala.
        if (L.passosDe(jogo).length === n) {
          const lido = await rede.ler(sala);
          if (viva && lido.ok && L.passosDe(lido.valor).length > n) { jogo = lido.valor; atualizar(); }
          else if (viva && q === lado) mesa.travar(false);
        }
      }

      // Mostra as jogadas novas, uma de cada vez, para dar tempo de ver.
      function atualizar() {
        if (!viva || !jogo || fase === "fim") return;
        if (!jogo.jogadores.b) { if (fase !== "espera") { fase = "espera"; espera(); } return; }
        pararDeChamar();
        // Já na última jogada, sem esperar as maletas se abrirem: quem fechar a tela agora não perde os troféus.
        contarTrofeus();
        avisarGrupo();
        const total = L.passosDe(jogo).length;
        if (revendo) {
          if (montar(total)) { vista = montar(total); terminar(); } else buscarSegredos();
          return;
        }
        if (fase !== "mesa") {
          // Quem volta no meio da partida cai direto no ponto em que ela está.
          vista = montar(Math.max(0, total - 1));
          if (!vista) return buscarSegredos();
          if (fase === "espera") { som.apito(); if (navigator.vibrate) navigator.vibrate(200); }
          fase = "mesa";
          vistas = Math.max(0, total - 1);
          visitas.comecou();
          abrirMesa();
          if (vistas === total) mesa.passo();
        }
        if (vistas === total || agora() < livreEm) return;
        const n = vistas, m = montar(n + 1);
        if (!m) return buscarSegredos();
        // O rival já começou a rodada seguinte: antes de ir, a pessoa termina de ver as maletas abertas.
        if (seguirEm && n % 5 === 0) return;
        const { v, por } = L.passosDe(jogo)[n], q = L.quemJoga(jogo.primeiro, n), acao = L.ACOES[n % 5];
        vistas = n + 1;
        vista = m;
        // Jogada minha não segura a tela, a não ser a última: depois dela as maletas se abrem.
        livreEm = agora() + (q === lado && n % 5 < 4 ? 500 : 1500);
        mesa.jogou(q === lado ? "a" : "b", acao === "decidir" ? (v < 0 ? "ficar" : "trocar") : acao, v, por !== q || n === automatica);
      }

      function tique() {
        if (!viva || !jogo || fase === "fim") return;
        if (fase !== "mesa") return atualizar();
        avisarGrupo();
        const t = agora(), total = L.passosDe(jogo).length;
        if (seguirEm && t >= seguirEm) { if (total === L.JOGADAS) return terminar(); mesa.proxima(); }
        if (vistas < total) { relogio.textContent = ""; return atualizar(); }
        if (seguirEm) { relogio.textContent = `${total === L.JOGADAS ? "Duelos" : "Próxima rodada"} em ${Math.max(0, Math.ceil((seguirEm - t) / 1000))} s`; }
        if (total === L.JOGADAS) return;
        const minha = L.quemJoga(jogo.primeiro, total) === lado, tipo = L.tipoDa(total), passou = t - L.desdeQuando(jogo), resta = Math.max(0, Math.ceil((L.TEMPO[tipo] - passou) / 1000));
        if (!seguirEm) {
          relogio.textContent = minha ? `Você tem ${resta} s` : resta ? `${nome()} tem ${resta} s` : `${nome()} não respondeu. O jogo já vai escolher.`;
          relogio.classList.toggle("acabando", minha && resta <= 5);
        }
        // Passou do tempo: cada um joga por si; se o rival sumiu, este aparelho joga por ele.
        if (passou >= (minha ? L.TEMPO[tipo] : L.LIMITE[tipo] + 500) && !enviando && t >= repetirEm) {
          const m = montar(total);
          if (minha) automatica = total;
          if (m) jogar(L.jogadaQualquer(m, total), minha ? lado : ele); else buscarSegredos();
        }
      }

      async function terminar() {
        if (fase === "fim") return;
        fase = "fim";
        const m = montar(L.JOGADAS);
        const casca = (texto, pe) => trocarTela(() => tela({ placa: vence(jogo.disputa), titulo: "Fim de jogo", lados: [jogo.jogadores.a.nome, jogo.jogadores.b.nome], voltar: irParaInicio, rotulo: "Início" }, [h("p", { role: "status" }, texto)], pe));
        casca("Montando o resultado...", []);
        // Sem o código do rival a partida não entraria no retrospecto.
        const ids = await rede.lerIds(sala);
        if (!viva) return;
        if (!ids.ok && ids.tentarDepois) return casca("A partida está salva. Confira a internet e tente de novo.", [btn("acao grande", "Tentar de novo", () => { fase = ""; terminar(); })]);
        const eu = { nome: jogo.jogadores[lado].nome, time: M.time(m, "a"), tempo: 0 }, rival = { nome: nome(), time: M.time(m, "b"), tempo: 0, id: (ids.valor || {})[ele] };
        if ((ler("maletaSala", null) || {}).sala === sala) guardar("maletaSala", null);
        anotar({ duelo: sala, resposta: sala, papel: lado, eu, rival, disputa: jogo.disputa });
        limparEndereco();
        const grupo = jogo.grupo || null;
        if (!revendo) visitas.terminou("maletas");
        telaDuelos({ modo: "vivo", maletas: m, disputa: jogo.disputa, ids: [], eu, rival, acoes: () => [contagem && aoVivo.caixaTrofeus(grupo, contagem), areaRevanche(sala, lado, rival.nome, { disputa: jogo.disputa, fama: fama(jogo), grupo })] }, !revendo);
      }

      quandoSair(encerrar);
      rede.acertarRelogio(sala, lado);
      manterAcesa();
      if (jogo) atualizar();
      else trocarTela(() => tela({ placa: "Ao vivo", titulo: "Abrindo a sala", voltar: irParaInicio, rotulo: "Início" }, [h("p", { role: "status" }, "Carregando a sala...")]));
    }

    // Um botão só: pede a revanche, ou aceita a que o rival já pediu.
    function areaRevanche(sala, lado, nome, { disputa, fama: nivel, grupo }) {
      const retorno = h("p", { role: "status" }), nota = h("p", null, `Mesma disputa, tema novo. O pedido aparece para ${nome} nesta mesma tela.`);
      let aqui = true, quem = null;
      const pedir = btn("acao", "Pedir revanche", async () => {
        pedir.disabled = true;
        retorno.textContent = "Só um instante...";
        const r = (await garantirTermos()) ? await rede.pedirRevanche(sala, lado, { disputa, grupo, tema: temaNovo(nivel) }) : { ok: false, motivo: "termos" };
        if (!aqui) return;
        if (r.ok) return irParaSala(r.sala, r.lado, null, r.lado === "a" ? nome : null);
        pedir.disabled = false;
        retorno.textContent = r.motivo === "termos" ? SEM_TERMOS : r.motivo === "rede" ? SEM_REDE : r.motivo === "versao" ? RECARREGAR : "Não deu para abrir a revanche. Crie outra sala.";
      });
      const sub = rede.acompanhar(sala, (jogo) => {
        const por = jogo && jogo.revanche ? jogo.revanche.por : null;
        if (!aqui || por === quem) return;
        quem = por;
        pedir.textContent = por === lado ? "Voltar para a revanche" : `${nome} quer revanche. Jogar agora`;
        nota.hidden = true;
        if (por !== lado) avisar(`${nome} quer revanche.`);
      });
      quandoSair(() => { aqui = false; sub.fechar(); });
      return h("div", { class: "pilha" }, pedir, nota, retorno, btn("acao segunda", "Criar outra sala", () => telaCriar({ disputa, fama: nivel, grupo })));
    }

    // Atalho da tela inicial para a partida de onde a pessoa saiu.
    function voltarParaSala() {
      const eu = conta.atual(), sala = V.salaLembrada(ler("maletaSala", null), eu && eu.uid, Date.now());
      return sala ? btn("acao", "Voltar para as maletas ao vivo", () => { history.replaceState(null, "", linkDe("m", sala)); abrirSala(sala); }) : null;
    }
    // O retrospecto não guarda de que modo foi a partida: se a sala for de maletas, abre aqui e devolve true.
    async function abrirSeFor(sala) {
      const r = await rede.ler(sala);
      if (!r.ok || !r.valor) return false;
      history.replaceState(null, "", linkDe("m", sala));
      abrirSala(sala);
      return true;
    }
    // Para aceitar um desafio aberto no grupo (vivo-tela.js).
    const entrar = (sala) => rede.entrarSala(sala);
    const irParaDesafio = (sala) => irParaSala(sala, "b");
    return { telaCriar, formulario, entrar, irParaDesafio, irParaSala, abrirSala, abrirSeFor, voltarParaSala };
  }

  raiz.MaletasVivoTela = { criar };
})(window);
