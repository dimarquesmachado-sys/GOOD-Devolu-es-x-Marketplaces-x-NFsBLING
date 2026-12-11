'use strict';
// 11/12 — VERSAO AUTOMATICA (o padrao do Mover-Pedidos: lib/versao-automatica.js, copiada SEM MUDAR, + lib/versao-html.js).
// O dono: "Dá pra trabalhar em mais de um PR ao mesmo tempo" — antes, todo PR subia o numero na MESMA linha do server.js, do
// app-AMB.js e de cada ?v= do HTML, e dois PRs abertos brigavam. Agora:
//   1. a lib (a mesma do Mover-Pedidos): a marca e a do CONTEUDO (fim de linha do Windows nao conta, o nome conta, arquivo
//      novo que casa entra sozinho, o que nao casa nao); a hora e a do arquivo mais novo, em Brasilia ("dd/mm hh:mm");
//      calculada uma vez (guardada — `recalcular` calcula de novo); sem arquivo nenhum, erro;
//   2. o carimbo do HTML: cada `src|href="<arquivo>?v=<qualquer coisa>"` vira a marca DO PROPRIO arquivo; mudar um arquivo
//      muda so o ?v= dele; arquivo que nao existe (ou endereco sem arquivo) e ERRO (o boot cai);
//   3. o fonte: nenhum ?v= com numero (so `?v=auto`), nenhum numero de build no server.js nem no app-AMB.js, e a regra no
//      CLAUDE.md.
// A pagina SERVIDA de cada empresa (o ?v= e a marca do arquivo que o endereco entrega): test/versao-automatica-servida.
// Roda com: node test/versao-automatica.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const R = path.join(__dirname, '..');
const VA = require('../lib/versao-automatica');
const VH = require('../lib/versao-html');
const { fonteCruaFabrica } = require('./_fonte-fabrica');   // a fabrica crua (a linha da VERSAO mora no app-AMB.js)
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };
const lanca = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(String(e && e.message)); } };

