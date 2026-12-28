// O que a tela de jogadores mostra, sem tela. Só lê o jogo: tudo vem de regras.js e maletas.js.
(function (raiz) {
  const VAGAS = ["GOL", "DEF", "MEI", "ATA"];
  // Parte de baixo de cada coluna que fica destacada.
  const POUCOS = 0.15;
  // A busca do jogo mostra poucos nomes; aqui vêm todos.
  const TUDO = 1e4;
  // Coluna de posição de um elenco copiado em tabela.
  const POSICAO = /^(gol|def|mei|ata|gk|df|mf|fw|goleiro|defensor|zagueiro|lateral|volante|meia|meio campista|atacante)$/;

  function criar(R, M, apelidos) {
    const rotulo = (s) => (s.epoca ? `${s.clube} ${s.epoca[0]}-${s.epoca[1]}` : `${s.clube} (todas as épocas)`);
    const todos = [...R.sorteios.values(), ...R.clubes.values()];
    const elencos = new Map(todos.map((s) => [s.id, s]));

    const linhas = todos.map((s) => {
      const gente = [...s.jogadores.values()];
      return {
        id: s.id, clube: s.clube, epoca: s.epoca, rotulo: rotulo(s), total: gente.length,
        ...Object.fromEntries(VAGAS.map((v) => [v, gente.filter((j) => j.vagas.includes(v)).length])),
        semAltura: gente.filter((j) => j.altura == null).length,
        semAno: gente.filter((j) => j.nasc == null).length,
      };
    });
    // Época se compara com época, e todas as épocas com todas as épocas.
    const cortes = new Map();
    for (const epoca of [true, false]) {
      const grupo = linhas.filter((l) => !!l.epoca === epoca);
      for (const c of [...VAGAS, "total"]) cortes.set(`${epoca}${c}`, grupo.map((l) => l[c]).sort((a, b) => a - b)[Math.floor((grupo.length - 1) * POUCOS)]);
    }
    const pouco = (l, c) => l[c] <= cortes.get(`${!!l.epoca}${c}`);

    // Uma entrada por pessoa, pela mesma chave que o jogo usa.
    const pessoas = new Map(), porNome = new Map();
    const pessoa = (nome, id) => pessoas.get(R.chavePessoa(nome, id));
    for (const s of todos) {
      for (const j of s.jogadores.values()) {
        const chave = R.chavePessoa(j.nome, s.id);
        if (!pessoas.has(chave)) pessoas.set(chave, { chave, nomes: [], epocas: [], clubes: [], letras: [], maletas: [] });
        const p = pessoas.get(chave);
        if (!p.nomes.includes(j.nome)) p.nomes.push(j.nome);
        p[s.epoca ? "epocas" : "clubes"].push({ ...j, id: s.id, rotulo: rotulo(s) });
        // Sem acento, como no índice da busca: "Martinez" e "Martínez" vêm como uma opção só.
        porNome.set(R.normalizar(j.nome), (porNome.get(R.normalizar(j.nome)) || new Set()).add(p));
      }
    }
    for (const s of R.letras().por.values()) {
      for (const nome of s.jogadores.keys()) {
        const p = pessoa(nome, s.id);
        if (p && !p.letras.includes(s.letra)) p.letras.push(s.letra);
      }
    }
    for (const t of M.temas.values()) {
      for (const g of t.gente) {
        const p = pessoa(g.n, g.s);
        let tema = p.maletas.find((x) => x.titulo === t.titulo);
        if (!tema) p.maletas.push((tema = { titulo: t.titulo, niveis: [] }));
        const nivel = M.FAMAS[t.fama].rotulo;
        if (!tema.niveis.includes(nivel)) tema.niveis.push(nivel);
      }
    }

    const semDado = [...pessoas.values()].flatMap((p) => {
      const aqui = [...p.epocas, ...p.clubes], falta = [["altura", "altura"], ["nasc", "ano"]].filter(([c]) => aqui.some((a) => a[c] == null));
      return falta.length ? [{ chave: p.chave, nome: p.nomes[0], falta: falta.map(([, f]) => f), onde: aqui.filter((a) => falta.some(([c]) => a[c] == null)).map((a) => a.rotulo) }] : [];
    }).sort((a, b) => a.nome.localeCompare(b.nome));

    function elenco(id) {
      const gente = [...elencos.get(id).jogadores.values()].sort((a, b) => b.forca - a.forca || a.nome.localeCompare(b.nome));
      return Object.fromEntries(VAGAS.map((v) => [v, gente.filter((j) => j.vagas[0] === v)]));
    }

    // Como o jogo, "Luis" e "Luiz" soam igual.
    const palavras = (s) => R.normalizar(String(s)).replace(/\bluis\b/g, "luiz").split(" ").filter(Boolean);
    const apelidoDe = (s) => { const q = R.normalizar(String(s)); return Object.hasOwn(apelidos, q) ? apelidos[q] : undefined; };

    // A busca é a do jogo. Ela também devolve quem só tem parte do nome: esses ficam em `parecidos`.
    function procurar(texto) {
      const q = palavras(texto), apelido = apelidoDe(texto);
      const nomes = [...new Set([...R.buscar(texto, TUDO, "epoca"), ...R.buscar(texto, TUDO, "clube")])];
      const tem = (nome) => nome === apelido || q.every((t) => palavras(nome).some((p) => p.startsWith(t)));
      const achados = new Set(), parecidos = new Set();
      for (const nome of nomes) for (const p of porNome.get(R.normalizar(nome))) (tem(nome) ? achados : parecidos).add(p);
      return { curto: !nomes.length && q.join("").length < 3, achados: [...achados], parecidos: [...parecidos].filter((p) => !achados.has(p)) };
    }

    // Uma letra a mais, a menos ou trocada, até duas, em nomes longos.
    function distancia(a, b) {
      let antes = [...Array(b.length + 1).keys()];
      for (let i = 1; i <= a.length; i++) {
        const linha = [i];
        for (let k = 1; k <= b.length; k++) linha[k] = Math.min(antes[k] + 1, linha[k - 1] + 1, antes[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
        antes = linha;
      }
      return antes[b.length];
    }
    function parecido(pedido, nome) {
      const a = palavras(pedido), b = palavras(nome), dentro = (x, y) => x.every((p) => y.includes(p));
      const x = a.join(" "), y = b.join(" ");
      return dentro(a, b) || dentro(b, a) || (Math.min(x.length, y.length) >= 6 && distancia(x, y) <= 2);
    }

    // Uma lista colada: nomes um por linha ou separados por vírgula, com ou sem número, ou a linha que o jogo mostra no fim.
    function lerLista(texto) {
      const vistos = new Map();
      for (let n of String(texto).replace(/para conferir na base:/i, "").replace(/\([^)]*\)/g, " ").split(/[\n;,\t|•]+/)) {
        n = n.replace(/^[\s*\-–]*(\d{1,3}\s*[.)\-–:]?\s+)?/, "").replace(/[\s.]+$/, "").replace(/\s+/g, " ");
        const chave = palavras(n).join(" ");
        if (/\p{L}/u.test(n) && !POSICAO.test(chave) && !vistos.has(chave)) vistos.set(chave, n);
      }
      return [...vistos.values()];
    }

    function conferir(texto, id) {
      const gente = [...elencos.get(id).jogadores.keys()], estao = [], parecidos = [], faltam = [];
      for (const pedido of lerLista(texto)) {
        const apelido = apelidoDe(pedido), som = palavras(pedido).join(" ");
        // `avaliar` com o time vazio é o que o jogo aceita como resposta.
        const achado = R.avaliar([], id, pedido).jogador?.nome ?? (apelido && R.avaliar([], id, apelido).jogador?.nome) ?? gente.find((n) => palavras(n).join(" ") === som);
        if (achado) { estao.push({ pedido, achado }); continue; }
        const perto = gente.filter((n) => parecido(pedido, n));
        if (perto.length) { parecidos.push({ pedido, nomes: perto }); continue; }
        const outros = procurar(pedido).achados.flatMap((p) => [...p.epocas, ...p.clubes]).filter((a) => a.id !== id).map((a) => a.rotulo);
        faltam.push({ pedido, outros: [...new Set(outros)] });
      }
      return { estao, parecidos, faltam };
    }

    function texto(notas) {
      const grupos = new Map();
      for (const n of notas) {
        const onde = n.onde || "Sem elenco definido";
        grupos.set(onde, [...(grupos.get(onde) || []), `- ${n.nome}`]);
      }
      return ["Jogadores que faltam", ...[...grupos].map(([onde, l]) => `${onde}:\n${l.join("\n")}`)].join("\n\n");
    }

    const totais = { pessoas: pessoas.size, nomes: R.NOMES.length, clubes: R.clubes.size, epocas: R.sorteios.size };
    return { VAGAS, totais, linhas, pouco, semDado, rotulo: (id) => rotulo(elencos.get(id)), elenco, procurar, conferir, texto };
  }

  if (typeof module !== "undefined") module.exports = { criar };
  else raiz.Base = { criar };
})(this);
