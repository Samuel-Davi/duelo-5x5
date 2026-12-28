// Desafios abertos no grupo: quem abriu uma sala valendo troféus e está esperando qualquer pessoa do grupo aceitar.
// O banco guarda um por pessoa em chamadas/{grupo}/{pessoa} = { sala, em }. Enquanto a tela de espera está aberta, `em` é
// renovado; quem parou de renovar saiu da tela, e o desafio some para os outros. Sem isso alguém aceitaria e ficaria esperando.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});
  const L = raiz.MaletasVivo || (no ? require("./maletas-vivo.js") : null);
  const SINAL = 15000, VIVA = 45000;

  // Diz quais sinais ainda estão frescos. O relógio do aparelho pode estar errado: a diferença para `em` é só um palpite.
  // O que vale mesmo é que um sinal que mudou foi dado depois da leitura anterior.
  function criarVigia() {
    const vistos = new Map();
    return (chave, em, agora) => {
      const antes = vistos.get(chave), palpite = Math.min(agora, em);
      const dado = !antes ? palpite : antes.em === em ? antes.dado : Math.max(antes.lido, palpite);
      vistos.set(chave, { em, dado, lido: agora });
      return agora - dado < VIVA;
    };
  }

  // agora(): horário do banco, o melhor que este aparelho souber.
  function criar({ banco, pessoa, agora = () => Date.now() }) {
    const uid = () => (pessoa() || {}).uid || null;

    // Um pedido por vez: retirar logo depois de renovar não pode chegar antes.
    let fila = Promise.resolve();
    const emFila = (f) => (fila = fila.then(f, f));
    const publicar = (gid, sala) => { const u = uid(); return emFila(() => (u ? banco.gravar({ [`chamadas/${gid}/${u}`]: { sala, em: AGORA } }) : { ok: false, tentarDepois: false })); };
    const retirar = (gid) => { const u = uid(); return emFila(() => (u ? banco.gravar({ [`chamadas/${gid}/${u}`]: null }) : { ok: true })); };

    // Leitor de uma tela. Cada chamada devolve os desafios que dá para aceitar agora, do mais antigo para o mais novo,
    // ou null se a internet falhou. `antesDe`: só salas criadas antes desse horário.
    function leitor(grupos, antesDe = Infinity) {
      const fresco = criarVigia(), salas = new Map();
      return async () => {
        const eu = uid(), lidos = await Promise.all(grupos.map((g) => banco.ler(`chamadas/${g.gid}`)));
        if (lidos.some((r) => !r.ok && r.tentarDepois)) return null;
        const achados = lidos.flatMap((r, i) => Object.entries((r.ok && r.valor) || {})
          .map(([u, c]) => [u, c, c && { mala: L.daChave(c.sala), sala: L.daChave(c.sala) || c.sala }])
          .filter(([u, c, s]) => u !== eu && c && R.ID.test(s.sala) && Number.isFinite(c.em) && fresco(`${grupos[i].gid} ${u} ${c.sala}`, c.em, agora()))
          .map(([, , s]) => ({ gid: grupos[i].gid, grupo: grupos[i].nome, sala: s.sala, ...(s.mala ? { maletas: true } : {}) })));
        const prontos = await Promise.all(achados.map(async (d) => {
          const onde = d.maletas ? `malas/${d.sala}/jogo` : `salas/${d.sala}/vivo`;
          // O modo da sala não muda depois de criada: basta ler uma vez.
          if (!salas.has(onde)) {
            const r = await banco.ler(onde);
            if (!r.ok || !r.valor || !r.valor.jogadores || !r.valor.jogadores.a) return null;
            salas.set(onde, r.valor);
          }
          const v = salas.get(onde);
          // As maletas não têm `estado`: basta a vaga estar aberta.
          return (d.maletas || v.estado === "esperando") && !v.jogadores.b && v.criada < antesDe
            ? { ...d, nome: R.limparNome(v.jogadores.a.nome, 24) || "Jogador", disputa: R.disputaDe(v.disputa), ...(d.maletas ? { tema: v.tema } : { pacote: v.pacote, clube: Boolean(v.clube) }), criada: v.criada } : null;
        }));
        return prontos.filter(Boolean).sort((a, b) => a.criada - b.criada || (a.sala < b.sala ? -1 : 1));
      };
    }
    return { publicar, retirar, leitor };
  }

  const api = { SINAL, VIVA, criarVigia, criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Chamadas = api;
})(typeof window !== "undefined" ? window : globalThis);
