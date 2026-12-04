// senha-olho.js - O OLHO DA SENHA NA TELA DE LOGIN (b817, 04/12/2026) — UM arquivo pras 3 empresas.
//
// O dono: "Qdo digita a senha nao tem como ver nem aquele olho. Fica só *****" — e, sobre o Devoluções: "no devoluções
// tb precisa". Este arquivo poe o olho DENTRO do campo da senha (#loginPass), a direita: toca e a senha aparece (o olho
// fica riscado); toca de novo e ela esconde. O cursor volta pro campo (o teclado do celular nao fecha). O olho e do tipo
// "button": tocar nele NAO manda o formulario — o Entrar e o Enter continuam como sempre. Com a senha a mostra o teclado
// nao poe maiuscula nem corrige a palavra (senao a senha mudaria sozinha).
//
// A GOOD carrega daqui (js/senha-olho.js); a AMB e a Girassol pedem js-AMB/senha-olho.js, que a fabrica entrega DESTE
// mesmo arquivo (JS_COMPARTILHADOS em amb-devolucoes/app-AMB.js) — nao existe copia por empresa.
(function () {
  var OLHO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var RISCADO = OLHO.replace('</svg>', '<path d="M4 4l16 16"/></svg>');
  // a caixa segura o olho e o espaco que o campo tinha embaixo; o texto nao passa por baixo do olho; o olho nao herda o
  // botao azul de largura inteira do formulario
  var CSS = '.login-form .senha-caixa{position:relative;margin-bottom:14px}' +
    '.login-form .senha-caixa input{margin-bottom:0;padding-right:52px}' +
    '.login-form .senha-olho{position:absolute;top:2px;right:2px;bottom:2px;width:46px;margin:0;padding:0;border:0;border-radius:0 8px 8px 0;' +
    'background:transparent;color:#666;cursor:pointer;display:flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent}' +
    '.login-form .senha-olho:focus-visible{outline:2px solid currentColor;outline-offset:-4px}';

  function mostrar(campo, olho, ver) {
    campo.type = ver ? 'text' : 'password';
    olho.innerHTML = ver ? RISCADO : OLHO;
    olho.setAttribute('aria-pressed', ver ? 'true' : 'false');
    olho.setAttribute('aria-label', ver ? 'Esconder a senha' : 'Mostrar a senha');
    olho.title = ver ? 'Esconder a senha' : 'Mostrar a senha';
  }

  function montar() {
    var campo = document.getElementById('loginPass');
    if (!campo || document.getElementById('loginOlho')) return;   // sem tela de login, ou ja montado
    campo.setAttribute('autocapitalize', 'off');
    campo.setAttribute('autocorrect', 'off');
    campo.setAttribute('spellcheck', 'false');
    var caixa = document.createElement('div');
    caixa.className = 'senha-caixa';
    campo.parentNode.insertBefore(caixa, campo);
    caixa.appendChild(campo);
    var olho = document.createElement('button');
    olho.type = 'button';
    olho.id = 'loginOlho';
    olho.className = 'senha-olho';
    caixa.appendChild(olho);
    mostrar(campo, olho, false);
    olho.addEventListener('click', function () {
      mostrar(campo, olho, campo.type === 'password');
      campo.focus();
    });
    var estilo = document.createElement('style');
    estilo.textContent = CSS;
    document.head.appendChild(estilo);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
