// A tela do relatório de visitas. As contas vêm de base.js; aqui é só desenho.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const COLUNAS = [["todas", "Todos"], ["amigo", "Convite de amigo"], ["direto", "Direto"], ["divulgacao", "Divulgação"]];
  const LINHAS = { comecou: "Começaram a 1ª partida", terminou: "Terminaram a 1ª partida", d1: "Voltaram no dia seguinte", d7: "Voltaram no 7º dia", d30: "Voltaram no 30º dia" };
  const META = { d1: "22%", d7: "4%" };
  const PARTIDAS = { pc: "Contra o computador", link: "Duelo por link", vivo: "Ao vivo", robo: "Competir, contra robô", pessoa: "Competir, contra pessoa", maletas: "Maletas", dia: "Desafio do dia" };
  const PORQUE = { ninguem: "–", cedo: "ainda não dá para saber", poucos: "poucos dados" };
  const inteiro = (x) => x.toLocaleString("pt-BR"), cento = (x) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: x < 0.1 ? 1 : 0 })}%`;

  // Texto entra sempre como texto, nunca como HTML.
  function h(tag, atributos, ...filhos) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(atributos || {})) el.setAttribute(k, v);
    el.append(...filhos.flat().filter((f) => f != null && f !== false));
    return el;
  }
  const tabela = (cabeca, linhas) => h("div", { class: "rolagem" }, h("table", { class: "visitas" }, h("thead", null, h("tr", null, cabeca.map((c) => h("th", { scope: "col" }, c)))),
    h("tbody", null, linhas.map(([nome, ...celulas]) => h("tr", null, h("th", { scope: "row" }, nome), celulas.map((c) => h("td", null, c)))))));
  const celula = (v) => (v.motivo ? PORQUE[v.motivo] : [cento(v.taxa), h("small", null, `${inteiro(v.parte)} de ${inteiro(v.total)}${v.margem ? `, ± ${Math.max(1, Math.round(v.margem * 100))}` : ""}`)]);

  let dados = null, hoje = 0;
  function pintar() {
    if (!dados) return;
    const r = Base.resumo(dados, hoje, Number($("periodo").value) || undefined);
    if (!r.dias.length) return $("tela").replaceChildren(h("p", null, "Ainda não há nenhum dia completo neste período."));
    $("tela").replaceChildren(...[
      h("p", { class: "resumo" }, `Dados até ${Base.data(r.ultimo)}, o último dia completo antes de o arquivo ser baixado.`),
      r.avisos.length ? h("section", { class: "avisos" }, h("h2", null, "Números estranhos"), h("p", null, "Alguém pode ter somado por fora do jogo. Desconfie destes dias:"), h("ul", null, r.avisos.slice(0, 20).map((a) => h("li", null, a))), r.avisos.length > 20 ? h("p", null, `E mais ${r.avisos.length - 20}.`) : null) : null,
      h("h2", null, "Quem chega e quem volta"),
      tabela(["", ...COLUNAS.map(([, c]) => c), "Meta"], [["Chegaram", ...COLUNAS.map(([c]) => inteiro(r.chegaram[c])), ""], ...r.linhas.map((l) => [LINHAS[l.id], ...COLUNAS.map(([c]) => celula(l.valores[c])), META[l.id] || ""])]),
      h("p", { class: "leve" }, `Conta aparelhos, não pessoas. “±” é a margem, em pontos. Abaixo de ${Base.MINIMO} chegadas aparece “poucos dados”. No iPhone, quem volta depois de 7 dias pode parecer novo.`),
      h("div", { class: "colunas" },
        h("section", null, h("h2", null, "Partidas terminadas"), tabela(["Tipo", "Total"], r.partidas.map((p) => [PARTIDAS[p.id], inteiro(p.n)])), h("p", { class: "leve" }, "Uma partida entre duas pessoas soma 2, uma por aparelho.")),
        h("section", null, h("h2", null, "Dia a dia"), tabela(["Dia", "Chegaram", "Abriram", "Partidas"], r.dias.map((d) => [Base.data(d.dia), inteiro(d.chegaram), inteiro(d.ativos), inteiro(d.partidas)])), h("p", { class: "leve" }, "“Abriram” inclui quem já jogava antes de a contagem existir."))),
    ].filter(Boolean));
  }
  $("periodo").addEventListener("change", pintar);
  $("arquivo").addEventListener("change", async () => {
    const arquivo = $("arquivo").files[0];
    if (!arquivo) return;
    try {
      dados = Base.ler(await arquivo.text());
      // O dia em que o arquivo foi baixado: os números dele param ali.
      hoje = Dia.numero(arquivo.lastModified);
      $("aviso").textContent = "";
      pintar();
    } catch (e) {
      dados = null;
      $("tela").replaceChildren();
      $("aviso").textContent = e.message;
    }
  });
})();
