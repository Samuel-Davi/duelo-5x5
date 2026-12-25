// Endereço do Firebase Realtime Database. Não é segredo: quem protege os dados são as regras em banco.regras.json.
// Vazio: o jogo funciona só com links, sem mostrar resultados no site.
var DUELO_BANCO = "https://duelo-5x5-default-rtdb.firebaseio.com";
// Banco usado antes da troca de projeto. Só guarda duelos antigos, por 30 dias. Vazio: não houve troca.
var DUELO_BANCO_ANTIGO = "https://site6-meses-default-rtdb.firebaseio.com";
// Projeto do login com Google: { apiKey, authDomain, projectId }. Também não é segredo.
// null: o jogo funciona sem contas e o botão de entrar não aparece.
var DUELO_FIREBASE = { apiKey: "AIzaSyBPEVBWtTk5K3lNBdhup9-D-2LhdhaR78c", authDomain: "duelo-5x5.firebaseapp.com", projectId: "duelo-5x5" };
