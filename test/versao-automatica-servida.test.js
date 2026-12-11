'use strict';
// 11/12 — VERSAO AUTOMATICA NA PAGINA SERVIDA (boot real, as 3 empresas). Prova, pagina por pagina, que:
//   - a versao do servidor sai como "versão dd/mm hh:mm" — GOOD no /health (`version`), AMB e Girassol no /<empresa>/status
//     (`versao: 'Devolucoes versão ...'`) — e e a hora do arquivo mais novo da conta de cada uma;
//   - em cada pagina servida, TODO ?v= e a marca do arquivo que aquele endereco REALMENTE entrega. O teste nao usa o
//     resolvedor do servidor: ele baixa cada script/estilo pelo endereco e procura, no disco, o UNICO arquivo com aquele
//     conteudo (o base-amb.js sai com os marcadores %%...%% preenchidos). Se o servidor carimbar com a marca de um arquivo e
//     entregar outro (pasta compartilhada da GOOD x copia da fabrica, rota propria), o ?v= nao bate e o teste acusa;
//   - nenhum `?v=auto` sai cru, nem pelo endereco do proprio arquivo (/index.html, /amb/index-AMB.html);
//   - toda pagina do disco que tem ?v= esta na lista abaixo (pagina nova com ?v= precisa de rota que carimba — e de uma
//     linha aqui).
// O carimbo e a lib (mudar um arquivo muda so o ?v= dele, arquivo que falta derruba): test/versao-automatica.
// Roda com: node test/versao-automatica-servida.test.js
const fs = require('fs');
const path = require('path');
const { subir } = require('./_boot-real');
const VA = require('../lib/versao-automatica');
const FONTE_PAINEL = require('./_fonte-painel');   // o painel cru (com as tags e os ?v=), nao a fonte composta
const R = path.join(__dirname, '..');
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };

const EMPRESAS = [
  { nome: 'GOOD', rota: '', cookie: 'sessao' },
  { nome: 'AMB', rota: '/amb', prefixo: 'AMB_', cookie: 'sessao_amb' },
  { nome: 'Girassol', rota: '/girassol', prefixo: 'GIRASSOL_', cookie: 'sessao_girassol' },
];
const PAINEL = 'amb-devolucoes/public-AMB/painel-AMB.html', INDEX_FAB = 'amb-devolucoes/public-AMB/index-AMB.html';
const PAGINAS = [
  { emp: 'GOOD', url: '/', origem: 'public/index.html' },
  { emp: 'GOOD', url: '/index.html', origem: 'public/index.html' },
  { emp: 'GOOD', url: '/admin/relatorios.html', origem: 'public/admin/relatorios.html', admin: true },
  { emp: 'GOOD', url: '/painel-devolucoes.html', origem: PAINEL, admin: true },
  { emp: 'GOOD', url: '/painel-novo.html', origem: PAINEL, admin: true },
];
for (const e of EMPRESAS.slice(1)) {
  PAGINAS.push({ emp: e.nome, url: e.rota + '/', origem: INDEX_FAB }, { emp: e.nome, url: e.rota + '/index-AMB.html', origem: INDEX_FAB },
    { emp: e.nome, url: e.rota + '/painel', origem: PAINEL, admin: true }, { emp: e.nome, url: e.rota + '/painel-AMB.html', origem: PAINEL, admin: true },
    { emp: e.nome, url: e.rota + '/defeitos-AMB.html', origem: 'amb-devolucoes/public-AMB/defeitos-AMB.html' },
    { emp: e.nome, url: e.rota + '/admin/relatorios.html', origem: 'public/admin/relatorios.html', admin: true });
}

