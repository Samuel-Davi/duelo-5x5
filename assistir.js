// Assistir partidas do grupo, sem tela. O banco guarda um sinal por jogador em assistir/{grupo}/{pessoa} = { sala, em }, renovado
// enquanto a partida corre; sem renovação ela some da lista (a mesma ideia de chamadas.js). Só membros leem a lista.
// Quem assiste só lê, por pedidos curtos: não fica ligado ao banco, então não gasta as conexões de quem joga.
(function (raiz) {
  "use strict";
  const no = typeof require === "function" && typeof module !== "undefined";
  const R = raiz.Regras || (no ? require("./regras.js") : null);
  const V = raiz.Vivo || (no ? require("./vivo.js") : null);
  const C = raiz.Chamadas || (no ? require("./chamadas.js") : null);
  const { AGORA } = raiz.Banco || (no ? require("./banco.js") : {});

  const comecadas = (vivo) => {
    const rodadas = vivo.rodadas || [];
    let n = 0;
    while (n < V.RODADAS && rodadas[n] && Number.isFinite(rodadas[n].inicio)) n++;
    return n;
  };
  const nome = (j) => R.limparNome(j && j.nome, 24) || "Jogador";

  function criar({ banco, pessoa, agora = () => Date.now() }) {
    const uid = () => (pessoa() || {}).uid || null;

    // Um pedido por vez: apagar logo depois de renovar não pode chegar antes.
    let fila = Promise.resolve();
    const emFila = (f) => (fila = fila.then(f, f));
    const gravar = (gid, valor) => { const u = uid(); return emFila(() => (u ? banco.gravar({ [`assistir/${gid}/${u}`]: valor }) : { ok: false, tentarDepois: false })); };
    const publicar = (gid, sala) => gravar(gid, { sala, em: AGORA });
    const retirar = (gid) => gravar(gid, null);

    // Partidas do grupo que dá para assistir agora, ou null sem internet. `fora`: a sala em que esta pessoa joga.
    function leitor(gid, fora = null) {
      const fresco = C.criarVigia();
      return async () => {
        const r = await banco.ler(`assistir/${gid}`);
        if (!r.ok) return r.tentarDepois ? null : [];
        const todos = Object.entries(r.valor || {}).filter(([u, s]) => s && R.ID.test(s.sala) && Number.isFinite(s.em) && fresco(`${u} ${s.sala}`, s.em, agora()));
        const minhas = new Set([fora, ...todos.filter(([u]) => u === uid()).map(([, s]) => s.sala)]);
        const salas = [...new Set(todos.map(([, s]) => s.sala))].filter((s) => !minhas.has(s));
        const lidas = await Promise.all(salas.map(async (sala) => {
          const v = await banco.ler(`salas/${sala}/vivo`), vivo = v.ok && v.valor;
          if (!vivo || vivo.grupo !== gid || vivo.estado !== "jogando" || !vivo.jogadores) return null;
          return { sala, nomes: [nome(vivo.jogadores.a), nome(vivo.jogadores.b)], rodada: comecadas(vivo), disputa: R.disputaDe(vivo.disputa), criada: vivo.criada };
        }));
        return lidas.filter(Boolean).sort((a, b) => a.criada - b.criada || (a.sala < b.sala ? -1 : 1)).map(({ criada, ...p }) => p);
      };
    }
    return { publicar, retirar, leitor };
  }

  // O jogador avisa o grupo enquanto a partida corre. Pode chamar a toda hora: ele mesmo espaça as gravações.
  function sinalizar(lista, sala, relogio = () => Date.now()) {
    let gid = null, ultimo = -Infinity;
    const parar = () => { if (gid) lista.retirar(gid); gid = null; ultimo = -Infinity; };
    return {
      parar,
      olhar(vivo, visivel = true) {
        if (!vivo || !vivo.grupo) return;
        if (vivo.estado !== "jogando") return parar();
        if (!visivel || relogio() - ultimo < C.SINAL) return;
        gid = vivo.grupo;
        ultimo = relogio();
        lista.publicar(gid, sala);
      },
    };
  }

  // A partida vista por quem assiste. Cada chamada devolve o que já se pode mostrar. `cliente`: o de vivo.js.
  function plateia(cliente, sala) {
    const segredos = {}, lances = {}, trava = {};
    return async () => {
      const lido = await cliente.lerVivo(sala), vivo = lido.ok && lido.valor;
      if (!vivo || !vivo.jogadores) return { ok: false, rede: Boolean(!lido.ok && lido.tentarDepois) };
      const n = comecadas(vivo);
      await Promise.all(Array.from({ length: n }, async (_, i) => {
        if (!segredos[i]) {
          const s = await cliente.lerSegredos(sala, i);
          if (s.ok && s.valor && s.valor.a && s.valor.b) segredos[i] = s.valor;
        }
        // Só pede as respostas quando o banco já as libera para o rival, sem depender do relógio deste aparelho.
        const pronto = vivo.rodadas[i].pronto || {};
        if (!lances[i] && (vivo.estado === "fim" || i < n - 1 || (pronto.a && pronto.b))) {
          const r = await cliente.lerRevelacao(sala, i);
          if (r.ok) { lances[i] = r.lances; trava[i] = r.trava; }
        }
      }));
      const ids = n ? V.sorteiosAte(segredos, n - 1, { pacote: vivo.pacote, clube: Boolean(vivo.clube) }) : [];
      return { ok: true, vivo, rodadas: n, ids: ids || [], lances, trava };
    };
  }

  const api = { criar, sinalizar, plateia };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Assistir = api;
})(typeof window !== "undefined" ? window : globalThis);