// ── 1. a lib, como no Mover-Pedidos (scripts/teste-versao-automatica.js de la) ──
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'versao-auto-'));
try {
  const esc = (a, t, ms) => { const p = path.join(tmp, a); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); if (ms) fs.utimesSync(p, ms / 1000, ms / 1000); };
  const T = (iso) => Date.parse(iso);
  esc('app/b.js', 'b\n', T('2026-12-11T12:00:00Z')); esc('app/a.html', 'a\n', T('2026-12-11T17:05:30Z')); esc('app/notas.txt', 'n', T('2026-12-12T09:00:00Z')); esc('outro/c.js', 'c', T('2026-12-12T09:00:00Z'));
  const O = { raiz: tmp, pastas: [['app', /\.(js|html)$/]], recalcular: true };
  const v = VA.criar(O);
  ok(JSON.stringify([v.arquivos, /^[0-9a-f]{12}$/.test(v.marca), v.id === v.marca, v.quando, v.texto]) === JSON.stringify([['app/a.html', 'app/b.js'], true, true, '2026-12-11T17:05:30.000Z', '11/12 14:05']),
    '⚠️ lib: os que casam, em ordem; a hora do mais novo (o .txt nao casa), em Brasilia — ' + v.texto);
  esc('app/b.js', 'b\r\n'); ok(VA.criar(O).marca === v.marca, '  fim de linha do Windows nao conta');
  esc('app/b.js', 'b \n'); ok(VA.criar(O).marca !== v.marca, '  uma letra muda a marca');
  esc('app/b.js', 'b\n'); ok(VA.criar(O).marca === v.marca, '  voltou o conteudo: a mesma marca');
  esc('outro/c.js', 'cc'); esc('app/notas.txt', 'nn'); ok(VA.criar(O).marca === v.marca, '  o que nao esta na conta nao muda');
  esc('app/d.js', 'd'); ok(VA.criar(O).marca !== v.marca, '  arquivo novo que casa entra sozinho');
  fs.rmSync(path.join(tmp, 'app', 'd.js'));
  fs.renameSync(path.join(tmp, 'app', 'b.js'), path.join(tmp, 'app', 'b2.js')); ok(VA.criar(O).marca !== v.marca, '  o nome conta');
  fs.renameSync(path.join(tmp, 'app', 'b2.js'), path.join(tmp, 'app', 'b.js'));
  ok(JSON.stringify(VA.criar({ raiz: tmp, pastas: [['app', /\.html$/]], arquivos: ['outro/c.js', 'app/a.html'], recalcular: true }).arquivos) === JSON.stringify(['app/a.html', 'outro/c.js']), '  os avulsos, sem repetir');
  const G = { raiz: tmp, pastas: [['app', /\.(js|html)$/]] };
  const g1 = VA.criar(G); esc('app/b.js', 'outra coisa'); const g2 = VA.criar(G);
  ok(g1 === g2, '⚠️ guardada: o servidor calcula uma vez (a mesma, mesmo com o arquivo mudado)');
  ok(VA.criar(O).marca !== g1.marca, '  o `recalcular` ve a mudanca');
  for (const f of ['a.html', 'b.js']) fs.utimesSync(path.join(tmp, 'app', f), 0, 0);
  const antes = Date.now(), z = VA.criar(O);
  ok(Date.parse(z.quando) >= antes - 1000 && Date.parse(z.quando) <= Date.now() + 1000, '  a hora do disco zerada (1970): a de agora, nao "31/12 21:00"');
  ok(lanca(() => VA.criar({ raiz: tmp, pastas: [['app', /\.nada$/]], recalcular: true }), /nenhum arquivo/), '  versao de nada: erro');
  ok(VA.textoDa(T('2026-12-31T03:00:00Z')) === '31/12 00:00' && VA.textoDa(T('2027-01-01T02:59:00Z')) === '31/12 23:59', '  Brasilia, 24 h');

  // ── 2. o carimbo do HTML ──
  esc('site/js/a.js', 'A1'); esc('site/js/b.js', 'B1'); esc('site/estilo.css', 'C1'); esc('outra-pasta/c.js', 'X1');
  const pagina = '<link rel="stylesheet" href="estilo.css?v=auto">\n<script src="js/a.js?v=auto"></script>\n<script src="js/b.js?v=b123"></script>\n'
    + '<script src="/compartilhado/c.js?v=auto"></script>\n<script src="js/sem-versao.js"></script>\n<a href="#x">x</a>';
  const arquivoDe = (ref) => { const u = VH.caminhoNaUrl(ref, '/'); return u.startsWith('/compartilhado/') ? 'outra-pasta' + u.slice('/compartilhado'.length) : 'site' + u; };
  const marca = (arq) => VA.criar({ raiz: tmp, arquivos: [arq], recalcular: true }).marca;
  const vs = (h) => Object.fromEntries([...h.matchAll(/(?:src|href)="([^"?]+)\?v=([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const c1 = VH.carimbar(pagina, { raiz: tmp, pagina: 'teste', arquivoDe, recalcular: true });
  const v1 = vs(c1);
  ok(v1['estilo.css'] === marca('site/estilo.css') && v1['js/a.js'] === marca('site/js/a.js') && v1['js/b.js'] === marca('site/js/b.js') && v1['/compartilhado/c.js'] === marca('outra-pasta/c.js'),
    '⚠️ carimbo: cada ?v= (src e href, `auto` ou numero velho) vira a marca DO PROPRIO arquivo — inclusive o que vem de outra pasta — ' + JSON.stringify(v1));
  ok(new Set(Object.values(v1)).size === 4, '  quatro arquivos, quatro marcas');
  ok(c1.includes('<script src="js/sem-versao.js"></script>') && c1.includes('<a href="#x">x</a>'), '  tag sem ?v= fica como estava');
  esc('site/js/a.js', 'A2');
  const v2 = vs(VH.carimbar(pagina, { raiz: tmp, pagina: 'teste', arquivoDe, recalcular: true }));
  ok(v2['js/a.js'] !== v1['js/a.js'] && v2['js/b.js'] === v1['js/b.js'] && v2['estilo.css'] === v1['estilo.css'] && v2['/compartilhado/c.js'] === v1['/compartilhado/c.js'],
    '⚠️ mudou o a.js: muda SO o ?v= dele (os outros continuam iguais)');
  ok(lanca(() => VH.carimbar('<script src="js/sumiu.js?v=auto"></script>', { raiz: tmp, pagina: 'pagina-x', arquivoDe }), /pagina-x pede "js\/sumiu\.js\?v=" e o arquivo "site\/js\/sumiu\.js" nao existe/),
    '⚠️ arquivo que a pagina pede e nao existe: ERRO com a pagina e o arquivo (o boot cai — melhor que ?v= de nada)');
  ok(lanca(() => VH.carimbar('<script src="js/a.js?v=auto"></script>', { raiz: tmp, pagina: 'pagina-y', arquivoDe: () => null }), /pagina-y pede "js\/a\.js\?v=" e nenhum arquivo responde/),
    '  endereco que nenhum arquivo responde: ERRO');
  ok(lanca(() => VH.carimbar('<script src="js?v=auto"></script>', { raiz: tmp, pagina: 'pasta', arquivoDe }), /nao existe/), '  uma PASTA nao vale como arquivo');
  ok(VH.caminhoNaUrl('relatorios.js', '/admin/relatorios.html') === '/admin/relatorios.js' && VH.caminhoNaUrl('js-AMB/a.js', '/painel') === '/js-AMB/a.js'
    && VH.caminhoNaUrl('/js/x.js', '/admin/y.html') === '/js/x.js', '  o endereco que o navegador pede, relativo a pagina');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

// ── 3. o fonte ──
const ler = (a) => fs.readFileSync(path.join(R, a), 'utf8');
const fontes = [];
(function varrer(dir) {
  for (const n of fs.readdirSync(path.join(R, dir))) {
    const rel = dir ? dir + '/' + n : n;
    if (/^(node_modules|\.git|test|docs|sql)$/.test(n) && !dir) continue;
    const st = fs.statSync(path.join(R, rel));
    if (st.isDirectory()) { if (n !== 'node_modules' && n !== '.git') varrer(rel); }
    else if (/\.(js|html)$/.test(n)) fontes.push(rel);
  }
})('');
const comNumero = [];
for (const f of fontes) {
  // tag de verdade (no HTML ou numa string JS): caminho sem barra invertida nem <...> (fica de fora regex e comentario-modelo)
  for (const m of ler(f).matchAll(/(?:src|href)=\\?["']([^"'?\\<>]+)\?v=([\w.%-]*)\\?["']/g)) if (m[2] !== 'auto') comNumero.push(f + ': ' + m[1] + '?v=' + m[2]);
}
ok(fontes.length > 50 && comNumero.length === 0, '⚠️ fonte: nenhum ?v= com numero — so `?v=auto` (' + fontes.length + ' arquivos .js/.html) ' + (comNumero.length ? JSON.stringify(comNumero.slice(0, 6)) : ''));
const srv = ler('server.js'), fab = fonteCruaFabrica();
ok(/version: 'versão ' \+ VERSAO_GOOD\.texto/.test(srv) && !/version: '\d/.test(srv) && !/version: '[^']*\bb\d{3}/.test(srv), '⚠️ server.js: a version do /health e a automatica (sem numero de build)');
ok(/const VERSAO = 'Devolucoes versão ' \+ require\('\.\.\/lib\/versao-automatica'\)\.criar\(/.test(fab) && !/'Devolucoes b\d+'/.test(fab), '⚠️ app-AMB.js: a VERSAO da fabrica e a automatica (sem numero de build)');
ok(ler('lib/versao-automatica.js').includes("module.exports = { criar, textoDa };"), '  a lib do Mover-Pedidos esta aqui');
const cm = ler('CLAUDE.md');
ok(/Versão AUTOMÁTICA — NÃO suba número de versão em PR nenhum/.test(cm), '⚠️ CLAUDE.md: a regra "Versão AUTOMÁTICA — NÃO suba número de versão em PR nenhum"');

console.log(falhas ? '=== ' + falhas + ' FALHA(S)' : '=== todos passaram');
process.exit(falhas ? 1 : 0);