// os arquivos que o front pode receber (o teste acha qual deles o endereco entregou pelo CONTEUDO)
const ler = (a) => fs.readFileSync(path.join(R, a), 'utf8').replace(/\r\n/g, '\n');
const CANDIDATOS = [];
(function varrer(dir) {
  for (const n of fs.readdirSync(path.join(R, dir))) {
    const rel = dir + '/' + n;
    if (fs.statSync(path.join(R, rel)).isDirectory()) varrer(rel);
    else if (/\.(js|css)$/.test(n)) CANDIDATOS.push(rel);
  }
})('public');
(function varrer(dir) {
  for (const n of fs.readdirSync(path.join(R, dir))) {
    const rel = dir + '/' + n;
    if (fs.statSync(path.join(R, rel)).isDirectory()) varrer(rel);
    else if (/\.(js|css)$/.test(n)) CANDIDATOS.push(rel);
  }
})('amb-devolucoes/public-AMB');
const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function entregou(corpo, arq) {
  const c = ler(arq), b = String(corpo).replace(/\r\n/g, '\n');
  if (!/"%%[A-Z_]+%%"/.test(c)) return b === c;
  // base-amb.js: o servidor preenche os marcadores com a empresa (JSON de texto)
  return new RegExp('^' + c.split(/"%%[A-Z_]+%%"/).map(escapar).join('"[^"\\n]*"') + '$').test(b);
}

