'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   O ?v= DE CADA ARQUIVO NA PÁGINA (11/12/2026 — a versão automática, mesmo padrão do Mover-Pedidos: lib/versao-automatica)
   Antes, cada <script>/<link> do HTML levava um número de build escrito à mão depois do `?v=`, e todo PR que mexia num JS do
   front subia o número — dois PRs abertos brigavam pela mesma linha, e esquecer o número deixava o celular com o JS velho do
   cache. Agora o HTML do repositório leva só `?v=auto`, e quem SERVE a página troca, uma vez por servidor, cada
   `src|href="<arquivo>?v=<qualquer coisa>"` pela MARCA do próprio arquivo (o conteúdo dele): o ?v= muda quando aquele arquivo
   muda, e só ele.
   carimbar(html, { raiz, arquivoDe(ref) → caminho relativo à raiz | null, pagina }) → html
   - `arquivoDe` diz QUAL arquivo do disco a empresa entrega naquele endereço — GOOD e fábrica servem de jeitos diferentes
     (pasta compartilhada, rota que troca o arquivo), por isso cada uma passa o seu;
   - arquivo que não existe (ou endereço sem arquivo): ERRO — derruba o boot. Melhor do que uma página com ?v= de nada.
   caminhoNaUrl(ref, urlDaPagina) → o caminho que o navegador pede (`js/a.js` na página `/admin/x.html` → `/admin/js/a.js`).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const VA = require('./versao-automatica');

const TAG_COM_VERSAO = /((?:src|href)=")([^"?#]+)\?v=[^"#]*(")/g;

function caminhoNaUrl(ref, urlDaPagina) {
  return decodeURIComponent(new URL(ref, 'http://pagina.local' + (urlDaPagina || '/')).pathname);
}

function carimbar(html, o) {
  if (!o || !o.raiz || typeof o.arquivoDe !== 'function') throw new Error('versao-html: falta a raiz ou o arquivoDe');
  const pagina = o.pagina || '(pagina)';
  return String(html).replace(TAG_COM_VERSAO, (m, antes, ref, depois) => {
    const arq = o.arquivoDe(ref);
    const cheio = arq ? path.join(o.raiz, arq) : null;
    if (!cheio || !fs.existsSync(cheio) || !fs.statSync(cheio).isFile()) {
      throw new Error('versao-html: ' + pagina + ' pede "' + ref + '?v=" e ' + (arq ? 'o arquivo "' + arq + '" nao existe' : 'nenhum arquivo responde nesse endereco') + ' — corrija a pagina ou suba o arquivo');
    }
    return antes + ref + '?v=' + VA.criar({ raiz: o.raiz, arquivos: [arq], recalcular: o.recalcular === true }).marca + depois;
  });
}

module.exports = { carimbar, caminhoNaUrl, TAG_COM_VERSAO };
