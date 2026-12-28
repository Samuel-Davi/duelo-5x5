// A tela de jogadores. Os números e as buscas vêm de base.js; aqui é só desenho.
(function () {
  "use strict";
  const base = Base.criar(Regras, Maletas, APELIDOS);
  const R = Regras, { VAGAS } = base;
  const NOME_VAGA = { GOL: "Goleiros", DEF: "Defensores", MEI: "Meias", ATA: "Atacantes" };
  const $ = (id) => document.getElementById(id);

  // Elemento com atributos e filhos. Texto entra sempre como texto, nunca como HTML.
  function h(tag, atributos, ...filhos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(atributos || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...filhos.flat().filter((f) => f != null && f !== false));
    return el;
  }
  const botao = (texto, aoClicar, classe) => h("button", { type: "button", class: classe, onclick: aoClicar }, texto);
  const avisar = (texto) => { $("aviso").textContent = ""; setTimeout(() => ($("aviso").textContent = texto), 30); };

  // ---------- Anotações ----------
  // Ficam só neste navegador. O nome da chave não se mistura com o do jogo.
  const CHAVE = "duelo5x5-jogadores:faltam";
  const ler = (chave) => { try { const l = JSON.parse(localStorage.getItem(chave)); return Array.isArray(l) ? l : []; } catch { return []; } };
  let notas = ler(CHAVE).filter((n) => n && typeof n.nome === "string");
  function gravar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(notas)); } catch { avisar("O navegador não deixou guardar. Copie o texto antes de fechar."); }
    pintarAbas();
  }
  const anotado = (nome, onde) => notas.some((n) => R.normalizar(n.nome) === R.normalizar(nome) && n.onde === onde);
  function anotar(lista) {
    const novos = lista.filter((n) => n.nome && !anotado(n.nome, n.onde));
    notas.push(...novos);
    gravar();
    avisar(novos.length ? `${novos.length === 1 ? novos[0].nome + " anotado" : novos.length + " nomes anotados"}.` : "Já estava anotado.");
  }
  function botaoAnotar(nome, onde) {
    if (anotado(nome, onde)) return h("span", { class: "leve" }, "Anotado");
    const b = botao("Anotar", () => { anotar([{ nome, onde }]); b.replaceWith(h("span", { class: "leve" }, "Anotado")); }, "pequeno");
    return b;
  }

  // ---------- Escolha do elenco ----------
  let escolhido = base.linhas[0].id;
  const clubes = [...new Set(base.linhas.map((l) => l.clube))].sort((a, b) => a.localeCompare(b));
  const doClube = (clube) => base.linhas.filter((l) => l.clube === clube);
  const rotuloEpoca = (l) => (l.epoca ? l.epoca.join("-") : "Todas as épocas e ídolos");
  function escolherElenco(aoMudar) {
    const clube = h("select", { id: "clube" }), epoca = h("select", { id: "epoca" });
    const opcao = (valor, texto, marcado) => h("option", { value: valor, selected: marcado }, texto);
    function pintar() {
      const atual = base.linhas.find((l) => l.id === escolhido);
      clube.replaceChildren(...clubes.map((c) => opcao(c, c, c === atual.clube)));
      epoca.replaceChildren(...doClube(atual.clube).map((l) => opcao(l.id, rotuloEpoca(l), l.id === escolhido)));
    }
    clube.addEventListener("change", () => { escolhido = doClube(clube.value)[0].id; pintar(); aoMudar(); });
    epoca.addEventListener("change", () => { escolhido = epoca.value; aoMudar(); });
    pintar();
    return h("div", { class: "escolha" }, h("label", null, "Clube", clube), h("label", null, "Época", epoca));
  }

  const altura = (cm) => (cm == null ? h("span", { class: "sem" }, "sem") : `${cm} cm`);
  const ano = (n) => (n == null ? h("span", { class: "sem" }, "sem") : String(n));
  const nota = (j) => (j.bonus ? `${j.nota}+${j.bonus}` : String(j.nota));

  function telaElencos() {
    const corpo = h("div");
    function pintar() {
      const linha = base.linhas.find((l) => l.id === escolhido), porVaga = base.elenco(escolhido);
      corpo.replaceChildren(
        h("p", { class: "resumo" }, `${linha.total} jogadores. Podem jogar: ${VAGAS.map((v) => `${v} ${linha[v]}`).join(", ")}.`),
        h("div", { class: "colunas" }, VAGAS.map((v) => h("section", null,
          h("h2", null, NOME_VAGA[v], h("small", null, porVaga[v].length)),
          h("table", null,
            h("thead", null, h("tr", null, h("th", null, "Nome"), h("th", null, "Nota"), h("th", null, "Altura"), h("th", null, "Nasc."))),
            h("tbody", null, porVaga[v].map((j) => h("tr", null,
              h("td", null, j.nome, j.vagas.length > 1 ? h("small", null, ` também ${j.vagas.slice(1).join(" e ")}`) : null),
              h("td", null, nota(j)), h("td", null, altura(j.altura)), h("td", null, ano(j.nasc))))))))),
      );
    }
    pintar();
    return [escolherElenco(pintar), h("p", { class: "leve" }, "Nota com + é o bônus de raridade. Cada um aparece na posição principal."), corpo];
  }

  // ---------- Busca ----------
  let ultimaBusca = "";
  function ficha(p) {
    const onde = (titulo, lista) => (lista.length ? [h("dt", null, titulo), h("dd", null, h("ul", null, lista.map((a) => h("li", null,
      botao(a.rotulo, () => { escolhido = a.id; ir("elencos"); }, "elo"),
      h("small", null, ` ${a.vagas.join("/")}, nota ${nota(a)}${a.nome !== p.nomes[0] ? `, como ${a.nome}` : ""}`)))))] : []);
    const corpo = [...p.epocas, ...p.clubes], cm = corpo.find((a) => a.altura != null)?.altura, nasc = corpo.find((a) => a.nasc != null)?.nasc;
    return h("article", null,
      h("h2", null, p.nomes.join(" / ")),
      h("p", { class: "leve" }, cm ? `${cm} cm` : "sem altura", ", ", nasc ? `nasceu em ${nasc}` : "sem ano de nascimento"),
      h("dl", null,
        onde("Época (mais forte, alto, baixo, velho)", p.epocas),
        onde("Só o clube", p.clubes),
        h("dt", null, "Letra inicial"), h("dd", null, p.letras.length ? `Letra ${p.letras.sort().join(", ")}` : "Não entra: a letra dele não tem gente em todas as posições."),
        h("dt", null, "Maletas"), h("dd", null, p.maletas.length ? h("ul", null, p.maletas.map((t) => h("li", null, t.titulo, h("small", null, ` ${t.niveis.join(", ")}`)))) : "Em nenhum tema.")));
  }
  function telaBuscar() {
    const resultado = h("div", { id: "resultado", "aria-live": "polite" });
    const campo = h("input", { type: "search", id: "busca", placeholder: "Ex.: Luiz Suárez, CR7, Arrascaeta", autocomplete: "off", spellcheck: "false", maxlength: 60, value: ultimaBusca });
    function pintar() {
      const texto = R.limparNome((ultimaBusca = campo.value), 60);
      if (!texto) return resultado.replaceChildren(h("p", { class: "leve" }, "Digite um nome. Vale apelido e Luis com s ou z."));
      const r = base.procurar(texto);
      if (r.curto) return resultado.replaceChildren(h("p", { class: "leve" }, "Digite pelo menos 3 letras."));
      const parecidos = r.parecidos.slice(0, 8);
      resultado.replaceChildren(...[
        r.achados.length
          ? h("p", { class: "resumo" }, r.achados.length === 1 ? "Está no jogo." : `${r.achados.length} pessoas com esse nome no jogo.`)
          : h("div", { class: "falta" }, h("p", null, `“${texto}” não está no jogo.`), botaoAnotar(texto, "")),
        r.achados.map(ficha),
        parecidos.length ? h("details", { open: !r.achados.length }, h("summary", null, "Parecidos: confira se é a mesma pessoa"), parecidos.map(ficha)) : null,
      ].flat().filter(Boolean));
    }
    campo.addEventListener("input", pintar);
    pintar();
    return [h("label", null, "Nome do jogador", campo), resultado];
  }

  // ---------- Visão geral ----------
  let porEpoca = true, ordem = { coluna: "total", sinal: 1 };
  const COLUNAS = [["rotulo", "Elenco"], ...VAGAS.map((v) => [v, v]), ["total", "Total"], ["semAltura", "Sem alt."], ["semAno", "Sem ano"]];
  function telaGeral() {
    const corpo = h("div");
    function pintar() {
      const { coluna, sinal } = ordem;
      const linhas = base.linhas.filter((l) => !!l.epoca === porEpoca).sort((a, b) => sinal * (coluna === "rotulo" ? a.rotulo.localeCompare(b.rotulo) : a[coluna] - b[coluna]) || a.rotulo.localeCompare(b.rotulo));
      corpo.replaceChildren(
        h("div", { class: "troca" }, [[true, "Por época"], [false, "Todas as épocas"]].map(([v, texto]) => h("button", { type: "button", "aria-pressed": String(porEpoca === v), onclick: () => { porEpoca = v; pintar(); } }, texto))),
        h("div", { class: "rolagem" }, h("table", { class: "geral" },
          h("thead", null, h("tr", null, COLUNAS.map(([c, texto]) => h("th", { "aria-sort": coluna === c ? (sinal > 0 ? "ascending" : "descending") : null },
            botao(texto, () => { ordem = { coluna: c, sinal: coluna === c ? -sinal : 1 }; pintar(); }))))),
          h("tbody", null, linhas.map((l) => h("tr", null,
            h("th", { scope: "row" }, botao(porEpoca ? l.rotulo : l.clube, () => { escolhido = l.id; ir("elencos"); }, "elo")),
            [...VAGAS, "total"].map((c) => h("td", { class: base.pouco(l, c) ? "pouco" : null }, l[c])),
            [l.semAltura, l.semAno].map((n) => h("td", { class: n ? "pouco" : "zero" }, n))))))),
      );
    }
    pintar();
    const t = base.totais;
    return [
      h("p", { class: "resumo" }, `${t.pessoas} pessoas diferentes (${t.nomes} nomes nas épocas), ${t.clubes} clubes e ${t.epocas} épocas.`),
      h("p", { class: "leve" }, h("span", { class: "amostra pouco" }, "7"), " está entre os menores da coluna, ou tem dado faltando. Toque no título para ordenar."),
      corpo,
      h("h2", null, "Sem altura ou ano", h("small", null, base.semDado.length)),
      h("ul", { class: "linhas" }, base.semDado.map((p) => h("li", null, h("b", null, p.nome), ` sem ${p.falta.join(" e ")}`, h("small", null, ` ${p.onde.join(", ")}`)))),
    ];
  }

  // ---------- Conferir lista ----------
  let ultimaLista = "";
  function telaConferir() {
    const resultado = h("div", { "aria-live": "polite" });
    const campo = h("textarea", { id: "lista", rows: 8, placeholder: "Um nome por linha, ou separados por vírgula.\nEx.:\nDiego Alves\nArrascaeta\nZico" });
    campo.value = ultimaLista;
    function pintar() {
      ultimaLista = campo.value;
      if (!ultimaLista.trim()) return resultado.replaceChildren();
      const r = base.conferir(ultimaLista, escolhido), onde = base.rotulo(escolhido);
      const bloco = (titulo, itens, linha) => (itens.length ? [h("h2", null, titulo, h("small", null, itens.length)), h("ul", { class: "linhas" }, itens.map(linha))] : []);
      resultado.replaceChildren(...[
        h("p", { class: "resumo" }, `${onde}: ${r.estao.length} estão, ${r.parecidos.length} para conferir, ${r.faltam.length} faltam.`),
        bloco("Faltam neste elenco", r.faltam, (f) => h("li", { class: "com-botao" },
          h("span", null, h("b", null, f.pedido), h("small", null, f.outros.length ? ` está em: ${f.outros.slice(0, 4).join(", ")}${f.outros.length > 4 ? "…" : ""}` : " não achei em nenhum elenco")),
          botaoAnotar(f.pedido, onde))),
        r.faltam.length > 1 ? botao("Anotar todos os que faltam", () => { anotar(r.faltam.map((f) => ({ nome: f.pedido, onde }))); pintar(); }, "grande") : null,
        bloco("Parecidos: confira", r.parecidos, (p) => h("li", { class: "com-botao" },
          h("span", null, h("b", null, p.pedido), h("small", null, ` no elenco há: ${p.nomes.join(", ")}`)),
          botaoAnotar(p.pedido, onde))),
        bloco("Estão", r.estao, (e) => h("li", null, h("b", null, e.achado), e.achado !== e.pedido ? h("small", null, ` você escreveu ${e.pedido}`) : null)),
      ].flat().filter(Boolean));
    }
    pintar();
    return [escolherElenco(pintar), h("label", null, "Lista de nomes", campo), botao("Conferir", pintar, "grande"), resultado];
  }

  // ---------- Faltando ----------
  // O que o jogo anota em "Ele existe, anotar". Só aparece se o jogo foi aberto neste navegador pelo arquivo, não pelo site.
  function dasPartidas() {
    return ler("duelo5x5:conferir").filter((c) => c && typeof c.n === "string" && typeof c.s === "string")
      .map((c) => ({ nome: R.limparNome(c.n, 40), onde: R.sorteios.has(c.s) || R.clubes.has(c.s) ? base.rotulo(c.s) : "" }))
      .filter((c) => c.nome && !anotado(c.nome, c.onde));
  }
  function telaFaltando() {
    const nome = h("input", { type: "text", id: "novo-nome", maxlength: 40, autocomplete: "off" });
    const onde = h("select", { id: "novo-onde" }, h("option", { value: "" }, "Sem elenco definido"), base.linhas.map((l) => h("option", { value: l.rotulo }, l.rotulo)).sort((a, b) => a.textContent.localeCompare(b.textContent)));
    const somar = (e) => { e.preventDefault(); const n = R.limparNome(nome.value, 40); if (n) { anotar([{ nome: n, onde: onde.value }]); ir("faltando"); } };
    const texto = h("textarea", { id: "copia", rows: Math.min(16, notas.length + 6), readonly: true });
    texto.value = base.texto(notas);
    async function copiar() {
      try { await navigator.clipboard.writeText(texto.value); }
      catch { texto.select(); if (!document.execCommand("copy")) return avisar("Não deu para copiar. O texto está marcado: use Ctrl+C."); }
      avisar("Lista copiada.");
    }
    const jogo = dasPartidas();
    return [
      h("form", { class: "escolha", onsubmit: somar }, h("label", null, "Nome", nome), h("label", null, "Elenco", onde), h("button", { type: "submit" }, "Anotar")),
      jogo.length ? h("div", { class: "falta" }, h("p", null, `${jogo.length} anotados nas suas partidas: ${jogo.map((j) => j.nome).join(", ")}.`), botao("Trazer", () => { anotar(jogo); ir("faltando"); }, "pequeno")) : null,
      notas.length ? [
        h("ul", { class: "linhas" }, notas.map((n) => h("li", { class: "com-botao" },
          h("span", null, h("b", null, n.nome), h("small", null, ` ${n.onde || "sem elenco definido"}`)),
          botao("Tirar", () => { notas = notas.filter((x) => x !== n); gravar(); ir("faltando"); }, "pequeno")))),
        h("label", null, "Texto para pedir a inclusão", texto),
        botao("Copiar a lista", copiar, "grande"),
        botao("Apagar tudo", () => { if (confirm(`Apagar as ${notas.length} anotações?`)) { notas = []; gravar(); ir("faltando"); } }, "elo"),
      ] : h("p", { class: "leve" }, "Nada anotado ainda. Use a busca ou a tela Conferir lista."),
      h("p", { class: "leve" }, "As anotações ficam só neste navegador. No fim de uma partida, o jogo mostra “Para conferir na base”: cole essa linha em Conferir lista."),
    ];
  }

  // ---------- Abas ----------
  const ABAS = [["elencos", "Elencos", telaElencos], ["buscar", "Buscar", telaBuscar], ["geral", "Visão geral", telaGeral], ["conferir", "Conferir lista", telaConferir], ["faltando", "Faltando", telaFaltando]];
  const aba = () => ABAS.find(([id]) => id === location.hash.slice(1)) || ABAS[0];
  function pintarAbas() {
    $("abas").replaceChildren(...ABAS.map(([id, texto]) => h("a", { href: `#${id}`, "aria-current": aba()[0] === id ? "page" : null }, id === "faltando" && notas.length ? `${texto} (${notas.length})` : texto)));
  }
  function pintar() {
    pintarAbas();
    $("tela").replaceChildren(...aba()[2]().flat().filter(Boolean));
  }
  function ir(id) { if (location.hash === `#${id}`) pintar(); else location.hash = id; scrollTo(0, 0); }

  $("totais").textContent = `${base.totais.pessoas} pessoas · ${base.totais.clubes} clubes · ${base.totais.epocas} épocas`;
  addEventListener("hashchange", pintar);
  pintar();
})();