(async () => {
  // ── toda pagina do disco com ?v= esta na lista ──
  const comV = [];
  for (const raiz of ['public', 'amb-devolucoes/public-AMB']) {
    (function varrer(dir) {
      for (const n of fs.readdirSync(path.join(R, dir))) {
        const rel = dir + '/' + n;
        if (fs.statSync(path.join(R, rel)).isDirectory()) varrer(rel);
        else if (/\.html$/.test(n) && /\?v=/.test(path.join(R, rel) === FONTE_PAINEL.PAINEL ? FONTE_PAINEL.fonteCrua() : ler(rel))) comV.push(rel);
      }
    })(raiz);
  }
  const semRota = comV.filter((f) => !PAGINAS.some((p) => p.origem === f));
  ok(comV.length >= 5 && !semRota.length, '⚠️ toda pagina do disco com ?v= tem endereco carimbado na lista (' + comV.length + ')' + (semRota.length ? ' — SEM ROTA: ' + semRota.join(', ') : ''));

  const env = {
    USERS: 'esto:s1:Esto,dono:s2:Dono', ADMIN_USER: 'dono', GOOD_USERS: 'esto:s1:Esto,dono:s2:Dono', GOOD_ADMIN_USER: 'dono',
    SESSION_SECRET: 'segredo-da-good-so-pra-teste-0123456789', ADMIN_SESSION_SECRET: 'segredo-fixo-de-teste-com-40-caracteres!!',
  };
  for (const e of EMPRESAS.slice(1)) { env[e.prefixo + 'USERS'] = 'esto:s1,dono:s2'; env[e.prefixo + 'ADMIN_USER'] = 'dono'; env[e.prefixo + 'SESSION_SECRET'] = 'segredo-da-' + e.nome.toLowerCase() + '-so-pra-teste-0123456789'; }
  const s = await subir({ env, tetoMs: 45000 });
  try {
    ok(s.subiu, '⚠️ o server.js subiu com as 3 empresas' + (!s.subiu ? ' — ' + s.motivo + '\n' + s.fimDoLog() : ''));
    if (!s.subiu) throw new Error('nao subiu');

    // ── a versao do servidor ──
    const HORA = /^\d\d\/\d\d \d\d:\d\d$/;
    const h = JSON.parse((await s.pedir('/health')).corpo);
    const esperadaGood = VA.criar({ raiz: R, pastas: [['lib', /\.js$/]], arquivos: ['server.js'], recalcular: true }).texto;
    ok(HORA.test(esperadaGood) && h.version === 'versão ' + esperadaGood && /^[0-9a-f]{12}$/.test(h.server_js_sha1),
      '⚠️ GOOD: /health `version` = "versão dd/mm hh:mm" (o arquivo mais novo de server.js + lib/) e o server_js_sha1 continua — ' + JSON.stringify(h.version));
    const esperadaFab = VA.criar({ raiz: R, pastas: [['amb-devolucoes', /\.js$/], ['amb-devolucoes/lib-AMB', /\.js$/], ['lib', /\.js$/]], recalcular: true }).texto;
    for (const e of EMPRESAS.slice(1)) {
      const st = JSON.parse((await s.pedir(e.rota + '/status')).corpo);
      ok(st.versao === 'Devolucoes versão ' + esperadaFab, '⚠️ ' + e.nome + ': /status `versao` = "Devolucoes versão dd/mm hh:mm" — ' + JSON.stringify(st.versao));
    }

    // ── cada pagina: todo ?v= e a marca do arquivo que o endereco entrega ──
    const cookies = {};
    for (const e of EMPRESAS) {
      const r = await s.pedir(e.rota + '/api/auth/login', { metodo: 'POST', corpo: { usuario: 'dono', senha: 's2' } });
      cookies[e.nome] = ((r.headers['set-cookie'] || []).find((x) => x.startsWith(e.cookie + '=')) || '').split(';')[0];
    }
    ok(EMPRESAS.every((e) => cookies[e.nome]), '  login do admin nas 3 (as paginas de admin tambem sao conferidas)');
    const marcas = new Map();
    for (const p of PAGINAS) {
      const r = await s.pedir(p.url, { cookie: p.admin ? cookies[p.emp] : null });
      const html = String(r.corpo);
      const tags = [...html.matchAll(/(?:src|href)="([^"?#]+)\?v=([^"#]*)"/g)];
      const errados = [];
      for (const [, ref, v] of tags) {
        const u = new URL(ref, 'http://x' + p.url).pathname;
        const a = await s.pedir(u, { cookie: p.admin ? cookies[p.emp] : null });
        const quem = a.status === 200 ? CANDIDATOS.filter((f) => entregou(a.corpo, f)) : [];
        if (quem.length !== 1) { errados.push(u + ' (status ' + a.status + ', ' + quem.length + ' arquivo(s) com esse conteudo: ' + quem.join(' ') + ')'); continue; }
        const certa = VA.criar({ raiz: R, arquivos: [quem[0]], recalcular: true }).marca;
        if (v !== certa) errados.push(u + ' ?v=' + v + ' — o endereco entrega ' + quem[0] + ', marca ' + certa);
        marcas.set(quem[0], certa);
      }
      const nV = (html.match(/\?v=/g) || []).length;
      ok(r.status === 200 && tags.length > 0 && tags.length === nV && !/\?v=auto/.test(html) && !errados.length,
        '⚠️ ' + p.emp + ' ' + p.url + ': ' + tags.length + ' ?v=, todos com a marca do arquivo que o endereco entrega' + (r.status !== 200 ? ' — status ' + r.status : '')
        + (/\?v=auto/.test(html) ? ' — SAIU `?v=auto` CRU' : '') + (tags.length !== nV ? ' — ' + nV + ' ?v= na pagina, ' + tags.length + ' em tag' : '') + (errados.length ? ' — ' + errados.join(' | ') : ''));
    }
    ok(new Set(marcas.values()).size === marcas.size && marcas.size >= 20, '  ' + marcas.size + ' arquivos diferentes, ' + new Set(marcas.values()).size + ' marcas diferentes (cada arquivo a sua)');
    ok(marcas.has('public/js/helpers.js') && marcas.has('amb-devolucoes/public-AMB/js-AMB/auth.js') && marcas.has('public/js/auth.js'),
      '  inclusive o compartilhado (o helpers.js da fabrica vem da pasta da GOOD) e as duas copias do auth.js (cada empresa a sua)');
  } catch (err) {
    falhas++; console.log('FALHA ' + (err && err.stack || err));
  } finally {
    await s.matar();
  }
  console.log(falhas ? '=== ' + falhas + ' FALHA(S)' : '=== todos passaram');
  process.exit(falhas ? 1 : 0);
})();
