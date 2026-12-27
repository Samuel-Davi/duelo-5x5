// Sons e vibração. Os sons são feitos na hora, sem arquivo, e só tocam depois do primeiro toque na tela.
(function (raiz) {
  "use strict";
  const novoContexto = () => new (raiz.AudioContext || raiz.webkitAudioContext)();
  const jaTocou = () => !raiz.document || (!raiz.document.hidden && (!raiz.navigator.userActivation || raiz.navigator.userActivation.hasBeenActive));
  const tremer = (x) => { if (raiz.navigator && raiz.navigator.vibrate) raiz.navigator.vibrate(x); };

  function criar({ ler, guardar, contexto = novoContexto, vibrar = tremer, pode = jaTocou }) {
    let audio = null, ligado = ler("som", true) !== false;
    // Uma nota: frequência, começo e duração em segundos.
    function nota(hz, quando = 0, dura = 0.09, volume = 0.05) {
      const t = audio.currentTime + quando, o = audio.createOscillator(), g = audio.createGain();
      o.type = "square";
      o.frequency.value = hz;
      g.gain.setValueAtTime(volume, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + dura);
    }
    // Sem som no aparelho, ou se o navegador recusar, o jogo segue calado.
    function tocar(notas, vibracao) {
      if (!ligado || !pode()) return;
      try {
        if (vibracao) vibrar(vibracao);
        audio = audio || contexto();
        if (audio.state === "suspended") audio.resume();
        for (const n of notas) nota(...n);
      } catch { /* segue sem som */ }
    }
    return {
      ligado: () => ligado,
      mudar() { ligado = !ligado; guardar("som", ligado); return ligado; },
      toque: () => tocar([[320, 0, 0.05, 0.03]]),
      // Os cliques da máquina ficam mais espaçados até ela parar.
      giro: (ms) => tocar(Array.from({ length: 12 }, (_, i) => [190 + i * 14, (ms / 1000) * (i / 11) ** 2, 0.04, 0.04]), 20),
      relogio: () => tocar([[880, 0, 0.05]]),
      conta: (i) => tocar([[300 + i * 30, 0, 0.03, 0.03]]),
      acerto: () => tocar([[523, 0, 0.16], [659, 0.08, 0.16], [784, 0.16, 0.2]], [30, 40, 60]),
      erro: () => tocar([[170, 0, 0.14], [130, 0.12, 0.22]], 60),
      ponto: () => tocar([[659, 0, 0.12], [880, 0.09, 0.16]], 40),
      perdeu: () => tocar([[220, 0, 0.16], [165, 0.12, 0.22]], 15),
      apito: () => tocar([[2100, 0, 0.16, 0.03], [2180, 0.2, 0.3, 0.03]]),
      vitoria: () => tocar([[523, 0, 0.14], [523, 0.15, 0.14], [784, 0.3, 0.2], [1047, 0.5, 0.4]], [60, 50, 60, 50, 140]),
    };
  }

  const api = { criar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Som = api;
})(typeof window !== "undefined" ? window : globalThis);
