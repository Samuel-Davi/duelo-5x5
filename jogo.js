// Telas do Duelo 5x5. As regras ficam em regras.js e a base em dados.js.
(function () {
  "use strict";
  const R = window.Regras, M = window.Maletas, C = window.Confronto, Quadra = window.Quadra, Imagem = window.Imagem, Camisa = window.Camisa, Cena = window.Cena, icone = window.Cena.icone;
  const { novoId, lerResposta, lerRevanche, chaveDe } = window.Rede;
  const mesa = document.getElementById("mesa"), barra = document.getElementById("menu"), raizDaPagina = document.documentElement;
  const avisar = (t) => { document.getElementById("aviso").textContent = t; };
  const calmo = matchMedia("(prefers-reduced-motion: reduce)");
  const VAGA = { GOL: "Goleiro", DEF: "Defensor", MEI: "Meia", ATA: "Atacante" };
  const CAMISA = [1, 3, 8, 10, 9];
  // O que cada sorteio traz. A partida de maletas ao vivo tem telas próprias (maletas-vivo-tela.js).
  const DE_CLUBE = { epoca: "Clube e época", clube: "Só o clube" };
  const AO_VIVO = { ...DE_CLUBE, letra: "Letra inicial" };
  const TIPOS = { ...AO_VIVO, maletas: "Maletas" };
  const SOBRE_O_TIPO = {
    epoca: "Lembre quem jogou no clube naqueles anos.",
    clube: "Vale jogador de qualquer época do clube.",
    letra: "Vem uma letra e uma posição. Vale jogador de qualquer clube.",
    maletas: "Cada um abre uma maleta por posição e fica com quem estiver dentro. Vale contra o computador ou ao vivo, com troféus no grupo.",
  };
  const CONTRA_DE = { epoca: ["vivo", "amigo", "pc"], clube: ["vivo", "amigo", "pc"], letra: ["vivo", "amigo", "pc"], maletas: ["vivo", "pc"] };
  const PACOTES = { BR: "Brasileirão", EU: "Gigantes da Europa" };
  const NIVEIS = { facil: "Fácil", normal: "Normal", dificil: "Difícil" };
  // O que decide os duelos (Regras.DISPUTAS).
  const DISPUTAS = { forca: "Forte", alto: "Alto", baixo: "Baixo", velho: "Velho" };
  const EXPLICACAO = {
    forca: "Vale a nota do jogador. Craque pontua mais.",
    alto: "Vale só a altura. A nota do jogador não conta.",
    baixo: "Vale só a altura, e ganha o menor. A nota não conta.",
    velho: "Vale a idade no último ano da época. A nota não conta.",
    antigo: "Vale o ano de nascimento, e ganha quem nasceu antes. A nota não conta.",
  };
  const MEDIDA = { forca: "força somada", alto: "média de altura", baixo: "média de altura", velho: "média de idade", antigo: "média do ano de nascimento" };
  const outra = (d) => R.disputaDe(d) !== "forca";
  const mais = (d) => `mais ${(DISPUTAS[R.disputaDe(d)] || DISPUTAS.velho).toLowerCase()}`;
  const vence = (d) => `Vence o time ${mais(d)}`;

  // ---------- Ferramentas ----------
  function h(tag, props, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "class") e.className = v;
      else if (k === "style") for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
      else if (k === "value") e.value = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false));
    return e;
  }
  const guardar = (k, v) => { try { v === null ? localStorage.removeItem("duelo5x5:" + k) : localStorage.setItem("duelo5x5:" + k, JSON.stringify(v)); } catch { /* sem armazenamento, o jogo segue */ } };
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem("duelo5x5:" + k)) ?? padrao; } catch { return padrao; } };
  const buscar = (u, o) => fetch(u, o);
  const soNestePC = () => location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  // Contagem anônima de visitas (medida.js). Vem antes de tudo o que guarda algo no aparelho, para saber quem é novo. O banco dela não leva o login.
  const visitas = window.Medida.criar({ banco: window.Banco.criar({ url: window.DUELO_BANCO, buscar }), ler, guardar, hash: location.hash, conta: !soNestePC() && !navigator.webdriver, temRede: () => navigator.onLine !== false,
    chaves: () => { try { return Object.keys(localStorage); } catch { return []; } } });
  // Robô de busca não toca na tela.
  for (const toque of ["pointerdown", "keydown", "click"]) document.addEventListener(toque, visitas.visita, { capture: true, passive: true });
  const som = window.Som.criar({ ler, guardar });
  // Todo botão responde ao toque, em qualquer tela.
  document.addEventListener("click", (e) => { if (e.target.closest("button, summary, .escolha input")) som.toque(); }, true);

  const rede = window.Rede.criar({ banco: window.DUELO_BANCO, bancoAntigo: window.DUELO_BANCO_ANTIGO, guardar, ler, buscar });
  // Banco e conta dependem um do outro: o banco só pede o token quando a conta já existe.
  const banco = window.Banco.criar({ url: window.DUELO_BANCO, buscar, token: async (renovar) => conta.token(renovar) });
  const conta = window.Conta.criar({ config: window.DUELO_FIREBASE, carregar: window.Conta.carregarDe("vendor/"), banco, guardar, ler, aceitar: pedirAceite });

  // As camisas do próprio jogo: de quem está aqui e de quem vem de fora.
  const CASA = { clube: "", cores: ["#0b3d2c", "#b9e2b4", "#b9e2b4"] }, VISITA = { clube: "", cores: ["#e2f5df", "#0b3d2c", "#0b3d2c"] };

  let timers = [], aoSair = [], repintar = null;
  const depois = (ms, f) => { timers.push(setTimeout(f, ms)); };
  const aCada = (ms, f) => { timers.push(setInterval(f, ms)); };
  function mostrar(...filhos) {
    for (const t of timers) { clearTimeout(t); clearInterval(t); }
    timers = [];
    for (const f of aoSair) f();
    aoSair = [];
    repintar = null;
    // Tela de jogo (telas.css) ocupa a página toda; as outras ficam no papel, com margem.
    raizDaPagina.classList.toggle("em-jogo", filhos.some((f) => f && f.classList && f.classList.contains("tela")));
    raizDaPagina.classList.remove("com-menu");
    barra.hidden = true;
    mesa.replaceChildren(...filhos);
    scrollTo(0, 0);
  }
  // Barra de baixo. Chamar depois de `mostrar`; `atual` marca onde a pessoa está.
  function menu(atual) {
    const itens = { jogar: ["bola", "Jogar", telaInicio], competir: ["trofeu", "Competir", () => compTela.telaCompetir()], grupos: ["grupo", "Grupos", () => turma.telaGrupos()], retrospecto: ["placar", "Retrospecto", telaRetrospecto] };
    barra.replaceChildren(...Object.entries(itens).map(([k, [i, texto, abrir]]) => h("button", { type: "button", "aria-current": k === atual ? "page" : null, onclick: () => { limparEndereco(); abrir(); } }, icone(i), h("span", null, texto))));
    barra.hidden = false;
    raizDaPagina.classList.add("com-menu");
  }
  const quadrado = (nome, rotulo, fazer) => h("button", { class: "quadrado", type: "button", "aria-label": rotulo, onclick: fazer }, icone(nome));
  function botaoDeSom() {
    const b = quadrado("som", "Som", () => { som.mudar(); pintar(); });
    const pintar = () => { b.setAttribute("aria-pressed", String(som.ligado())); b.replaceChildren(icone(som.ligado() ? "som" : "mudo")); };
    pintar();
    return b;
  }

  // Cabeçalho das telas de jogo. Sem `voltar`, é uma tela da barra de baixo.
  const cabeca = (titulo, voltar, rotulo = "Início", ...canto) => h("header", { class: "topo-jogo" }, voltar && rotulo !== "Sair" ? quadrado("voltar", rotulo, voltar) : null,
    typeof titulo === "string" ? h("h1", null, titulo) : titulo, ...canto, voltar && rotulo === "Sair" ? quadrado("fechar", rotulo, voltar) : null);
  // Tela de leitura e de escolhas: fundo escuro, com o conteúdo em blocos.
  const pagina = (cabecalho, ...corpo) => h("div", { class: "tela sala" }, cabecalho, h("div", { class: "corpo" }, ...corpo));
  // Os dois lados de um confronto, em pé na quadra. Sem nome, a vaga ainda está aberta.
  function versus(a, b) {
    const lado = (nome, casa) => h("div", { class: nome ? null : "aberta" }, h("span", { class: "peca" }, Camisa.mini(nome ? casa : null, nome ? 10 : "?")), h("b", null, nome || "Vaga aberta"));
    return h("div", { class: "versus", "aria-hidden": "true" }, lado(a, CASA), h("i", null, "x"), lado(b, VISITA));
  }
  // Lista ainda vazia: o recado fica na quadra, com a torcida esperando.
  const vazio = (texto, placa) => h("div", { class: "heroi podio vazio" }, Cena.ginasio(h("span", null, placa)), h("p", null, texto));
  // Partes de uma tela de entrada (convite, sala, aviso): o título e os dois lados na quadra, o assunto embaixo e o botão no pé.
  // Sem `lados`, uma camisa só: a da casa com o número `camisa`, ou a vazia.
  const entrada = ({ placa, titulo, lados, camisa, voltar, rotulo = "Ir para o início" }, corpo, pe) => [
    h("div", { class: "heroi entrada" }, Cena.ginasio(h("span", null, placa)),
      h("header", { class: "topo-jogo" }, quadrado("fechar", rotulo, voltar), marca(), botaoDeSom()),
      h("div", { class: "chamada" }, h("h1", { class: "pergunta" }, titulo), lados ? versus(...lados) : h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini(camisa ? CASA : null, camisa || "?")))),
    h("div", { class: "corpo" }, ...corpo), pe && pe.length ? h("div", { class: "pe preso" }, ...pe) : null].filter(Boolean);
  const telaDeEntrada = (...x) => h("div", { class: "tela sala" }, ...entrada(...x));

  const S = (id) => R.sorteioDe(id);
  const epoca = (s) => (s.epoca ? `${s.epoca[0]} a ${s.epoca[1]}` : "qualquer época");
  // Como o sorteio é escrito: "Milan, 2002 a 2007" ou "Defensor com a letra R".
  const rotuloDe = (s) => (s.letra ? `${VAGA[s.vaga]} com a letra ${s.letra}` : `${s.clube}, ${epoca(s)}`);
  // De onde vem a camisa de um item do time. Nas letras, do clube em que o jogador viveu a melhor fase.
  const veste = (j) => (j && S(j.s).letra && !j.x && S(j.s).jogadores.has(j.n) ? S(j.s).jogadores.get(j.n).de.s : j && j.s);
  const deOnde = (j) => { const s = S(veste(j)); return s.letra ? rotuloDe(s) : s.epoca ? `${s.clube}, ${epoca(s)}` : s.clube; };
  // O que uma revanche ou uma nova partida repete da anterior.
  const igual = (jogo) => ({ pacote: jogo.pacote, disputa: jogo.disputa, tipo: R.tipoDe(jogo.ids) });
  const camisaDe = (id) => ({ clube: S(id).clube, cores: S(id).cores });
  // A camisa do pódio: ouro, prata e bronze, com o lugar no peito.
  const medalha = (lugar) => h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini({ clube: "", cores: [["#ffd22e", "#062a1e", "#062a1e"], ["#e2f5df", "#062a1e", "#062a1e"], ["#d98a4e", "#062a1e", "#062a1e"]][lugar - 1] }, lugar));
  const botao = (i, sorteio) => h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini(sorteio ? camisaDe(sorteio) : null, CAMISA[i], i === 0));
  const numero = (n) => [h("span", { class: "so-leitor" }, String(n)), Camisa.numero(n)];
  const marca = () => h("p", { class: "marca", role: "img", "aria-label": "Duelo 5x5" }, h("span", { "aria-hidden": "true" }, "Duelo"), Camisa.numero(5), h("i", { "aria-hidden": "true" }, "x"), Camisa.numero(5));

  // A camisa do sorteio, vista de costas: clube e época no lugar do nome, e o número que `trocar` muda.
  // `girar` corre a arara de camisas e chama `fim` quando ela para. `nome` põe o jogador nas costas. `emPe`: roda para cima, na máquina de sorteio.
  // Nas letras, a posição fica no lugar do nome e a letra no lugar do número, que não muda.
  function vestir(sorteio, { girar, fim, n = "?", nome, emPe } = {}) {
    const outros = [...(sorteio.letra ? R.letras().por : sorteio.epoca ? R.sorteios : R.clubes).values()].filter((s) => s.pacote === sorteio.pacote && (s.letra ? s.letra !== sorteio.letra : s.clube !== sorteio.clube)).sort(() => Math.random() - 0.5).slice(0, emPe ? 7 : 3);
    const roda = girar && !calmo.matches;
    const lista = roda ? [...outros, sorteio] : [sorteio];
    let ultimo, cores;
    const pecas = lista.map((s) => {
      const v = Camisa.vestir(s), deCima = s.letra ? VAGA[s.vaga] : nome && s === sorteio ? nome : s.clube, deBaixo = s.letra ? "que começa com" : nome && s === sorteio ? s.clube : epoca(s);
      ultimo = h("div", { class: "camisa-numero" }, Camisa.numero(s.letra || (s === sorteio ? n : "?"), v));
      cores = v;
      return h("div", { class: "camisa-grande" }, Camisa.costas(s), h("div", { class: "nas-costas" + (deCima.length > 16 ? " muito-longo" : deCima.length > 11 ? " longo" : ""), style: { "--placa-fundo": v.placa, "--placa-letra": v.nome } }, h("b", null, deCima), h("span", null, deBaixo)), ultimo);
    });
    const arara = h("div", { class: "arara" + (emPe ? " em-pe" : ""), "aria-hidden": "true" }, pecas);
    const caixa = h("div", { class: "cabide", role: "img", "aria-label": `${nome ? `${nome}, ` : ""}${rotuloDe(sorteio)}` }, arara);
    if (roda) {
      const x = `translate${emPe ? "Y" : "X"}(-${(lista.length - 1) * 100}%)`;
      arara.style.transform = x;
      arara.animate([{ transform: "none" }, { transform: x }], { duration: 1400, easing: "cubic-bezier(.2,.7,.2,1)" });
      som.giro(1400);
    }
    if (fim) depois(roda ? 1500 : girar ? 300 : 0, fim);
    return { caixa, trocar: (x) => { if (!sorteio.letra) ultimo.replaceChildren(Camisa.numero(x, cores)); } };
  }

  // A camisa do próprio jogo, com o nome de quem convida. Não mostra clube, para não parecer um sorteio.
  function camisaDaCasa(deCima, deBaixo, n) {
    return h("div", { class: "cabide", "aria-hidden": "true" }, h("div", { class: "camisa-grande" }, Camisa.costas(CASA),
      deCima ? h("div", { class: "nas-costas" + (deCima.length > 16 ? " muito-longo" : deCima.length > 11 ? " longo" : "") }, h("b", null, deCima), h("span", null, deBaixo)) : null,
      h("div", { class: "camisa-numero" }, Camisa.numero(n, Camisa.vestir(CASA)))));
  }

  // `icones`: { valor: nome do ícone }, para as escolhas em azulejo.
  function escolha(titulo, nome, opcoes, atual, aoMudar, icones) {
    return h("fieldset", { class: "escolha" }, h("legend", null, titulo), h("div", null, Object.entries(opcoes).map(([v, t]) =>
      h("label", null, h("input", { type: "radio", name: nome, value: v, checked: v === atual, onchange: () => aoMudar(v) }), h("span", null, icones && icone(icones[v]), t)))));
  }

  // ---------- Partida ----------
  let P = null;
  // A partida que vale troféus tem o próprio lugar: começar outro modo não a apaga.
  const ondeGuardar = (p) => (p.modo === "comp" && !p.treino ? "comp" : "partida");
  const salvar = () => guardar(ondeGuardar(P), P);

  // A partida contra robô ou computador vai para a vitrine, para os grupos assistirem (vitrine.js).
  let naVitrine = null;
  // `p`: a partida do jogo de nomes (P) ou a das maletas, com o código dela em `vitrine`.
  const estadoDaVitrine = (p, fim) => window.Vitrine[p.maletas ? "deMaletas" : "deNomes"](p, { nome: (conta.atual() || {}).nome || "Jogador", fim });
  function paraVitrine(p, aindaJoga) {
    if (!p.vitrine || !conta.atual()) return null;
    if (!naVitrine || naVitrine.cod !== p.vitrine || !naVitrine.sinal.aberto()) {
      if (naVitrine) naVitrine.sinal.parar();
      naVitrine = { cod: p.vitrine, sinal: assistir.sinalDeVitrine(p.vitrine, aindaJoga) };
    }
    naVitrine.sinal.mudou(estadoDaVitrine(p));
    return naVitrine.sinal;
  }
  function transmitir() {
    if (!P || P.fase === "modo") return null;
    const cod = P.vitrine;
    return paraVitrine(P, () => Boolean(P && P.vitrine === cod));
  }
  // `fim`: "saiu", "acabou" (com os dois times) ou "semTimes".
  function fecharVitrine(p, fim) {
    if (naVitrine && naVitrine.cod === p.vitrine) naVitrine.sinal.acabar(estadoDaVitrine(p, fim));
  }
  // No fim: segura a transmissão até o resultado aparecer, e devolve o que chamar então.
  function aoFimDe(p) {
    if (!naVitrine || naVitrine.cod !== p.vitrine) return null;
    naVitrine.sinal.terminar();
    return (viu) => fecharVitrine(p, viu ? "acabou" : "semTimes");
  }

  // `p`: a partida montada por competitivo.js. Já está gravada no banco quando chega aqui.
  // `treino` só existe em partidas guardadas antes da v=27: elas ainda terminam, mas não começam novas.
  function iniciarComp(p) {
    P = { modo: "comp", vitrine: novoId(), criada: Date.now(), historico: [], versao: p.versao, uid: p.uid, n: p.n, em: p.em, antes: p.antes, nivel: p.nivel, disputa: p.disputa, pacote: p.pacote, ids: p.ids, reserva: p.reserva, rival: p.rival,
      rodada: 0, atual: p.ids[0], trocou: false, fase: "modo", fim: 0, tempo: 0, time: [], ultimo: null, passou: false, contestados: [] };
    salvar();
    telaRodada();
  }
  function continuarComp({ salvo, partida }) {
    // Contra pessoa: a partida está na sala ao vivo.
    if (salvo.fase === "comecando" && partida.sala) {
      history.replaceState(null, "", linkDe("v", partida.sala));
      return aoVivo.abrirSala(partida.sala);
    }
    if (salvo.fase === "comecando") return iniciarComp(partida);
    if (!partidaValida(salvo)) { guardar("comp", null); return telaInicio(); }
    P = salvo;
    telaRodada();
  }
  // Ao abrir ou voltar a ter conta e internet. Só mexe na tela se a pessoa está no início.
  async function retomarComp() {
    if (P || !conta.atual() || !ler("comp", null)) return;
    const volta = await competitivo.retomar();
    if (P || !document.querySelector(".tela.lobby")) return;
    if (volta.tipo === "continuar") continuarComp(volta);
    else if (volta.tipo === "perdida") { const r = document.querySelector(".recado-do-jogo"); if (r) r.textContent = compTela.PERDIDA; }
  }

  // O desafio do dia vale uma vez só: outra partida por cima não pode fazer a tentativa sumir. Falso: a pessoa desistiu.
  function liberarDesafio(modo) {
    const aberta = partidaSalva();
    if (!aberta || aberta.modo !== "dia") return true;
    if (modo !== "dia" && !confirm("Você está no meio do desafio do dia. Se começar outra partida, vale o time que você montou até aqui. Quer continuar?")) return false;
    turma.fechar(aberta, { nome: ler("nome", ""), time: aberta.time, tempo: Math.round(aberta.tempo) });
    turma.reenviar();
    return true;
  }

  function iniciar(opcoes) {
    const comp = ler("comp", null);
    if (comp && conta.atual() && comp.uid === conta.atual().uid && competitivo.servidor() < comp.em + window.Competitivo.PRAZO && !confirm("Você tem uma partida que vale troféus pela metade. Ela conta como derrota se os 10 minutos acabarem. Começar outra mesmo assim?")) return;
    if (!liberarDesafio(opcoes.modo)) return;
    if (opcoes.tipo === "maletas") return maletas.comecar(opcoes);
    const nova = opcoes.ids ? { ids: opcoes.ids, reserva: opcoes.reserva } : opcoes.tipo === "letra" ? R.sortearLetras(Math.random, ler("recentes", [])) : R.sortear(opcoes.pacote, Math.random, ler("recentes", []), [], opcoes.tipo === "clube");
    P = { modo: opcoes.modo, disputa: R.disputaDe(opcoes.disputa), pacote: opcoes.pacote, nivel: opcoes.nivel, chave: opcoes.chave, duelo: opcoes.duelo, bd: opcoes.bd, revanche: opcoes.revanche, dia: opcoes.dia, rival: opcoes.rival || null, ids: nova.ids, reserva: nova.reserva,
      rodada: 0, atual: nova.ids[0], trocou: false, fase: "modo", fim: 0, tempo: 0, time: [], ultimo: null, passou: false, contestados: [],
      ...(opcoes.modo === "pc" ? { vitrine: novoId(), criada: Date.now(), historico: [] } : {}) };
    // O computador escala antes da sua primeira resposta, para não se adaptar a ela.
    if (P.modo === "pc") P.rival = R.montarComputador(P.ids, P.nivel, Math.random, P.disputa);
    guardar("recentes", [...P.ids, P.reserva]);
    salvar();
    telaRodada();
  }

  function telaModo() {
    const d = R.disputaDe(P.disputa);
    const titulo = vence(d), fraseModo = EXPLICACAO[d];
    const letra = R.tipoDe(P.ids) === "letra";
    const tipo = letra ? "Uma letra e uma posição por sorteio" : R.soClube(P.ids) ? "Só o clube: vale jogador de qualquer época" : "Clube e época";
    const pacote = letra ? "Vale jogador de qualquer clube" : PACOTES[P.pacote || S(P.ids[0]).pacote];
    const comecar = h("button", { class: "acao grande", type: "button", onclick: () => {
      if (P.fase !== "modo") return;
      som.apito();
      visitas.comecou();
      P.fase = "girar";
      salvar();
      telaRodada();
    } }, "Começar");
    const linha = (i, texto) => h("li", null, icone(i), h("span", null, texto));
    mostrar(h("section", { class: "tela tela-modo", "aria-labelledby": "modo-titulo" }, Cena.ginasio(),
      h("header", { class: "topo-jogo" }, quadrado("fechar", "Sair", sair), marca(), botaoDeSom()),
      h("div", { class: "modo-corpo" },
        h("div", { class: "quadro-modo" },
          h("h1", { id: "modo-titulo" }, titulo),
          h("p", null, fraseModo)),
        h("ul", { class: "modo-detalhes" },
          linha("camisa", tipo),
          linha("bola", pacote),
          linha("relogio", "20 segundos por sorteio"),
          P.modo === "criar" ? linha("link", "Você joga primeiro e depois manda o link") : null,
          P.modo === "pc" || P.modo === "comp" ? assistir.linhaDeAssistir((texto) => linha("grupo", texto)) : null),
        P.modo === "comp" ? h("div", { class: "comp-rival" }, h("b", null, P.rival.nome), h("span", { class: "selo-robo" }, "Robô"), h("span", null, `nível ${P.nivel}`),
          h("p", null, P.treino ? "Treino: não vale troféus." : "Vale troféus: +30 se vencer, −25 se perder.")) : null),
      h("div", { class: "pe" }, comecar)));
    avisar(`${titulo}. ${fraseModo} ${tipo}. ${pacote}. 20 segundos por sorteio.`);
    comecar.focus({ preventScroll: true });
  }

  function vagasNaTela() {
    const time = P.time.slice();
    return R.FORMACAO.map((v, i) => {
      const k = time.findIndex((j) => j.v === v);
      return { i, v, j: k >= 0 ? time.splice(k, 1)[0] : null };
    });
  }

  // Time já escalado (Regras.escalar ou vagasNaTela) no formato da quadra.
  const naQuadra = (time, disputa) => time.map((j) => j && { nome: j.n + (j.x ? " (conferir)" : ""), sorteio: veste(j), ...R.ficha(j, disputa) });

  function telaRodada() {
    if (P.fase === "modo") return telaModo();
    const s = S(P.atual);
    const painel = h("section", { class: "painel" }), respondeu = P.fase === "resposta", plateia = transmitir();
    const tela = h("div", { class: `tela jogada${respondeu ? " respondida" : ""}${respondeu && P.ultimo ? " festa" : ""}` }, Cena.ginasio(),
      h("header", { class: "topo-jogo" }, h("h1", null, `Rodada ${P.rodada + 1} de ${R.RODADAS}: ${mais(P.disputa)}`), quadrado("fechar", "Sair", sair)),
      h("ol", { class: "escalacao" }, vagasNaTela().map(({ i, v, j }) => h("li", { class: j ? (respondeu && P.ultimo && j.s === P.atual ? "novo" : null) : "vaga" }, h("span", { class: "assento" }, botao(i, veste(j))), h("span", null, j ? j.n : VAGA[v])))),
      painel);
    mostrar(tela);
    if (plateia) plateia.colar(tela);
    if (respondeu) {
      painelResposta(painel);
      if (plateia) plateia.fimDaRodada();
      return;
    }
    painelJogada(painel, s);
  }

  function painelJogada(painel, s) {
    const girando = P.fase === "girar";
    const relogio = h("div", { class: "relogio", "aria-hidden": "true" });
    const livres = R.vagasLivres(P.time), falta = [...new Set(livres)].map((v) => { const n = livres.filter((x) => x === v).length; return n > 1 ? `${n} ${VAGA[v].toLowerCase()}s` : VAGA[v].toLowerCase(); });
    const faltam = h("p", { class: "faltam so-leitor" }, `${livres.length > 1 ? "Faltam" : "Falta"} ${falta.length > 1 ? `${falta.slice(0, -1).join(", ")} e ${falta.at(-1)}` : falta[0]}`);
    let mostrado = null;
    const campo = h("input", { class: "campo-nome", type: "text", placeholder: s.letra ? `Qual ${VAGA[s.vaga].toLowerCase()} com ${s.letra}?` : "Quem jogou lá?", "aria-label": "Nome do jogador", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "sugestoes", autocomplete: "off", autocorrect: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "done", maxlength: 40 });
    const lista = h("div");
    const recado = h("div", { role: "alert" });
    const troca = h("button", { class: "poder", type: "button", disabled: true, onclick: trocar, "aria-label": P.trocou ? "Troca já usada" : "Trocar este sorteio, só uma vez" }, icone("mudar"), h("span", null, P.trocou ? "Troca usada" : "Trocar"), P.trocou ? null : h("b", { "aria-hidden": "true" }, "1"));
    let passando = false;
    const textoPassar = h("span");
    const resetarPassar = () => {
      passando = false;
      textoPassar.textContent = "Não sei, passar";
      passar.classList.remove("confirma");
    };
    const passar = h("button", { class: "poder", type: "button", disabled: true, onclick: () => {
      if (P.fase !== "jogando") return;
      if (!passando) {
        passando = true;
        textoPassar.textContent = "Passar mesmo? A vaga fica vazia";
        passar.classList.add("confirma");
        return;
      }
      acabar(null, true);
    } }, icone("passar"), textoPassar);
    resetarPassar();
    let opcoes = [], marcada = 0;

    const sorteou = () => {
      if (P.fase === "girar") { P.fase = "jogando"; P.fim = Date.now() + R.TEMPO; salvar(); transmitir(); }
      avisar(`${rotuloDe(s)}. Você tem 20 segundos.`);
      troca.disabled = P.trocou;
      passar.disabled = false;
      bater();
      aCada(100, bater);
    };
    const camisa = vestir(s, { girar: girando, fim: sorteou, emPe: true });
    const maquina = h("div", { class: "maquina" }, camisa.caixa, relogio);
    painel.append(maquina, faltam, campo, lista, recado, h("div", { class: "poderes" }, troca, passar));
    // Focar dentro do toque é o que abre o teclado no celular.
    campo.focus({ preventScroll: true });

    function bater() {
      if (P.fase !== "jogando") return;
      const resta = P.fim - Date.now();
      if (resta <= 0) return acabar(null);
      const agora = Math.ceil(resta / 1000);
      if (agora !== mostrado) {
        camisa.trocar(mostrado = agora);
        relogio.dataset.unidade = `${s.letra ? `${agora} ` : ""}${agora === 1 ? "segundo" : "segundos"}`;
        if (agora === 10 || agora === 5) avisar(`${agora} segundos.`);
        if (agora <= 5) som.relogio();
      }
      relogio.style.setProperty("--resta", Math.min(1, resta / R.TEMPO));
      painel.classList.toggle("acabando", resta <= 5000);
    }

    const jaAnotado = (n) => P.contestados.some((c) => c.s === P.atual && R.normalizar(c.n) === R.normalizar(n));
    function anotarContestado(n) {
      if (!P || !n || jaAnotado(n)) return;
      P.contestados.push({ n, s: P.atual });
      salvar();
    }

    function pintarLista() {
      const itens = opcoes.map((nome, i) => h("li", { role: "presentation" }, h("button", { type: "button", role: "option", id: `sugestao-${i}`, tabindex: "-1", "aria-selected": String(i === marcada), class: i === marcada ? "marcada" : null, onclick: () => responder(nome) }, nome)));
      lista.replaceChildren(...(itens.length ? [h("ul", { class: "sugestoes", id: "sugestoes", role: "listbox", "aria-label": "Jogadores" }, itens)] : []));
      campo.setAttribute("aria-expanded", String(itens.length > 0));
      if (itens.length) campo.setAttribute("aria-activedescendant", `sugestao-${marcada}`); else campo.removeAttribute("aria-activedescendant");
    }
    function sugerir() {
      const bruto = campo.value, texto = R.limparNome(bruto, 40);
      marcada = 0;
      opcoes = R.buscar(texto, 5, R.tipoDe(P.ids));
      pintarLista();
      const escritas = (texto.match(/\p{L}/gu) || []).length;
      if (s.letra && !opcoes.length && escritas >= 2 && escritas < 4) lista.replaceChildren(h("p", { class: "recado" }, "Continue: os nomes aparecem com 4 letras."));
      else if (!opcoes.length && escritas >= 3) {
        let extra = null;
        if (texto && R.nomeValido(bruto)) {
          if (jaAnotado(texto)) extra = h("span", { class: "leve" }, "Anotado para conferir no fim.");
          else {
            const anotar = h("button", { class: "leve", type: "button", onclick: () => {
              anotarContestado(texto);
              anotar.replaceWith(h("span", { class: "leve" }, "Anotado para conferir no fim."));
              campo.focus({ preventScroll: true });
            } }, "Ele existe, anotar");
            extra = anotar;
          }
        }
        lista.replaceChildren(h("div", { class: "recado", role: "status" }, "Não achamos esse jogador. Confira o nome ou tente outro.", extra));
      }
    }
    campo.addEventListener("input", () => { resetarPassar(); recado.replaceChildren(); sugerir(); });
    campo.addEventListener("keydown", (e) => {
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && opcoes.length) {
        e.preventDefault();
        marcada = (marcada + (e.key === "ArrowDown" ? 1 : opcoes.length - 1)) % opcoes.length;
        pintarLista();
      } else if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        if (opcoes[marcada]) responder(opcoes[marcada]);
        else if (!lista.firstChild) sugerir();
      }
    });

    function limpar() { campo.value = ""; opcoes = []; pintarLista(); campo.focus({ preventScroll: true }); }
    const tremer = () => { if (!calmo.matches) maquina.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320); };
    const erro = (texto, extra) => { som.erro(); tremer(); limpar(); recado.replaceChildren(h("div", { class: "recado erro" }, texto, extra)); };

    function responder(nome) {
      if (P.fase !== "jogando") return;
      if (Date.now() >= P.fim) return acabar(null);
      const r = R.avaliar(P.time, P.atual, nome);
      if (r.erro === "clube") {
        P.fim -= R.PENA;
        salvar();
        if (s.letra && R.normalizar(nome)[0].toUpperCase() !== s.letra) {
          erro(`${nome} não começa com ${s.letra}. Menos 5 segundos.`);
          return bater();
        }
        const certo = h("button", { class: "leve", type: "button", onclick: () => {
          anotarContestado(nome);
          certo.replaceWith(h("span", { class: "leve" }, "Anotado para conferir no fim. Os 5 segundos não voltam."));
          campo.focus({ preventScroll: true });
        } }, s.letra ? "Ele joga, sim" : "Ele jogou lá, sim");
        erro(s.letra ? `Na nossa lista, ${nome} não joga de ${VAGA[s.vaga].toLowerCase()}. Menos 5 segundos.` : `${nome} não está na nossa lista desse sorteio. Menos 5 segundos.`, certo);
        return bater();
      }
      if (r.erro === "vaga") return erro(`${nome} joga de ${r.vagas.map((v) => VAGA[v].toLowerCase()).join(" ou ")}, e essa vaga já está ocupada. Tente outro.`);
      if (r.erro === "repetido") return erro(`${nome} já está no seu time. Tente outro.`);
      const item = { s: P.atual, n: r.jogador.nome };
      if (r.vagas.length === 1) return acabar({ v: r.vagas[0], ...item });
      opcoes = [];
      recado.replaceChildren();
      lista.replaceChildren(h("p", { class: "recado" }, `${item.n} entra em qual vaga?`), h("div", { class: "vagas" }, r.vagas.map((v) => h("button", { type: "button", class: "acao", onclick: () => acabar({ v, ...item }) }, VAGA[v]))));
      lista.querySelector("button").focus({ preventScroll: true });
    }
  }

  const gasto = () => Math.min(R.TEMPO, Math.max(0, R.TEMPO - (P.fim - Date.now())));

  function trocar() {
    if (P.fase !== "jogando" || P.trocou) return;
    P.tempo += gasto();
    P.trocou = true;
    P.trocouEm = P.rodada;
    P.atual = R.reservaPara(P.reserva, P.atual);
    P.fase = "girar";
    salvar();
    telaRodada();
  }

  function acabar(item, passou = false) {
    if (P.fase !== "jogando") return;
    // O tempo pode ter acabado com a pessoa escolhendo a vaga.
    if (item && Date.now() >= P.fim) item = null;
    P.tempo += gasto();
    P.fase = "resposta";
    if (item) P.time.push(item);
    P.ultimo = item;
    P.passou = !item && Boolean(passou) && Date.now() < P.fim;
    window.Vitrine.anotar(P, item);
    salvar();
    if (item) som.acerto(); else if (!passou) som.erro();
    telaRodada();
  }

  function painelResposta(painel) {
    const j = P.ultimo, s = S(P.atual), ultima = P.rodada + 1 === R.RODADAS;
    const bonus = j ? R.ficha(j, P.disputa).bonus : 0, medida = outra(P.disputa) && j ? R.ficha(j, P.disputa) : null;
    const titulo = !j ? (P.passou ? "Você passou" : "Tempo esgotado") : medida ? "Está no time" : j.x ? "Entrou com a força mínima" : bonus ? `Mais ${bonus} de bônus` : "Está no time";
    const texto = !j ? "Esta rodada passou em branco. Uma vaga vai ficar vazia."
      : medida && j.x ? `Ele não está na nossa base e entra com ${medida.texto}. Seu rival vai ver que é preciso conferir.`
      : medida ? `A ${medida.rotulo} dele aparece no resultado.`
      : j.x ? "Ele não está na nossa base. Seu rival vai ver que é preciso conferir."
      : bonus === 8 ? "Pouca gente lembra dele."
      : bonus === 4 ? "Boa lembrança."
      : "Nome conhecido, sem bônus de raridade.";
    const seguir = h("button", { class: "acao grande", type: "button", onclick: ultima ? terminar : () => {
      P.rodada++;
      P.atual = P.ids[P.rodada];
      P.fase = "girar";
      P.passou = false;
      salvar();
      telaRodada();
    } }, !ultima ? "Próximo sorteio" : P.modo === "criar" || P.modo === "dia" ? "Ver meu time" : "Ver os duelos");
    const vaga = j ? vagasNaTela().findIndex((x) => x.j && x.j.s === P.atual) : -1;
    painel.append(h("div", { class: "palco" }, h("div", { class: "cai" }, j ? botao(vaga, veste(j)) : h("span", { class: "peca vazia", "aria-hidden": "true" }, Camisa.mini(camisaDe(s.id), s.letra || "?"))),
      h("h2", null, j ? j.n : titulo), h("p", null, j ? (s.letra ? deOnde(j) : rotuloDe(s)) : texto),
      j ? h("p", { class: "selo-bonus" + (bonus ? " raro" : "") }, bonus ? h("b", null, titulo) : null, bonus ? " " : null, h("span", null, texto)) : null),
      h("div", { class: "pe saida" }, seguir));
    avisar(`${j ? `${j.n}. ` : ""}${titulo}. ${texto}`);
    seguir.focus({ preventScroll: true });
  }

  function sair() {
    if (P.modo === "comp") {
      if (!confirm(P.treino ? "Sair do treino?" : "Sair agora conta como derrota (−25).")) return;
      const fim = P;
      fecharVitrine(fim, "saiu");
      P = null;
      if (fim.treino) guardar("partida", null);
      else compTela.desistir(fim, { nome: ler("nome", ""), time: fim.time, tempo: Math.round(fim.tempo) });
      return telaInicio();
    }
    // Antes de "Começar" nenhum sorteio foi visto: sair não gasta a tentativa. O desafio do dia fica guardado, já marcado como começado.
    if (P.fase === "modo") {
      if (P.modo !== "dia") guardar("partida", null);
      P = null;
      return telaInicio();
    }
    // Num desafio, sair conta como a sua tentativa: os sorteios já foram vistos.
    const vale = P.modo === "desafio" || P.modo === "dia";
    if (!confirm(vale ? "Sair agora? Vale o time que você montou até aqui." : "Sair da partida? O que você jogou até aqui será perdido.")) return;
    if (vale) { P.saiu = true; return terminar(); }
    fecharVitrine(P, "saiu");
    P = null;
    guardar("partida", null);
    telaInicio();
  }

  function terminar() {
    const fim = P;
    // Os times só vão para a vitrine quando o resultado aparece: quem assiste não vê o do robô antes de quem joga.
    const aoMostrar = aoFimDe(fim);
    P = null;
    guardar(ondeGuardar(fim), null);
    if (!fim.saiu) visitas.terminou({ comp: "robo", criar: "link", desafio: "link" }[fim.modo] || fim.modo);
    if (fim.contestados.length) guardar("conferir", [...ler("conferir", []), ...fim.contestados].slice(-60));
    const eu = { nome: ler("nome", ""), time: fim.time, tempo: Math.round(fim.tempo), id: meuId() };
    if (eu.time.length) guardar("ultimoTime", eu.time);
    if (fim.modo === "comp") return telaDuelos({ ...fim, aoMostrar, eu, rival: fim.rival, envio: fim.treino ? null : compTela.enviar(fim, { ...eu, nome: conta.atual() ? conta.atual().nome : eu.nome }) }, true);
    if (fim.modo === "dia") return turma.fimDoDia(fim, eu);
    if (fim.modo === "criar") {
      if (fim.revanche && rede.ligada) {
        const v = fim.revanche;
        // A revanche fica no mesmo banco do duelo que a originou: é lá que o rival vai procurar.
        fim.reg = registrar({ papel: "a", codigo: codigoDe(fim, eu), enviado: true, bd: v.bd });
        fim.envio = rede.enviar(v.duelo, v.resposta, "v" + v.lado, `${fim.reg.duelo}.${fim.reg.codigo}`, v.bd);
      }
      return telaMeuTime(fim, eu);
    }
    if (fim.modo === "desafio") {
      const codigo = R.codificar({ ids: fim.ids, reserva: fim.reserva, disputa: fim.disputa, a: fim.rival, b: { ...eu, nome: eu.nome || "Amigo" } });
      guardar("feitos", { ...ler("feitos", {}), [fim.chave]: codigo });
      let reg = null, envio = null;
      if (fim.duelo && rede.ligada) {
        reg = registrar({ papel: "b", duelo: fim.duelo, resposta: novoId(), codigo, visto: { b: 1 }, bd: fim.bd });
        envio = rede.enviar(reg.duelo, reg.resposta, "b", codigo, reg.bd);
        anotar({ duelo: reg.duelo, resposta: reg.resposta, papel: "b", eu, rival: fim.rival, disputa: fim.disputa });
      }
      return telaDuelos({ ...fim, eu, rival: fim.rival, codigo, reg, resposta: reg && reg.resposta, envio }, true);
    }
    telaDuelos({ ...fim, aoMostrar, eu, rival: fim.rival }, true);
  }

  // ---------- Duelos ----------
  // jogo.eu fica à esquerda. `neutro`: quem abriu o link de resultado não é identificado como "Você".
  function telaDuelos(jogo, animado) {
    const { eu, rival, neutro, disputa } = jogo, semTempo = Boolean(jogo.maletas);
    const nomeEu = neutro ? eu.nome : "Você";
    const r = R.comparar(eu, rival, disputa);
    // Só na partida ao vivo: quem sumiu por duas rodadas perde.
    if (jogo.abandono) Object.assign(r, { vencedor: jogo.abandono, motivo: "abandono" });
    const na = h("b"), nb = h("b"), numeros = h("div", { class: "numeros", role: "img" }, na, h("i", { "aria-hidden": "true" }, "x"), nb);
    const marcar = (a, b) => { na.replaceChildren(Camisa.numero(a)); nb.replaceChildren(Camisa.numero(b)); na.classList.toggle("atras", a < b); nb.classList.toggle("atras", b < a); numeros.setAttribute("aria-label", `Placar: ${nomeEu} ${a}, ${rival.nome} ${b}`); };
    marcar(0, 0);
    const nomeDele = jogo.modo === "pc" ? "Computador" : rival.nome;
    const nomeDo = (j) => (j ? j.n + (j.x ? " (conferir)" : "") : "Vaga vazia"), valorDo = (j) => (j ? j.texto : outra(disputa) ? "–" : "0");
    const placar = h("header", { class: "placar" }, h("span", { class: "quem" }, nomeEu), numeros, h("span", { class: "quem" }, nomeDele));
    const tela = h("div", { class: "tela" });
    if (animado && jogo.modo === "vivo" && eu.time.length) guardar("ultimoTime", eu.time);
    mostrar(tela);
    // Sair antes de o resultado aparecer também encerra a transmissão.
    if (jogo.aoMostrar) aoSair.push(() => jogo.aoMostrar(false));

    // Um confronto por vez, em tela cheia. Quem não vê a tela ouve tudo no resultado.
    function duelar() {
      const marcas = r.duelos.map(() => h("i")), arena = h("div", { class: "arena", "aria-hidden": "true" });
      tela.classList.add("duelando");
      tela.append(placar, h("div", { class: "marcas", "aria-hidden": "true" }, marcas), arena,
        h("div", { class: "pe" }, h("button", { class: "acao escura", type: "button", onclick: () => { for (const t of timers) { clearTimeout(t); clearInterval(t); } timers = []; fechar(); } }, "Pular para o resultado")));
      const pontos = { a: 0, b: 0 };
      const canto = (j, i, classe, dono) => {
        const nota = h("b", { class: "nota" }, "?");
        return { nota, caixa: h("div", { class: `canto ${classe}` }, botao(i, veste(j)), h("div", { class: "dados" }, h("span", { class: "dono" }, dono), h("strong", null, nomeDo(j)),
          j ? h("span", { class: "origem" }, deOnde(j)) : null, nota, h("span", { class: "extra" }, (j && j.extra) || ""))) };
      };
      function abrir(i) {
        if (i === r.duelos.length) return fechar(true);
        const d = r.duelos[i], a = canto(d.a, i, "a", nomeEu), b = canto(d.b, i, "b", nomeDele);
        arena.replaceChildren(a.caixa, b.caixa, h("span", { class: "vaga-do-duelo" }, VAGA[d.vaga]));
        const revelar = () => {
          a.nota.textContent = valorDo(d.a);
          b.nota.textContent = valorDo(d.b);
          for (const [lado, c] of [["a", a], ["b", b]]) c.caixa.classList.add("aberto", ...(d.vence ? [d.vence === lado ? "venceu" : "perdeu"] : []));
          marcas[i].className = d.vence || "igual";
          if (d.vence) {
            pontos[d.vence]++;
            marcar(pontos.a, pontos.b);
            const alvo = d.vence === "a" ? na : nb;
            alvo.classList.remove("subiu"); void alvo.offsetWidth; alvo.classList.add("subiu");
          }
          if (d.vence === "a") som.ponto(); else if (d.vence) som.perdeu();
          depois(1000, () => abrir(i + 1));
        };
        // Na força, as notas sobem juntas até a menor parar. Altura e idade aparecem de uma vez.
        const va = d.a ? d.a.valor : 0, vb = d.b ? d.b.valor : 0, passos = 9;
        const subir = (k) => {
          if (k > passos) return revelar();
          if (!outra(disputa)) { const x = Math.round(60 + ((Math.max(va, vb) - 60) * k) / passos); a.nota.textContent = String(Math.min(va, x)); b.nota.textContent = String(Math.min(vb, x)); }
          som.conta(k);
          depois(50, () => subir(k + 1));
        };
        depois(480, () => subir(0));
      }
      depois(250, () => abrir(0));
    }

    function fechar(comFesta) {
      const antes = jogo.reg && C.mudou(historico(), { duelo: jogo.reg.duelo, resposta: jogo.resposta, eu, rival, disputa });
      const contagem = r.vencedor === "b" ? `${r.placar.b} a ${r.placar.a}` : `${r.placar.a} a ${r.placar.b}`;
      const quem = r.vencedor === "a" ? nomeEu : jogo.modo === "pc" ? "O computador" : rival.nome;
      if (antes) marcar(...antes.p); else marcar(r.placar.a, r.placar.b);
      const medida = MEDIDA[R.disputaDe(disputa)];
      const quemEra = antes && (antes.v === "a" ? nomeEu : rival.nome), [mais, menos] = antes ? [...antes.p].sort((x, y) => y - x) : [];
      const titulo = antes ? (antes.v === "-" ? "Empate total" : mais === menos ? `${quemEra} venceu no desempate` : `${quemEra} venceu por ${mais} a ${menos}`) : !r.vencedor ? "Empate total" : r.motivo === "abandono" ? `${quem} venceu` : r.motivo === "duelos" ? `${quem} venceu por ${contagem}` : `${quem} venceu no desempate`;
      const porque = antes ? `${outra(disputa) ? "Os dados" : "As notas"} mudaram depois deste duelo, e vale o resultado do dia. Com ${outra(disputa) ? "os" : "as"} de hoje, ${!r.vencedor ? "daria empate" : `${quem === "Você" ? "você" : quem} venceria ${r.motivo === "duelos" ? `por ${contagem}` : "no desempate"}`}.` : { duelos: `${medida[0].toUpperCase()}${medida.slice(1)}: ${r.somaTexto.a} contra ${r.somaTexto.b}.`, soma: `Duelos iguais, ${contagem}. Decidiu a ${medida}: ${r.somaTexto.a} contra ${r.somaTexto.b}.`,
        vagas: `Duelos iguais, ${contagem}. Venceu quem deixou menos vagas vazias.`, tempo: `Duelos e ${outra(disputa) ? "médias" : "força"} iguais. Decidiu o tempo: ${seg(eu.tempo)} contra ${seg(rival.tempo)}.`, abandono: `${r.vencedor === "a" ? rival.nome : nomeEu} deixou de responder por duas rodadas seguidas.`,
        empate: `Duelos${semTempo ? " e" : ","} ${outra(disputa) ? "médias" : "força"}${semTempo ? "" : " e tempo"} iguais. Isso quase nunca acontece.` }[r.motivo];
      const v = antes ? antes.v : r.vencedor, vitoria = v === "a" || (neutro && v === "b");
      const time = R.escalar(neutro && v === "b" ? rival.time : eu.time, disputa).map((j, i) => botao(i, veste(j)));
      const lado = (j, i, classe, vence) => h("div", { class: `lado ${classe} ${vence === classe ? "venceu" : vence ? "perdeu" : ""}` }, botao(i, veste(j)),
        h("div", { class: "dados" }, h("span", { class: "nome" }, nomeDo(j)), h("span", { class: "forca" }, j || !outra(disputa) ? valorDo(j) : ""), j && j.extra ? [" ", h("span", { class: "bonus" }, j.extra)] : null));
      const lista = h("section", { class: "posicoes" }, h("h2", null, "Posição por posição"), h("ol", { class: "duelos" }, r.duelos.map((d, i) => h("li", { class: "duelo" }, h("h3", null, VAGA[d.vaga]), lado(d.a, i, "a", d.vence), lado(d.b, i, "b", d.vence)))));
      const h1 = h("h1", { tabindex: "-1" }, titulo);
      tela.className = `tela resultado${vitoria ? " festa" : ""}`;
      tela.replaceChildren(h("div", { class: "heroi" }, Cena.ginasio(h("span", null, vence(disputa))), placar,
        h("div", { class: "veredito" + (vitoria ? " vitoria" : "") }, h1, h("div", { class: "varal", "aria-hidden": "true" }, time), h("p", null, porque))),
        h("div", { class: "fim pilha" }, ...acoesFinais(jogo, [retrospectoNoFim(jogo), lista])));
      menu();
      scrollTo(0, 0);
      h1.focus({ preventScroll: true });
      if (comFesta) { if (vitoria) som.vitoria(); else som.apito(); }
      avisar(`${titulo}. ${porque}`);
      if (jogo.aoMostrar) jogo.aoMostrar(true);
    }

    if (!animado || calmo.matches) return fechar();
    duelar();
  }
  const seg = (ms) => `${Math.round(ms / 1000)} s`;

  // `meio`: o retrospecto e os cinco duelos, logo abaixo dos botões principais.
  function acoesFinais(jogo, meio) {
    const itens = [];
    if (jogo.maletas && jogo.modo === "pc") {
      itens.push(h("button", { class: "acao", type: "button", onclick: () => maletas.comecar({ nivel: jogo.nivel, disputa: jogo.disputa, fama: (M.temas.get(jogo.maletas.tema) || {}).fama }) }, "Jogar de novo"));
    } else if (jogo.modo === "pc") {
      itens.push(h("button", { class: "acao", type: "button", onclick: () => iniciar({ modo: "pc", nivel: jogo.nivel, ...igual(jogo) }) }, "Jogar de novo"),
        h("button", { class: "acao segunda", type: "button", onclick: () => telaMeuTime(jogo, jogo.eu) }, "Desafiar um amigo com este time"));
    } else if (jogo.modo === "comp") {
      const aviso = h("p", { class: "recado", role: "alert" });
      itens.push(compTela.faixaDoFim(jogo.envio), h("button", { class: "acao", type: "button", onclick: () => compTela.jogar((t) => (aviso.textContent = t)) }, "Jogar outra"), aviso);
    } else if (jogo.modo === "vivo" || jogo.modo === "assistindo") {
      itens.push(...jogo.acoes());
    } else if (jogo.reg) {
      itens.push(areaOnline(jogo), convidarParaConta(jogo.reg.duelo));
    } else if (jogo.codigo) {
      const link = linkDe("r", jogo.codigo);
      itens.push(...compartilhar(`Mandar o resultado para ${jogo.rival.nome}`, "O resultado do nosso Duelo 5x5 está aqui:", () => link, "acao", "Resultado copiado. Cole na conversa."),
        h("button", { class: "acao segunda", type: "button", onclick: () => iniciar({ modo: "criar", ...igual(jogo) }) }, "Pedir revanche com novos sorteios"));
    } else {
      itens.push(h("button", { class: "acao", type: "button", onclick: () => { limparEndereco(); iniciar({ modo: "criar", ...igual(jogo) }); } }, "Pedir revanche com novos sorteios"));
    }
    itens.push(...meio, timesNaQuadra(jogo), jogo.maletas ? maletas.oQueTinha(jogo.maletas) : quemDava(jogo), contestados(jogo), h("button", { class: "leve", type: "button", onclick: telaInicio }, "Voltar ao início"));
    return itens.filter(Boolean);
  }

  function retrospectoNoFim(jogo) {
    const c = (jogo.reg || jogo.modo === "vivo") && jogo.rival.id && C.resumir(historico(), jogo.rival.id);
    if (!c) return "";
    return h("section", { class: "seus-duelos" }, h("ul", null, h("li", null, h("span", null, frase(c)), h("button", { type: "button", onclick: () => telaConfronto(c.rival) }, "Ver retrospecto"))));
  }

  function timesNaQuadra({ eu, rival, neutro, modo, disputa, maletas: deMaletas }) {
    const meu = naQuadra(R.escalar(eu.time, disputa), disputa), dele = naQuadra(R.escalar(rival.time, disputa), disputa);
    const retorno = h("p", { role: "status" });
    const mandar = async () => {
      botaoImagem.disabled = true;
      const link = document.querySelector('meta[property="og:url"]').content;
      const canvas = document.createElement("canvas");
      try {
        Imagem.montar(canvas, { titulo: ler("nome", "") ? `Time de ${ler("nome", "")}` : "Meu time", itens: meu, total: `${outra(disputa) ? `Média de ${R.DISPUTAS[disputa].rotulo}` : "Força total"} ${R.resumo(eu.time, disputa).texto}`, pergunta: `Consegue montar um ${outra(disputa) ? mais(disputa) : "melhor"}?`, link: link.replace(/^https?:\/\/|\/$/g, ""), camisa: camisaDe });
        const r = await Imagem.compartilhar({ canvas, texto: `Meu time no Duelo 5x5. Monte o seu: ${link}` });
        retorno.textContent = r === "baixada" ? "Imagem salva como meu-time.png." : "";
      } catch { retorno.textContent = "Não deu para gerar a imagem. Tente de novo."; }
      botaoImagem.disabled = false;
    };
    const botaoImagem = h("button", { class: "acao segunda", type: "button", onclick: mandar }, "Mandar imagem do meu time");
    return h("details", { class: "lembrar" }, h("summary", null, "Ver os times na quadra"), h("div", { class: "pilha" },
      Quadra.desenhar(h, meu, { titulo: neutro ? `Time de ${eu.nome}` : "Seu time", botao }),
      neutro ? null : [botaoImagem, deMaletas ? null : h("p", { class: "nota-local" }, "A imagem mostra seus jogadores. Não mande para quem ainda vai jogar estes sorteios.")], retorno,
      Quadra.desenhar(h, dele, { titulo: modo === "pc" ? "Time do computador" : `Time de ${rival.nome}`, botao })));
  }

  function quemDava(jogo) {
    return h("details", { class: "lembrar" }, h("summary", null, "Quem dava para lembrar"), h("ul", null, jogo.ids.map((id) => {
      const d = R.DISPUTAS[R.disputaDe(jogo.disputa)], valor = (j) => (d.campo ? j[d.campo] : j.forca);
      const top = [...S(id).jogadores.values()].filter((j) => valor(j) !== null).sort((a, b) => (valor(b) - valor(a)) * d.melhor).slice(0, 5)
        .map((j) => (d.campo ? `${j.nome} (${d.escrever(valor(j))})` : j.nome)).join(", ");
      return h("li", null, h("strong", null, rotuloDe(S(id))), top);
    })));
  }

  function contestados(jogo) {
    if (!jogo.contestados || !jogo.contestados.length) return null;
    return h("p", { class: "nota-local" }, "Para conferir na base: ", jogo.contestados.map((c) => `${c.n} (${rotuloDe(S(c.s))})`).join("; "), ".");
  }

  // ---------- Desafio por link ----------
  // #g= convite de grupo; #v= sala ao vivo; #m= maletas ao vivo; #n= desafio no banco novo; #d= desafio no banco antigo ou sem banco; #r= resultado.
  const linkDe = (tipo, codigo, duelo) => `${location.href.split("#")[0]}#${tipo}=${codigo}${duelo ? "." + duelo : ""}`;
  const limparEndereco = () => { if (location.hash) history.replaceState(null, "", location.href.split("#")[0]); };

  function compartilhar(rotulo, texto, link, classe = "acao", aviso = "Convite copiado. Cole na conversa.") {
    const retorno = h("p", { role: "status" });
    const copiar = async () => {
      const url = link();
      try { await navigator.clipboard.writeText(`${texto}\n${url}`); retorno.textContent = aviso; }
      catch {
        const campo = h("input", { class: "link-manual", readonly: true, value: `${texto} ${url}`, "aria-label": "Mensagem e link do jogo" });
        retorno.replaceChildren("Copie a mensagem abaixo:", campo);
        campo.select();
      }
    };
    const enviar = async () => {
      if (!navigator.share || soNestePC()) return copiar();
      try { await navigator.share({ title: "Duelo 5x5", text: texto, url: link() }); }
      catch (e) { if (e.name !== "AbortError") copiar(); }
    };
    return [h("button", { class: classe, type: "button", onclick: enviar }, rotulo), retorno,
      soNestePC() ? h("p", { class: "nota-local" }, "Por enquanto este link só abre neste computador. Ele vai funcionar para outras pessoas quando o jogo estiver publicado.") : null];
  }

  function campoDeNome(aoMudar) {
    return h("label", { class: "rotulo" }, "Seu nome (opcional)", h("input", { class: "campo-nome", type: "text", maxlength: 24, autocomplete: "given-name", value: ler("nome", ""), oninput: (e) => { guardar("nome", R.limparNome(e.target.value)); if (aoMudar) aoMudar(); } }));
  }

  const codigoDe = (jogo, eu) => R.codificar({ ids: jogo.ids, reserva: jogo.reserva, disputa: jogo.disputa, a: { ...eu, nome: ler("nome", "") || "Seu amigo" } });

  function telaMeuTime(jogo, eu) {
    guardar("criados", [...ler("criados", []), chaveDe({ ids: jogo.ids, disputa: jogo.disputa, a: eu })].slice(-30));
    if (rede.ligada && !jogo.reg) jogo.reg = registrar({ papel: "a", codigo: codigoDe(jogo, eu), enviado: false });
    const reg = jogo.reg, v = jogo.revanche;
    const time = R.escalar(eu.time, jogo.disputa);
    // O registro só entra em "Seus duelos" depois que o link sai daqui.
    const link = () => {
      if (reg) { reg.codigo = codigoDe(jogo, eu); reg.enviado = true; salvarRegistro(reg); }
      return linkDe(reg && reg.bd === 2 ? "n" : "d", codigoDe(jogo, eu), reg && reg.duelo);
    };
    const chegou = h("div", { class: "pilha" });
    const situacao = v && jogo.envio ? h("p", { class: "nota-local", role: "status" }, "Enviando a revanche...") : null;
    if (situacao) jogo.envio.then((ok) => { situacao.textContent = ok ? `${v.nome} já vê o seu pedido de revanche no site. Quando jogar, o resultado aparece aqui.` : "Sem conexão agora. O pedido vai ser enviado quando você abrir o jogo com internet. Se preferir, mande o link."; });
    mostrar(pagina(cabeca("Seu time está pronto", telaInicio),
      h("p", { class: "modo-etapa" }, `${vence(jogo.disputa)} · ${TIPOS[R.tipoDe(jogo.ids)]}`),
      chegou,
      Quadra.desenhar(h, naQuadra(time, jogo.disputa), { compacta: true, forca: true, botao }),
      situacao || h("p", null, reg ? "Seu amigo joga os mesmos cinco sorteios, sem ver o seu time. Quando ele terminar, o resultado aparece aqui e na tela inicial." : "Seu amigo joga os mesmos cinco sorteios, sem ver o seu time. Os duelos aparecem quando ele terminar."),
      v ? null : campoDeNome(),
      compartilhar(v ? `Avisar ${v.nome} com o link` : "Mandar o desafio", `Duelo 5x5: vence o time ${mais(jogo.disputa).toUpperCase()}. ${{ clube: "Só o clube, vale jogador de qualquer época.", letra: "Vem uma letra e uma posição, 20 segundos para lembrar o jogador.", epoca: "Clube e época, 20 segundos por sorteio." }[R.tipoDe(jogo.ids)]} Consegue ganhar do meu?`, link),
      quemDava(jogo), contestados(jogo)));
    if (reg) acompanhar(() => [reg], 8000, () => {
      const linhas = linhasDe(reg).filter((l) => l.acao);
      chegou.replaceChildren(...(linhas.length ? [listaDeDuelos("Já jogaram", linhas)] : []));
    });
  }

  // ---------- Duelos guardados online ----------
  // Registro local: { papel: "a" criou | "b" respondeu, duelo, resposta, codigo, enviado, r: respostas do banco, visto, bd: qual banco (rede.js) }
  const mesmo = (x, y) => x.duelo === y.duelo && x.papel === y.papel;
  const registros = () => ler("duelos", []).filter((g) => g && window.Rede.ID.test(g.duelo) && typeof g.codigo === "string" && R.decodificar(g.codigo));
  function salvarRegistro(reg) {
    const lista = registros();
    const i = lista.findIndex((g) => mesmo(g, reg));
    if (i >= 0) lista[i] = reg; else lista.unshift(reg);
    guardar("duelos", lista.slice(0, 20));
  }
  function registrar(dados) {
    const reg = { duelo: novoId(), r: {}, visto: {}, ...rede.marca, ...dados };
    salvarRegistro(reg);
    return reg;
  }

  // Consulta o banco só com a página visível, e avisa quando chega algo.
  function acompanhar(quais, ms, aoMudar) {
    let vivo = true, ocupado = false;
    const olhar = async () => {
      if (!vivo || ocupado || document.hidden) return;
      ocupado = true;
      await rede.reenviar();
      await Promise.all(quais().map(async (reg) => {
        const r = await rede.respostas(reg.duelo, reg.bd);
        if (!r) return;
        // Quem respondeu só precisa da própria resposta; quem criou vê todas.
        reg.r = reg.papel === "b" ? (r[reg.resposta] ? { [reg.resposta]: r[reg.resposta] } : {}) : Object.fromEntries(Object.entries(r).filter(([k, v]) => window.Rede.ID.test(k) && lerResposta(reg, v && v.b)).slice(0, 30));
        const guardado = registros().find((g) => mesmo(g, reg));
        if (guardado) salvarRegistro({ ...guardado, r: reg.r });
      }));
      ocupado = false;
      if (vivo) aoMudar();
    };
    const volta = () => { if (!document.hidden) olhar(); };
    document.addEventListener("visibilitychange", volta);
    aoSair.push(() => { vivo = false; document.removeEventListener("visibilitychange", volta); });
    if (Object.keys(quais()[0]?.r || {}).length) aoMudar();
    olhar();
    aCada(ms, olhar);
  }

  const feitoNoLink = (d) => Boolean(ler("feitos", {})[chaveDe(d)]);
  const jogarRevanche = (d) => iniciar({ modo: "desafio", pacote: d.pacote, ids: d.ids, reserva: d.reserva, rival: d.a, disputa: d.disputa, chave: chaveDe(d), duelo: d.duelo, bd: d.bd });

  // Os duelos já jogados de um registro, do ponto de vista de quem está neste navegador.
  function duelosDe(reg) {
    const minhas = reg.papel === "b" ? [[reg.resposta, { ...(reg.r || {})[reg.resposta], b: reg.codigo }]] : Object.entries(reg.r || {});
    const base = reg.papel === "b" ? { codigo: R.codificar({ ...R.decodificar(reg.codigo), b: null }) } : reg;
    return minhas.flatMap(([resposta, campos]) => {
      const d = lerResposta(base, campos && campos.b);
      if (!d) return [];
      const eu = reg.papel === "a" ? d.a : d.b, rival = reg.papel === "a" ? d.b : d.a;
      const pedido = lerRevanche(campos[reg.papel === "a" ? "vb" : "va"]);
      return [{ reg, resposta, d, eu, rival, pedido: pedido && !feitoNoLink(pedido) ? { ...pedido, bd: reg.bd } : null, visto: reg.papel === "b" || Boolean(reg.visto[resposta]) }];
    });
  }

  function abrirDuelo({ reg, resposta, d, eu, rival, visto }) {
    const atual = registros().find((g) => mesmo(g, reg)) || reg;
    atual.visto = { ...atual.visto, [resposta]: 1 };
    salvarRegistro(atual);
    // Só entra no retrospecto depois de visto, para não estragar a surpresa.
    anotar({ duelo: reg.duelo, resposta, papel: reg.papel, eu, rival, disputa: d.disputa });
    limparEndereco();
    telaDuelos({ modo: "online", eu, rival, disputa: d.disputa, pacote: d.pacote, ids: d.ids, reg: atual, resposta }, !visto);
  }

  // Uma linha por adversário: o duelo e, se houver, o pedido de revanche dele.
  function linhasDe(reg) {
    const linhas = [];
    for (const u of duelosDe(reg)) {
      const p = R.comparar(u.eu, u.rival, u.d.disputa).placar;
      if (u.pedido && u.visto) linhas.push({ novo: true, texto: `${u.rival.nome} pediu revanche`, acao: "Jogar", fazer: () => { limparEndereco(); jogarRevanche(u.pedido); } });
      linhas.push(u.visto ? { texto: `Você ${p.a} a ${p.b} ${u.rival.nome}`, acao: "Rever", fazer: () => abrirDuelo(u), chave: `${reg.duelo}:${u.resposta}` }
        : { novo: true, texto: `${u.rival.nome} jogou o seu desafio`, acao: "Ver os duelos", fazer: () => abrirDuelo(u) });
    }
    if (!linhas.length && reg.papel === "a") { const d = R.decodificar(reg.codigo); linhas.push({ texto: `Desafio de ${PACOTES[d.pacote] || "letra inicial"}${R.soClube(d.ids) ? ", só o clube," : ""}${outra(d.disputa) ? `, time ${mais(d.disputa)},` : ""} esperando alguém jogar` }); }
    return linhas;
  }

  // ---------- Retrospecto ----------
  function meuId() {
    let id = ler("eu", null);
    if (!R.ID.test(id)) { id = novoId(); guardar("eu", id); }
    return id;
  }
  const historico = () => ler("historico", []);
  const anotar = (duelo) => { guardar("historico", C.incluir(historico(), { ...duelo, meuId: meuId(), agora: Date.now() })); sincronizar(); };
  const vezes = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  function frase(c) {
    if (c.eu === c.ele) return `Contra ${c.nome}, tudo igual: ${c.eu} a ${c.ele}`;
    return c.eu > c.ele ? `Contra ${c.nome}, ${c.eu} a ${c.ele} para você` : `Contra ${c.nome}, ${c.ele} a ${c.eu} para ${c.nome}`;
  }
  function fraseSequencia({ sequencia: s, nome }) {
    if (s.vezes < 2 || s.quem === "-") return null;
    return s.quem === "a" ? `Você venceu os últimos ${s.vezes} duelos.` : `${nome} venceu os últimos ${s.vezes} duelos.`;
  }

  function telaConfronto(rival) {
    limparEndereco();
    const c = C.resumir(historico(), rival);
    if (!c) return telaInicio();
    const regDe = (e) => registros().find((g) => g.duelo === e.duelo && g.papel === e.papel);
    const dueloDe = (e) => { const reg = regDe(e); return reg && duelosDe(reg).find((u) => u.resposta === e.resposta); };
    const quando = (t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    const ultimos = c.jogos.slice(0, 5).map((e) => {
      // Na partida ao vivo, o duelo e a resposta são a própria sala.
      const u = dueloDe(e), sala = e.duelo === e.resposta && conta.atual() ? e.duelo : null;
      const fim = e.v === "-" ? "Empate" : e.p[0] === e.p[1] ? `${e.v === "a" ? "Você venceu" : `${c.nome} venceu`} no desempate` : e.v === "a" ? "Você venceu" : `${c.nome} venceu`;
      return { texto: `${fim}, ${Math.max(...e.p)} a ${Math.min(...e.p)}${e.m ? `, no ${mais(e.m)}` : ""}, em ${quando(e.t)}`, acao: u || sala ? "Rever" : null, fazer: () => (sala ? (history.replaceState(null, "", linkDe("v", sala)), aoVivo.abrirSala(sala)) : abrirDuelo(u)) };
    });
    const nova = h("div", { class: "pilha" });
    const total = c.jogos.length;
    mostrar(pagina(cabeca("Retrospecto", telaInicio),
      h("div", { class: "placar" }, h("span", { class: "quem" }, "Você"), h("div", { class: "numeros", role: "img", "aria-label": `Vitórias: você ${c.eu}, ${c.nome} ${c.ele}` }, h("b", { class: c.eu < c.ele ? "atras" : null }, Camisa.numero(c.eu)), h("i", { "aria-hidden": "true" }, "x"), h("b", { class: c.ele < c.eu ? "atras" : null }, Camisa.numero(c.ele))), h("span", { class: "quem" }, c.nome)),
      h("p", { class: "resumo" }, [`${vezes(total, "duelo", "duelos")}${c.empates ? `, com ${vezes(c.empates, "empate", "empates")}` : ""}.`, fraseSequencia(c)].filter(Boolean).join(" ")),
      nova,
      h("section", { class: "por-vaga" }, h("h2", null, "Quem ganha em cada posição"), h("ul", null, c.vagas.map((g) => {
        const soma = g.eu + g.ele;
        return h("li", null, h("b", { class: g.eu > g.ele ? "maior" : null }, String(g.eu)), h("div", null, h("span", null, VAGA[g.vaga]),
          h("i", { "aria-hidden": "true", class: soma ? null : "sem", style: { "--eu": soma ? `${(g.eu / soma) * 100}%` : "50%" } })), h("b", { class: g.ele > g.eu ? "maior" : null }, String(g.ele)));
      }))),
      listaDeDuelos(total > 5 ? "Últimos 5 duelos" : "Duelos", ultimos)));
    // A revanche fica presa ao duelo mais recente, para aparecer no site do outro.
    const u = dueloDe(c.jogos[0]);
    if (u && rede.ligada) nova.append(areaOnline({ reg: u.reg, resposta: u.resposta, rival: { ...u.rival, nome: c.nome }, pacote: u.d.pacote, ids: u.d.ids, disputa: u.d.disputa }, "Desafiar de novo"));
    else nova.append(...(c.jogos[0].duelo === c.jogos[0].resposta && conta.atual() ? [h("button", { class: "acao", type: "button", onclick: () => aoVivo.telaCriar() }, "Jogar ao vivo")] : []),
      h("button", { class: `acao${c.jogos[0].duelo === c.jogos[0].resposta && conta.atual() ? " segunda" : ""}`, type: "button", onclick: () => iniciar({ modo: "criar", pacote: PACOTES[ler("pref", {}).pacote] ? ler("pref", {}).pacote : "BR" }) }, "Desafiar com um link novo"));
  }

  const listaDeDuelos = (titulo, linhas) => h("section", { class: "seus-duelos" }, h("h2", null, titulo), h("ul", null, linhas.map((l) =>
    h("li", { class: l.novo ? "novo" : null }, h("span", null, l.texto), l.acao ? h("button", { type: "button", onclick: l.fazer }, l.acao) : null))));

  // Rodapé do resultado: se o outro já vê, e a revanche dos dois lados.
  function areaOnline(jogo, rotulo = "Pedir revanche") {
    const { reg, resposta, rival } = jogo, lado = reg.papel;
    const caixa = h("div", { class: "pilha" });
    const situacao = h("div", { class: "pilha" });
    const pedir = () => { limparEndereco(); iniciar({ modo: "criar", ...igual(jogo), revanche: { duelo: reg.duelo, resposta, lado, nome: rival.nome, bd: reg.bd } }); };
    let pintado = "";
    const pintar = () => {
      const campos = (reg.r || {})[resposta] || {};
      const dele = lerRevanche(campos[lado === "a" ? "vb" : "va"]), meu = lerRevanche(campos["v" + lado]);
      const estado = JSON.stringify([Boolean(dele && !feitoNoLink(dele)), Boolean(meu)]);
      if (estado === pintado) return;
      pintado = estado;
      const itens = [];
      if (dele && !feitoNoLink(dele)) {
        itens.push(h("button", { class: "acao", type: "button", onclick: () => { limparEndereco(); jogarRevanche({ ...dele, bd: reg.bd }); } }, `${rival.nome} pediu revanche. Jogar agora`));
        avisar(`${rival.nome} pediu revanche.`);
      } else if (meu) itens.push(h("p", { class: "nota-local" }, `Você já pediu revanche. O resultado aparece na tela inicial quando ${rival.nome} jogar.`));
      else itens.push(h("button", { class: "acao", type: "button", onclick: pedir }, rotulo), h("p", null, `Você joga cinco sorteios novos e o pedido aparece para ${rival.nome} aqui no site.`));
      caixa.replaceChildren(...itens);
    };
    pintar();
    if (jogo.envio) {
      situacao.replaceChildren(h("p", { role: "status" }, "Enviando o resultado..."));
      jogo.envio.then((ok) => situacao.replaceChildren(...(ok ? [h("p", { role: "status" }, `${rival.nome} já pode ver este resultado no site.`)]
        : [h("p", { role: "status" }, "Sem conexão agora. O resultado vai ser enviado quando você abrir o jogo com internet."), ...compartilhar(`Mandar o resultado para ${rival.nome}`, "O resultado do nosso Duelo 5x5 está aqui:", () => linkDe("r", jogo.codigo), "acao", "Resultado copiado. Cole na conversa.").filter(Boolean)])));
    }
    acompanhar(() => [reg], 8000, pintar);
    return h("div", { class: "pilha" }, situacao, caixa);
  }

  function telaConvite(d) {
    const chave = chaveDe(d), disputa = R.disputaDe(d.disputa);
    const meu = ler("criados", []).includes(chave);
    mostrar(telaDeEntrada({ placa: "Desafio", titulo: meu ? "Este desafio é seu" : `${d.a.nome} desafiou você`, lados: [d.a.nome, meu ? null : "Você"], voltar: telaInicio }, [
      h("div", { class: "quadro-modo compacto" },
        h("h2", null, vence(disputa)),
        h("p", null, EXPLICACAO[disputa])),
      h("p", { class: "sub" }, meu ? "Mande o link para um amigo. Se jogar aqui, você enfrenta o seu próprio time." : R.tipoDe(d.ids) === "letra" ? "Cinco sorteios de letra e posição, 20 segundos para lembrar um jogador em cada um." : `${PACOTES[d.pacote]}: cinco ${R.soClube(d.ids) ? "clubes, vale jogador de qualquer época," : "sorteios,"} 20 segundos para lembrar um jogador em cada um.`),
      meu ? null : campoDeNome(),
      meu ? null : h("p", null, `Vale só a primeira tentativa.${rede.ligada && d.duelo ? ` ${d.a.nome} vai ver o resultado no site.` : ""}`),
      regras()],
      [h("button", { class: "acao grande", type: "button", onclick: () => iniciar({ modo: "desafio", pacote: d.pacote, ids: d.ids, reserva: d.reserva, rival: d.a, disputa: d.disputa, chave, duelo: meu ? undefined : d.duelo, bd: d.bd }) }, meu ? "Jogar mesmo assim" : "Aceitar o desafio")]));
  }

  function telaLinkRuim() {
    mostrar(telaDeEntrada({ placa: "Desafio", titulo: "Este link veio incompleto", voltar: telaInicio, rotulo: "Fechar" },
      [h("p", null, "Recarregue a página. Se continuar, peça para mandarem de novo, copiando o endereço inteiro.")], [h("button", { class: "acao grande", type: "button", onclick: telaInicio }, "Ir para o início")]));
  }

  // ---------- Início ----------
  const listaDeRegras = () => h("ul", { class: "regras" },
      h("li", null, "Seu time tem 1 goleiro, 1 defensor (zagueiro ou lateral), 2 meias e 1 atacante."),
      h("li", null, "Vale quem jogou pelo clube em qualquer momento daquela época. Só vale jogador da lista. Errar custa 5 segundos; se não lembrar, dá para passar e deixar a vaga vazia."),
      h("li", null, "Em “Só o clube” não há época: vale qualquer jogador da história do clube, com a nota da melhor fase dele ali."),
      h("li", null, "Em “Letra inicial” vem uma letra e uma posição, como R e defensor. Vale jogador de qualquer clube, pelo nome que aparece na nossa lista, com a nota da melhor fase dele."),
      h("li", null, "Em “Maletas” são cinco maletas por rodada, todas com jogadores da mesma posição e do mesmo tema. Em “Mudar” dá para escolher jogadores famosos, variados ou raros, pelas visitas de cada um na Wikipédia em português. Um escolhe a posição e abre uma, depois o outro abre outra, e na rodada seguinte a ordem se inverte. Depois que os dois abrirem, cada um pode trocar de maleta uma vez por rodada, primeiro quem começou. Ao vivo há tempo para cada jogada: se ele acabar, o jogo escolhe por você. Ao vivo também dá para desafiar o grupo com maletas, valendo troféus."),
      h("li", null, "Craque tem nota alta. Nome que pouca gente lembra ganha 4 ou 8 pontos de bônus."),
      h("li", null, "Vence quem ganhar mais duelos por posição. Vaga vazia perde. Empate se decide na força somada e depois no tempo."),
      h("li", null, "No mais alto, no mais baixo e no mais velho, a nota não conta e não há bônus. Vale a altura, ou a idade no último ano da época."),
      h("li", null, "As notas são opinião do jogo. Alturas e idades vêm da Wikidata e podem ter erro. Projeto de fã, sem ligação com clubes, ligas ou jogadores."));
  const regras = () => h("details", { class: "lembrar" }, h("summary", null, "Como funciona"), listaDeRegras());

  const ICONES_DE = { contra: { vivo: "vivo", amigo: "amigo", pc: "pc" }, disputa: { forca: "forca", alto: "alto", baixo: "baixo", velho: "velho" }, tipo: { epoca: "dia", clube: "camisa", letra: "letra", maletas: "maleta" } };

  // Sem época não há idade. As maletas usam o ano de nascimento (Regras.DISPUTAS.antigo).
  const semVelho = (tipo) => tipo === "clube" || tipo === "letra";
  const disputaDaPartida = (pref) => (pref.tipo === "maletas" && pref.disputa === "velho" ? "antigo" : pref.disputa);

  function preferencias() {
    const pref = { pacote: "BR", nivel: "normal", disputa: "forca", tipo: "epoca", ...ler("pref", {}) };
    if (!TIPOS[pref.tipo]) pref.tipo = "epoca";
    if (!PACOTES[pref.pacote]) pref.pacote = "BR";
    if (!NIVEIS[pref.nivel]) pref.nivel = "normal";
    pref.disputa = R.disputaDe(pref.disputa);
    pref.fama = M.famaDe(pref.fama);
    if (semVelho(pref.tipo) && pref.disputa === "velho") pref.disputa = "forca";
    return pref;
  }

  // As opções da partida, em uma folha que sobe por cima da tela inicial.
  function abrirRegras(pref, aoMudar) {
    const mudar = (k) => (v) => { pref[k] = v; guardar("pref", pref); aoMudar(); };
    const disputas = h("div"), sorteios = h("div"), sobre = h("p", { class: "sobre-o-modo", role: "status" });
    const pintarDisputas = () => {
      const { velho, ...semIdade } = DISPUTAS;
      if (semVelho(pref.tipo) && pref.disputa === "velho") mudar("disputa")("forca");
      disputas.replaceChildren(escolha("Vence o time mais", "disputa", semVelho(pref.tipo) ? semIdade : { ...semIdade, velho }, pref.disputa, mudar("disputa"), ICONES_DE.disputa));
      sorteios.replaceChildren(...(DE_CLUBE[pref.tipo] ? [escolha("Sorteios", "pacote", PACOTES, pref.pacote, mudar("pacote"))] : []));
      sorteios.hidden = !DE_CLUBE[pref.tipo];
      nivel.hidden = pref.contra !== "pc";
      fama.hidden = pref.tipo !== "maletas";
      sobre.textContent = SOBRE_O_TIPO[pref.tipo];
    };
    const nivel = h("div", null, escolha("Nível do computador", "nivel", NIVEIS, pref.nivel, mudar("nivel")));
    const fama = h("div", null, escolha("Jogadores nas maletas", "fama", Object.fromEntries(Object.entries(M.FAMAS).map(([k, f]) => [k, f.rotulo])), pref.fama, mudar("fama")));
    pintarDisputas();
    const folha = h("dialog", { class: "folha", "aria-label": "Regras da partida", onclose: () => folha.remove(), onclick: (e) => { if (e.target === folha) folha.close(); } },
      h("div", { class: "folha-dentro" }, h("div", { class: "modos" }, escolha("Modo de jogo", "tipo", TIPOS, pref.tipo, (v) => { mudar("tipo")(v); pintarDisputas(); }, ICONES_DE.tipo), sobre),
        disputas, sorteios, fama, nivel,
        h("button", { class: "acao", type: "button", onclick: () => folha.close() }, "Pronto")));
    aoSair.push(() => folha.remove());
    document.body.append(folha);
    folha.showModal();
  }

  // Quem joga, a arena e os troféus. Sem conta, o convite para entrar.
  function placaDoJogador(retorno, aoSaber) {
    const eu = conta.atual(), caixa = h("div", { class: "placa" });
    const camisa = h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini(CASA, 10));
    if (!eu) {
      caixa.append(h("div", { class: "jogador" }, camisa, h("span", null, h("b", null, ler("nome", "") || "Visitante"), h("small", null, conta.ligada ? "Entre para valer troféus" : "Várzea"))),
        ...(conta.ligada ? [botaoEntrar("entrar", "Entrar", retorno)] : []), botaoDeSom());
      return caixa;
    }
    // Os troféus de arena são os do modo Competir. O início abre com o último total visto e confere no banco.
    const arena = h("small"), total = h("b");
    const trofeusBtn = h("button", { class: "trofeus", type: "button", onclick: () => compTela.telaCompetir() }, icone("trofeu"), total);
    const pintar = (t) => {
      const nome = window.Trofeus.arenaDe(t).nome;
      arena.textContent = `Arena ${nome}`;
      total.textContent = String(t);
      trofeusBtn.setAttribute("aria-label", `${t} troféus de arena. Abrir o Competir`);
      aoSaber(nome);
    };
    const guardado = ler("compEu", null);
    if (guardado && guardado.uid === eu.uid) pintar(guardado.t);
    else { arena.textContent = "Minha conta"; trofeusBtn.setAttribute("aria-label", "Troféus"); }
    caixa.append(h("button", { class: "jogador", type: "button", "aria-label": `Minha conta: ${eu.nome}`, onclick: telaConta }, camisa, h("span", null, h("b", null, eu.nome), arena)), trofeusBtn, botaoDeSom());
    competitivo.estado().then((s) => { if (s.ok && caixa.isConnected && conta.atual() && conta.atual().uid === s.uid) pintar(s.t); }, () => {});
    return caixa;
  }

  // O último time de quem joga neste aparelho, em pé na quadra. Quem nunca jogou vê a pergunta do jogo.
  function naQuadraDoInicio(pref) {
    const guardado = ler("ultimoTime", null);
    const time = Array.isArray(guardado) ? guardado.filter((j) => j && R.FORMACAO.includes(j.v) && typeof j.n === "string" && S(j.s)) : [];
    if (time.length) return h("ul", { class: "em-campo", "aria-label": "Seu último time" }, vagasDe(time).map(({ i, v, j }) => h("li", { class: `vaga-${i}` }, botao(i, veste(j)), h("span", null, j ? j.n : VAGA[v]))));
    if (pref.tipo === "letra" || pref.tipo === "maletas") return h("div", { class: "estreia" }, h("p", { class: "pergunta" }, pref.tipo === "letra" ? "Qual craque começa com R?" : "Quem está na maleta?"),
      h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini(CASA, pref.tipo === "letra" ? "R" : "?")), h("p", { class: "legenda" }, TIPOS[pref.tipo]));
    const l = [...(pref.tipo === "clube" ? R.clubes : R.sorteios).values()].filter((s) => s.pacote === pref.pacote), s = l[Math.floor(Math.random() * l.length)];
    return h("div", { class: "estreia" }, h("p", { class: "pergunta" }, "Quem vestiu esta camisa?"),
      h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini(camisaDe(s.id), "?")), h("p", { class: "legenda" }, `${s.clube}, ${epoca(s)}`));
  }

  function telaInicio() {
    limparEndereco();
    const pref = preferencias(), online = conta.ligada && banco.ligado;
    const CONTRA = { ...(online ? { vivo: "Ao vivo" } : {}), amigo: "Um amigo", pc: "Computador" };
    if (!CONTRA[pref.contra]) pref.contra = "pc";
    const retorno = h("p", { class: "recado-do-jogo", role: "status" });
    const novidades = h("div"), revanche = h("div"), desafios = h("div");
    const regra = h("b"), detalhe = h("small");
    const pintarRegra = () => {
      regra.textContent = TIPOS[pref.tipo];
      detalhe.textContent = [vence(pref.disputa), DE_CLUBE[pref.tipo] ? PACOTES[pref.pacote] : pref.tipo === "maletas" ? `jogadores ${M.FAMAS[pref.fama].rotulo.toLowerCase()}` : null, pref.contra === "pc" ? `nível ${NIVEIS[pref.nivel].toLowerCase()}` : null].filter(Boolean).join(", ");
    };
    // Nem todo modo serve para todo adversário: vale o que a pessoa escolheu por último, e o outro acompanha.
    if (!CONTRA_DE[pref.tipo].includes(pref.contra)) pref.tipo = "epoca";
    let naQuadra = naQuadraDoInicio(pref);
    const pintarQuadra = () => { const nova = naQuadraDoInicio(pref); naQuadra.replaceWith(nova); naQuadra = nova; };
    const trocarContra = (v) => {
      pref.contra = v;
      retorno.textContent = "";
      if (!CONTRA_DE[pref.tipo].includes(v)) {
        retorno.textContent = `${TIPOS[pref.tipo]} não vale em “${CONTRA[v]}”. Mudamos para ${TIPOS.epoca}.`;
        pref.tipo = "epoca";
        pintarQuadra();
      }
      guardar("pref", pref);
      pintarRegra();
    };
    const mudouModo = () => {
      if (!CONTRA_DE[pref.tipo].includes(pref.contra)) {
        const antes = CONTRA[pref.contra];
        pref.contra = CONTRA_DE[pref.tipo].find((c) => CONTRA[c]);
        retorno.textContent = `${TIPOS[pref.tipo]} não vale em “${antes}”. Mudamos para ${CONTRA[pref.contra]}.`;
        guardar("pref", pref);
        document.querySelector(`.comando input[value="${pref.contra}"]`).checked = true;
      }
      pintarRegra();
      pintarQuadra();
    };
    pintarRegra();
    const escolhas = () => ({ pacote: pref.pacote, disputa: disputaDaPartida(pref), tipo: pref.tipo, fama: pref.fama });
    const jogar = () => (pref.contra === "vivo" ? aoVivo.telaCriar({ pacote: pref.pacote, disputa: pref.disputa, tipo: pref.tipo, fama: pref.fama })
      : pref.contra === "pc" ? iniciar({ modo: "pc", nivel: pref.nivel, ...escolhas() }) : iniciar({ modo: "criar", ...escolhas() }));
    const noGrupo = h("div", { class: "atalho-grupo" });
    // O fundo é o cenário da arena que o topo escreve. Sem conta, sem grupo ou sem saber ainda, a Várzea.
    const cenario = Cena.ginasio(marca()), porArena = arenas.noInicio(cenario), inicial = window.Trofeus.ARENAS[0].nome;
    porArena(inicial);
    const saberGrupo = (g) => noGrupo.replaceChildren(...(g && online ? [h("button", { class: "atalho", type: "button", onclick: () => aoVivo.telaCriar({ grupo: g.gid }) }, icone("trofeu"), h("span", null, "Desafiar o grupo"))] : []));

    mostrar(h("div", { class: "tela lobby" },
      h("div", { class: "campo-do-inicio" }, cenario,
        h("h1", { class: "so-leitor" }, "Duelo 5x5"),
        placaDoJogador(retorno, porArena), retorno,
        arenas.botaoDoInicio(),
        // "Como jogar" fica na mureta: a barra de baixo não cabe cinco lugares em 320 px.
        h("button", { class: "quadrado ajuda-do-inicio", type: "button", "aria-label": "Como jogar", onclick: () => { limparEndereco(); telaAjuda(); } }, "?"),
        naQuadra,
        h("div", { class: "atalhos-do-inicio" }, turma.atalhoDoDia(retorno), noGrupo)),
      h("div", { class: "comando" },
        h("div", { class: "chamados" }, online ? [aoVivo.voltarParaSala(), maletasVivo.voltarParaSala()] : null, revanche, desafios, novidades),
        escolha("Contra quem", "contra", CONTRA, pref.contra, trocarContra, ICONES_DE.contra),
        h("button", { class: "regra", type: "button", onclick: () => abrirRegras(pref, mudouModo) }, h("span", null, regra, detalhe), h("span", { class: "mudar" }, "Mudar", icone("mudar"))),
        h("button", { class: "acao grande", type: "button", onclick: jogar }, "Jogar"))));
    menu("jogar");
    aoTrocarConta(telaInicio);
    // O atalho "Desafiar o grupo" leva ao primeiro grupo da pessoa.
    if (online && conta.atual()) turma.meus().then(({ grupos }) => { if (noGrupo.isConnected) saberGrupo(grupos[0]); }, () => {});
    aoVivo.avisarRevanche(revanche);
    aoVivo.avisarDesafios(desafios);
    listarDuelos((l) => novidades.replaceChildren(...(l.novas.length ? [listaDeDuelos("Novidades", l.novas)] : [])));
  }

  // Mantém em dia as listas dos duelos por link: o que é novo, o placar com cada pessoa e o resto.
  function listarDuelos(pintarCom) {
    const meus = () => (rede.ligada ? registros().filter((g) => g.papel === "b" || g.enviado).slice(0, 12) : []);
    const pintar = () => {
      const linhas = meus().flatMap(linhasDe), contados = new Set(C.limpar(historico()).map((e) => `${e.duelo}:${e.resposta}`));
      pintarCom({
        novas: linhas.filter((l) => l.novo),
        gente: C.rivais(historico()).slice(0, 10).map((c) => ({ texto: frase(c), acao: "Abrir", fazer: () => telaConfronto(c.rival) })),
        // Quem já tem retrospecto aparece uma vez só, com o placar geral.
        outras: linhas.filter((l) => !l.novo && !contados.has(l.chave)).slice(0, 10),
      });
    };
    repintar = pintar;
    pintar();
    if (meus().length) acompanhar(meus, 20000, pintar);
  }

  function telaRetrospecto() {
    const caixa = h("div", { class: "pilha" });
    mostrar(pagina(cabeca("Retrospecto"), caixa));
    menu("retrospecto");
    aoTrocarConta(telaRetrospecto);
    listarDuelos(({ novas, gente, outras }) => caixa.replaceChildren(...[["Novidades", novas], ["Contra cada pessoa", gente], [gente.length ? "Outros duelos" : "Seus duelos", outras]].filter(([, l]) => l.length).map((x) => listaDeDuelos(...x)),
      ...(novas.length || gente.length || outras.length ? [] : [vazio("Você ainda não duelou com ninguém. Depois do primeiro duelo, o placar entre vocês aparece aqui.", "Retrospecto"),
        h("button", { class: "acao", type: "button", onclick: () => iniciar({ modo: "criar", ...(({ pacote, disputa, tipo }) => ({ pacote, disputa, tipo: CONTRA_DE[tipo].includes("amigo") ? tipo : "epoca" }))(preferencias()) }) }, "Desafiar um amigo")])));
  }

  function telaAjuda() {
    const contar = h("input", { type: "checkbox", onchange: () => { visitas.ligar(contar.checked); avisar(contar.checked ? "Contagem de visitas ligada." : "Contagem de visitas desligada."); } });
    contar.checked = visitas.ligada();
    mostrar(pagina(cabeca("Como jogar", telaInicio, "Início", botaoDeSom()),
      h("p", null, "Você tem 20 segundos por sorteio para lembrar quem jogou naquele clube. Monte um time de cinco e dispute posição por posição."),
      h("section", { class: "bloco" }, listaDeRegras()),
      h("section", { class: "bloco" }, h("label", { class: "caixa-aceite" }, contar, h("span", null, "Ajudar a contar visitas", h("small", null, "Contamos quantos aparelhos voltam, sem saber quem é.")))),
      h("p", { class: "rodape" }, h("a", { href: "termos.html" }, "Termos de uso"), h("a", { href: "privacidade.html" }, "Privacidade"))));
    menu();
  }

  // ---------- Conta (opcional) ----------
  // Ao mudar os termos, subir a versão: quem já tem conta aceita de novo antes de usar o que mudou (garantirTermos).
  const TERMOS_V = 7;
  // Só troca de pessoa ou de nome redesenha a tela. O aceite de termos novos não: apagaria o que está em andamento nela.
  const aoTrocarConta = (f) => {
    const quem = (eu) => (eu ? `${eu.uid} ${eu.nome}` : "");
    let antes = quem(conta.atual());
    aoSair.push(conta.aoMudar((eu) => { if (quem(eu) !== antes) { antes = quem(eu); f(eu); } }));
  };

  // Junta o histórico do aparelho com o da conta. Se falhar, a próxima partida ou visita tenta de novo.
  let juntando = null, maisUma = false;
  function sincronizar() {
    if (!conta.atual()) return;
    if (juntando) { maisUma = true; return; }
    juntando = juntar().finally(() => { juntando = null; if (maisUma) { maisUma = false; sincronizar(); } });
  }
  async function juntar() {
    const { uid } = conta.atual(), r = await banco.ler(`historico/${uid}`);
    // Enquanto o banco respondia, outra pessoa pode ter entrado neste aparelho.
    if (!r.ok || !conta.atual() || conta.atual().uid !== uid) return;
    const antes = JSON.stringify(historico()), { lista, enviar } = C.juntar(historico(), r.valor);
    guardar("historico", lista);
    if (repintar && JSON.stringify(lista) !== antes) repintar();
    await banco.gravar(Object.fromEntries(Object.entries(enviar).map(([k, v]) => [`historico/${uid}/${k}`, v])));
  }

  // Botão que abre a janela do Google. O recado de erro já vem pronto de conta.js.
  function botaoEntrar(classe, rotulo, retorno) {
    const b = h("button", { class: classe, type: "button", onclick: async () => {
      b.disabled = true;
      retorno.textContent = "Abrindo o Google...";
      try { retorno.textContent = (await conta.entrar()) ? "" : "Nenhuma conta foi criada."; }
      catch (e) { retorno.textContent = e.message; }
      b.disabled = false;
    } }, rotulo);
    return b;
  }
  // No fim de um duelo com amigo, para quem ainda não entrou.
  function convidarParaConta(duelo) {
    if (!conta.ligada || conta.atual()) return null;
    const retorno = h("p", { role: "status" });
    const caixa = h("div", { class: "nota-local" }, h("p", null, "Seu retrospecto está só neste aparelho."), botaoEntrar("leve", "Entrar para salvar meu histórico", retorno), retorno);
    aoTrocarConta((eu) => { if (eu) caixa.replaceChildren(h("p", { role: "status" }, C.limpar(historico()).some((e) => e.duelo === duelo) ? "Pronto. Seu histórico fica salvo na sua conta."
      : "Você entrou. Este duelo ficou com a conta que já usava este aparelho; os próximos ficam na sua.")); });
    return caixa;
  }

  // Aparece por cima da tela, depois da janela do Google e só na primeira vez. Devolve { nome, v } ou null.
  function pedirAceite() {
    return new Promise((pronto) => {
      const erro = h("p", { class: "recado erro", role: "alert", hidden: true });
      // Se outra conta já entrou aqui, o nome guardado é daquela pessoa.
      const nome = h("input", { class: "campo-nome", type: "text", maxlength: 24, autocomplete: "off", value: ler("dono", null) ? "" : ler("nome", "") });
      const aceito = h("input", { type: "checkbox" });
      const fora = (href, texto) => h("a", { href, target: "_blank", rel: "noopener" }, texto);
      let resposta = null;
      const criar = () => {
        const limpo = R.limparNome(nome.value);
        erro.hidden = false;
        if (!limpo) { erro.textContent = "Escolha um nome para o jogo."; return nome.focus(); }
        if (!aceito.checked) { erro.textContent = "Para criar a conta, marque a caixa acima."; return aceito.focus(); }
        resposta = { nome: limpo, v: TERMOS_V };
        janela.close();
      };
      const janela = h("dialog", { class: "aceite", "aria-labelledby": "titulo-aceite", onclose: () => { janela.remove(); pronto(resposta); } }, h("div", { class: "pilha" },
        h("h2", { id: "titulo-aceite" }, "Criar sua conta"),
        h("label", { class: "rotulo" }, "Seu nome no jogo", nome),
        h("p", null, "É o que seus adversários veem. A conta guarda esse nome, o resultado dos seus duelos e, se você participar de grupos ou rankings, seus pontos e times. O jogo não copia seu e-mail, nome ou foto do Google."),
        h("label", { class: "caixa-aceite" }, aceito, h("span", null, "Tenho 18 anos ou mais e aceito os ", fora("termos.html", "Termos"), " e a ", fora("privacidade.html", "Política de Privacidade"), ".")),
        erro,
        h("button", { class: "acao", type: "button", onclick: criar }, "Criar conta"),
        h("button", { class: "leve", type: "button", onclick: () => janela.close() }, "Cancelar")));
      document.body.append(janela);
      janela.showModal();
    });
  }

  // Quem criou a conta com termos antigos aceita os novos antes de usar grupos e rankings. Devolve true se pode seguir.
  function garantirTermos() {
    const eu = conta.atual();
    if (!eu || eu.termos >= TERMOS_V) return Promise.resolve(Boolean(eu));
    return new Promise((pronto) => {
      let aceitou = false;
      const erro = h("p", { class: "recado erro", role: "alert", hidden: true }), aceito = h("input", { type: "checkbox" });
      const fora = (href, texto) => h("a", { href, target: "_blank", rel: "noopener" }, texto);
      const falhar = (texto) => { erro.hidden = false; erro.textContent = texto; };
      const aceitar = h("button", { class: "acao", type: "button", onclick: async () => {
        if (!aceito.checked) { falhar("Para continuar, marque a caixa acima."); return aceito.focus(); }
        aceitar.disabled = true;
        aceitou = await conta.aceitarTermos(TERMOS_V);
        aceitar.disabled = false;
        if (aceitou) janela.close(); else falhar("Não deu certo agora. Confira a internet e tente de novo.");
      } }, "Aceitar e continuar");
      const janela = h("dialog", { class: "aceite", "aria-labelledby": "titulo-termos", onclose: () => { janela.remove(); pronto(aceitou); } }, h("div", { class: "pilha" },
        h("h2", { id: "titulo-termos" }, "Os termos mudaram"),
        h("p", null, "Seus grupos agora podem assistir a qualquer partida sua e torcer, menos o desafio do dia e os duelos por link. O grupo do seu adversário também pode ver seu nome no jogo e suas escolhas. Quem torce aparece com nome para quem joga. Para desligar, use Minha conta."),
        h("p", null, "Também vale o modo competitivo: os troféus de arena não zeram, sair sem terminar conta como derrota e o adversário pode ser um desconhecido ou um robô. Se você aparecer no ranking, quem tem conta vê suas partidas guardadas."),
        h("label", { class: "caixa-aceite" }, aceito, h("span", null, "Aceito os novos ", fora("termos.html", "Termos"), " e a ", fora("privacidade.html", "Política de Privacidade"), ".")),
        erro, aceitar, h("button", { class: "leve", type: "button", onclick: () => janela.close() }, "Agora não")));
      document.body.append(janela);
      janela.showModal();
    });
  }

  function telaConta() {
    const eu = conta.atual();
    if (!eu) return telaInicio();
    const nome = h("input", { class: "campo-nome", type: "text", maxlength: 24, autocomplete: "off", value: eu.nome });
    const retorno = h("p", { role: "status" }), retornoApagar = h("p", { role: "alert" });
    const salvarNome = async () => {
      if (!R.limparNome(nome.value)) { retorno.textContent = "Escolha um nome para o jogo."; return; }
      retorno.textContent = "Salvando...";
      const ok = await conta.renomear(nome.value);
      // Nos grupos o nome é uma cópia. Se falhar aqui, salvar de novo resolve.
      const nosGrupos = ok && await turma.renomear(conta.atual().nome).then(() => true, () => false);
      if (ok) nome.value = conta.atual() ? conta.atual().nome : nome.value;
      retorno.textContent = ok && !nosGrupos ? "Nome salvo na conta, mas não nos seus grupos. Toque em Salvar nome de novo." : ok ? "Nome salvo. Vale para os próximos duelos e para os seus grupos." : "Não deu para salvar agora. Confira a internet e tente de novo.";
    };
    const apagar = h("button", { class: "acao segunda perigo", type: "button", onclick: async () => {
      apagar.disabled = true;
      retornoApagar.textContent = "Confirme na janela do Google...";
      try { if (await conta.apagar()) avisar("Conta apagada."); }
      catch (e) { retornoApagar.textContent = e.message; }
      apagar.disabled = false;
    } }, "Apagar minha conta para sempre");
    // Marcado de fábrica: só quem desmarca deixa de ser assistido.
    const deixar = h("input", { type: "checkbox" }), retornoDeixar = h("p", { role: "status" });
    deixar.checked = !eu.fechada;
    deixar.addEventListener("change", async () => {
      deixar.disabled = true;
      const fechar = !deixar.checked, ok = await conta.fechar(fechar).catch(() => false);
      if (!ok) deixar.checked = fechar;
      retornoDeixar.textContent = !ok ? "Não deu para salvar agora. Confira a internet e tente de novo." : fechar ? "Salvo. Ninguém mais vê suas partidas ao vivo." : "Salvo. Seus grupos podem assistir às suas partidas.";
      deixar.disabled = false;
    });
    const guardado = ler("compEu", null), meus = guardado && guardado.uid === eu.uid ? guardado.t : 0;
    mostrar(pagina(cabeca("Minha conta", telaInicio),
      h("div", { class: "cracha" }, h("span", { class: "peca", "aria-hidden": "true" }, Camisa.mini(CASA, 10)), h("div", null, h("b", null, eu.nome), h("p", null, meus ? `Arena ${window.Trofeus.arenaDe(meus).nome}, com ${vezes(meus, "troféu", "troféus")}` : "Sem troféus ainda"))),
      h("p", null, "Seu histórico fica salvo aqui e aparece em qualquer aparelho em que você entrar."),
      h("label", { class: "rotulo" }, "Seu nome no jogo", nome),
      h("button", { class: "acao", type: "button", onclick: salvarNome }, "Salvar nome"), retorno,
      h("section", { class: "bloco" }, h("label", { class: "caixa-aceite" }, deixar, h("span", null, "Meus grupos podem assistir às minhas partidas")), retornoDeixar),
      h("button", { class: "acao segunda", type: "button", onclick: () => conta.sair() }, "Sair da conta"),
      h("p", null, "Ao sair, os duelos que já estão neste aparelho continuam nele."),
      h("details", { class: "lembrar" }, h("summary", null, "Apagar minha conta"), h("div", { class: "pilha" },
        h("p", null, "Apaga seu login, seu nome, seu histórico, seus pontos e times nos grupos e a lista de duelos deste aparelho. Não dá para desfazer. Continuam existindo os duelos por link e o que seus adversários já têm."), apagar, retornoApagar)),
      h("p", { class: "rodape" }, h("a", { href: "termos.html" }, "Termos de uso"), h("a", { href: "privacidade.html" }, "Privacidade"))));
    aoTrocarConta((agora) => { if (!agora || agora.uid !== eu.uid) telaInicio(); });
  }

  const partidaValida = (p) => Boolean(p && Array.isArray(p.ids) && p.ids.every(S) && S(p.atual) && Array.isArray(p.time) && p.time.every((j) => S(j.s) && (j.x || S(j.s).jogadores.has(j.n))) && ["modo", "girar", "jogando", "resposta"].includes(p.fase));
  function partidaSalva() {
    const p = ler("partida", null);
    return partidaValida(p) ? p : null;
  }

  function abrir() {
    // O link de divulgação abre a tela inicial. A origem já foi anotada.
    if (location.hash === window.Medida.DIVULGACAO) limparEndereco();
    const salva = partidaSalva();
    const convite = /^#g=([a-z0-9]{22})$/.exec(location.hash);
    if (convite) return turma.telaConviteDeGrupo(convite[1]);
    const sala = /^#v=([a-z0-9]{22})$/.exec(location.hash);
    if (sala) return aoVivo.abrirSala(sala[1]);
    const deMaletas = /^#m=([a-z0-9]{22})$/.exec(location.hash);
    if (deMaletas) return maletasVivo.abrirSala(deMaletas[1]);
    const m = /^#([dnr])=([^.]+)(?:\.([a-z0-9]{22}))?$/.exec(location.hash);
    if (!m) {
      if (salva) { P = salva; return telaRodada(); }
      if (location.hash.length < 2 && maletas.retomar()) return;
      return location.hash.length > 1 ? telaLinkRuim() : telaInicio();
    }
    const d = R.decodificar(m[2]);
    if (!d || (m[1] === "r") !== Boolean(d.b)) return telaLinkRuim();
    if (m[1] === "r") return telaDuelos({ eu: d.a, rival: d.b, neutro: true, disputa: d.disputa, pacote: d.pacote, ids: d.ids }, true);
    d.duelo = m[3];
    if (m[1] === "n") d.bd = 2;
    const chave = chaveDe(d);
    if (salva && salva.chave === chave) { P = salva; return telaRodada(); }
    const feito = ler("feitos", {})[chave];
    const f = feito && R.decodificar(feito);
    if (f && f.b) {
      const reg = rede.ligada && registros().find((g) => g.papel === "b" && g.duelo === d.duelo);
      return telaDuelos({ modo: "desafio", eu: f.b, rival: f.a, disputa: f.disputa, pacote: f.pacote, ids: f.ids, codigo: feito, reg, resposta: reg && reg.resposta }, false);
    }
    telaConvite(d);
  }
  // Continua a partida guardada, se houver.
  const retomar = () => { const salva = partidaSalva(); if (salva) { P = salva; telaRodada(); } return Boolean(salva); };
  const vagasDe = (lista) => {
    const copia = lista.slice();
    return R.FORMACAO.map((v, i) => {
      const k = copia.findIndex((j) => j.v === v);
      return { i, v, j: k >= 0 ? copia.splice(k, 1)[0] : null };
    });
  };
  const trofeus = window.Trofeus.criar({ banco, ler, guardar });
  const competitivo = window.Competitivo.criar({ banco, pessoa: () => conta.atual(), ler, guardar, marca: window.Trofeus.marcaDaBase, julgarSala: (sala) => aoVivo.lerResultado(sala) });
  // "Jogar contra o computador" da aba Competir, para quem não tem conta: as últimas escolhas de quem joga.
  const jogarComputador = () => { const p = preferencias(); iniciar({ modo: "pc", nivel: p.nivel, pacote: p.pacote, disputa: disputaDaPartida(p), tipo: p.tipo, fama: p.fama }); };
  const compTela = window.CompetitivoTela.criar({ h, icone, cabeca, pagina, mostrar, menu, conta, botaoEntrar, aoTrocarConta, quandoSair: (f) => aoSair.push(f), limparEndereco, ler, guardar, som, comp: competitivo, garantirTermos, iniciarComp, continuarComp, jogarComputador,
    desenho: window.ArenasTela.desenho, estreia: window.ArenasTela.estreia, festejar: window.ArenasTela.festejar, barraDeTrofeus: (...x) => aoVivo.barraDeTrofeus(...x), busca: () => aoVivo.busca, abrirSalaComp: (sala, lado) => aoVivo.irParaSala(sala, lado) });
  const assistir = window.AssistirTela.criar({ h, cabeca, pagina, botao, vestir, veste, mostrar, avisar, quandoSair: (f) => aoSair.push(f), aCada, ler, telaDuelos, conta, banco, bancoUrl: window.DUELO_BANCO, rotuloDe, vence, VAGA, desenharMaletas: (...x) => maletas.desenharMaletas(...x), garantirTermos });
  const turma = window.GruposTela.criar({ h, numero, cabeca, pagina, vazio, telaDeEntrada, Cena, medalha, barraDeTrofeus: (...x) => aoVivo.barraDeTrofeus(...x), mostrar, avisar, quandoSair: (f) => aoSair.push(f), ler, guardar, escolha, iniciar, retomar, telaInicio, limparEndereco, compartilhar, linkDe, quemDava, contestados,
    quadraDe: (time) => Quadra.desenhar(h, naQuadra(R.escalar(time)), { compacta: true, forca: true, botao }), conta, banco, botaoEntrar, aoTrocarConta, garantirTermos, menu, icone, trofeus, jogarAoVivo: (gid) => aoVivo.telaCriar({ grupo: gid }), avisarDesafios: (...x) => aoVivo.avisarDesafios(...x), avisarPartidas: assistir.partidas });
  const aoVivo = window.VivoTela.criar({ h, visitas, camisaDaCasa, vestir, botao, cabeca, pagina, entrada, Cena, icone, som, calmo, ICONES_DE, mostrar, avisar, quandoSair: (f) => aoSair.push(f), depois, aCada, ler, guardar, escolha, telaInicio, telaDuelos, limparEndereco, compartilhar, linkDe, conta, banco, bancoUrl: window.DUELO_BANCO, botaoEntrar, aoTrocarConta, garantirTermos, TIPOS, PACOTES, DISPUTAS, EXPLICACAO, rotuloDe, deOnde, veste, semVelho, VAGA, CAMISA, mais, vence, vagasDe, anotar, trofeus, meusGrupos: turma.meus, telaTrofeus: turma.telaTrofeus, abrirMaletas: (sala) => maletasVivo.abrirSeFor(sala), maletas: () => maletasVivo, sinalDaPartida: assistir.sinal, linhaDeAssistir: assistir.linhaDeAssistir, competitivo, compTela: () => compTela });

  const arenas = window.ArenasTela.criar({ h, icone, cabeca, pagina, mostrar, avisar, quandoSair: (f) => aoSair.push(f), limparEndereco, telaInicio, conta, botaoEntrar, aoTrocarConta, competitivo, telaCompetir: () => compTela.telaCompetir(), barraDeTrofeus: aoVivo.barraDeTrofeus });

  const maletas = window.MaletasTela.criar({ h, visitas, botao, icone, Cena, Camisa, VAGA, NIVEIS, EXPLICACAO, som, mostrar, avisar, depois, ler, guardar, quadrado, marca, botaoDeSom, vence, mais, telaInicio, telaDuelos,
    vitrine: { linha: (f) => assistir.linhaDeAssistir(f), mostrar: paraVitrine, fechar: fecharVitrine, aoFim: aoFimDe } });
  const maletasVivo = window.MaletasVivoTela.criar({ h, visitas, icone, som, entrada, escolha, aoVivo, mostrar, avisar, quandoSair: (f) => aoSair.push(f), aCada, ler, guardar, telaInicio, telaDuelos, limparEndereco, compartilhar, linkDe, conta, banco, bancoUrl: window.DUELO_BANCO, botaoEntrar, aoTrocarConta, garantirTermos, vence, EXPLICACAO, anotar, mesaDeJogo: maletas.mesaDeJogo, sinalDaPartida: assistir.sinal, linhaDeAssistir: assistir.linhaDeAssistir });

  const emDia = () => { rede.reenviar(); sincronizar(); turma.reenviar(); aoVivo.reenviar(); competitivo.reenviar().then(retomarComp, () => {}); };
  conta.aoMudar(emDia);
  emDia();
  addEventListener("online", emDia);
  addEventListener("hashchange", () => { P = null; abrir(); });
  abrir();
})();
