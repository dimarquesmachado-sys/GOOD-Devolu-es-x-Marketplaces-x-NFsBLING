'use strict';
// b817 — O OLHO DA SENHA NA TELA DE LOGIN, com o Chromium de verdade e o server.js (3 empresas; o arquivo e um so).
//
// O dono (04/12): "Qdo digita a senha nao tem como ver nem aquele olho. Fica só *****" — e, sobre o Devoluções: "no
// devoluções tb precisa". public/js/senha-olho.js poe o olho dentro do campo da senha; a AMB e a Girassol pedem
// js-AMB/senha-olho.js e a fabrica entrega o MESMO arquivo (JS_COMPARTILHADOS).
//
// Prova, na tela de cada empresa (GOOD na raiz, AMB em /amb, Girassol em /girassol), no celular (320, 360, 412) e no
// notebook (1366):
//   1. o olho esta DENTRO do campo, a direita, e nada passa da borda (a pagina nao rola de lado);
//   2. tocou: a senha aparece (a mesma que foi digitada), o olho fica riscado, o nome muda ("Esconder a senha"), o
//      cursor continua no campo; tocou de novo: esconde;
//   3. tocar no olho NAO tenta entrar (nenhum POST no login); o Enter no campo, com a senha certa, entra de verdade;
//   4. o campo sem maiuscula nem corretor (com a senha a mostra o teclado nao muda as letras);
//   5. o espaco ate o botao Entrar e o de antes (14 px) e o olho nao herda o botao azul de largura inteira;
//   6. a AMB e a Girassol recebem o MESMO arquivo da GOOD (nao ha copia).
// Roda com: node test/senha-olho-navegador.test.js     (CAPTURA_SENHA_OLHO=<pasta> salva as capturas de tela)
const fs = require('fs');
const path = require('path');
const { subir } = require('./_boot-real');
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('FALHA Playwright nao instalado: ' + e.message); process.exit(1); }

const EMPRESAS = [{ nome: 'GOOD', rota: '', js: '/js/senha-olho.js' }, { nome: 'AMB', rota: '/amb', prefixo: 'AMB_', js: '/amb/js-AMB/senha-olho.js' },
  { nome: 'Girassol', rota: '/girassol', prefixo: 'GIRASSOL_', js: '/girassol/js-AMB/senha-olho.js' }];
const TELAS = [{ w: 320, h: 640, cel: true }, { w: 360, h: 740, cel: true }, { w: 412, h: 915, cel: true }, { w: 1366, h: 768, cel: false }];
const CAPTURA = process.env.CAPTURA_SENHA_OLHO || '';
const FONTE = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'senha-olho.js'), 'utf8');

(async () => {
  const env = {
    USERS: 'esto:Senha-Comprida-1:Esto,dono:s2:Dono', ADMIN_USER: 'dono', GOOD_USERS: 'esto:Senha-Comprida-1:Esto,dono:s2:Dono', GOOD_ADMIN_USER: 'dono',
    SESSION_SECRET: 'segredo-da-good-so-pra-teste-0123456789', ADMIN_SESSION_SECRET: 'segredo-fixo-de-teste-com-40-caracteres!!',
  };
  for (const e of EMPRESAS.slice(1)) { env[e.prefixo + 'USERS'] = 'esto:Senha-Comprida-1,dono:s2'; env[e.prefixo + 'ADMIN_USER'] = 'dono'; env[e.prefixo + 'SESSION_SECRET'] = 'segredo-da-' + e.nome.toLowerCase() + '-so-pra-teste-0123456789'; }
  const s = await subir({ env, tetoMs: 45000 });
  let navegador = null;
  try {
    ok(s.subiu, '⚠️ o server.js subiu' + (!s.subiu ? ' — ' + s.motivo + '\n' + s.fimDoLog() : ''));
    if (!s.subiu) throw new Error('nao subiu');

    // 6. um arquivo so: as tres empresas recebem o mesmo
    for (const e of EMPRESAS) {
      const r = await s.pedir(e.js);
      ok(r.status === 200 && r.corpo === FONTE && /javascript/.test(r.headers['content-type'] || ''), e.nome + ': ' + e.js + ' entrega o arquivo unico (public/js/senha-olho.js)');
    }

    navegador = await chromium.launch();
    for (const e of EMPRESAS) {
      for (const t of TELAS) {
        const rot = e.nome + ' ' + t.w + 'px: ';
        const ctx = await navegador.newContext(Object.assign({ viewport: { width: t.w, height: t.h }, deviceScaleFactor: CAPTURA ? 2 : 1 }, t.cel ? { isMobile: true, hasTouch: true } : {}));
        const page = await ctx.newPage();
        const errosJs = []; page.on('pageerror', (err) => errosJs.push(String(err && err.message || err)));
        await page.route(/^https:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());   // CDN de fora: nada a ver com o login
        const logins = []; page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/auth\/login$/.test(r.url())) logins.push(r.url()); });
        await page.goto('http://127.0.0.1:' + s.porta + e.rota + '/', { waitUntil: 'load' });
        await page.waitForSelector('#loginScreen.show #loginOlho', { timeout: 10000 });
        // b821 — a tela poe o cursor no Usuario 100 ms DEPOIS de aparecer (o setTimeout do auth.js, nas 3 empresas). Sem
        // esperar isso, o cursor pulava pro Usuario depois do toque no olho (medido: foco "loginUser" em 2 de 10 rodadas)
        await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'loginUser', null, { timeout: 10000 });
        await page.fill('#loginUser', 'esto');
        await page.fill('#loginPass', 'Senha-Comprida-1');
        const med = () => page.evaluate(() => {
          const i = document.getElementById('loginPass'), o = document.getElementById('loginOlho'), b = document.getElementById('btnLogin');
          const ri = i.getBoundingClientRect(), ro = o.getBoundingClientRect(), rb = b.getBoundingClientRect(), cs = getComputedStyle(o);
          return { rola: document.documentElement.scrollWidth > innerWidth, dentro: ro.left >= ri.left && ro.right <= ri.right && ro.top >= ri.top && ro.bottom <= ri.bottom,
            direita: Math.round(ri.right - ro.right), olhoL: Math.round(ro.width), textoAteOlho: parseFloat(getComputedStyle(i).paddingRight) >= ro.width,
            gap: Math.round(rb.top - ri.bottom), fundo: cs.backgroundColor, tipo: i.type, valor: i.value, foco: document.activeElement && document.activeElement.id,
            pressed: o.getAttribute('aria-pressed'), nome: o.getAttribute('aria-label'), riscado: /M4 4l16 16/.test(o.innerHTML), btnTipo: o.type,
            cap: i.getAttribute('autocapitalize'), cor: i.getAttribute('autocorrect'), spell: i.getAttribute('spellcheck') };
        });
        const a = await med();
        ok(!a.rola && a.dentro && a.direita <= 3 && a.olhoL >= 40 && a.textoAteOlho, rot + 'o olho dentro do campo, a direita, e o texto nao passa por baixo dele; nada vaza (' + JSON.stringify([a.rola, a.dentro, a.direita, a.olhoL]) + ')');
        ok(a.tipo === 'password' && a.pressed === 'false' && a.nome === 'Mostrar a senha' && !a.riscado && a.btnTipo === 'button', rot + 'comeca escondida, o olho aberto, do tipo button');
        ok(a.cap === 'off' && a.cor === 'off' && a.spell === 'false', rot + 'o campo sem maiuscula nem corretor');
        ok(a.gap === 14 && /rgba\(0, 0, 0, 0\)|transparent/.test(a.fundo), rot + 'o espaco ate o Entrar e o de antes (14 px) e o olho sem o fundo azul (' + a.gap + ', ' + a.fundo + ')');
        await page.focus('#loginPass');
        if (t.cel) await page.tap('#loginOlho'); else await page.click('#loginOlho');
        const b = await med();
        ok(b.tipo === 'text' && b.valor === 'Senha-Comprida-1' && b.riscado && b.pressed === 'true' && b.nome === 'Esconder a senha' && b.foco === 'loginPass', rot + 'tocou: a senha aparece (a mesma), o olho riscado, o cursor no campo (' + JSON.stringify([b.tipo, b.valor === 'Senha-Comprida-1', b.riscado, b.pressed, b.foco]) + ')');
        if (CAPTURA) await page.screenshot({ path: path.join(CAPTURA, e.nome + '-' + t.w + '.png') });
        if (t.cel) await page.tap('#loginOlho'); else await page.click('#loginOlho');
        const c = await med();
        ok(c.tipo === 'password' && !c.riscado && c.pressed === 'false' && c.nome === 'Mostrar a senha' && c.foco === 'loginPass', rot + 'tocou de novo: esconde (' + JSON.stringify([c.tipo, c.riscado, c.pressed, c.foco]) + ')');
        await page.waitForTimeout(150);
        ok(logins.length === 0, rot + 'tocar no olho nao tenta entrar');
        if (t.w === 412) {   // o Enter continua entrando (uma vez por empresa: o login de verdade)
          await page.press('#loginPass', 'Enter');
          await page.waitForSelector('#appContainer', { state: 'visible', timeout: 10000 }).catch(() => {});
          const entrou = await page.evaluate(() => getComputedStyle(document.getElementById('appContainer')).display !== 'none');
          ok(logins.length === 1 && entrou, rot + 'o Enter no campo entra de verdade (o login nao mudou) (' + JSON.stringify([logins.length, entrou]) + ')');
        }
        ok(errosJs.length === 0, rot + 'sem erro de JS' + (errosJs.length ? ': ' + errosJs.join(' | ') : ''));
        await ctx.close();
      }
    }
  } catch (err) {
    ok(false, 'o teste quebrou: ' + (err && err.stack || err));
  } finally {
    if (navegador) await navegador.close();
    s.matar();
  }
  console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTUDO OK — o olho da senha no login, nas 3 empresas');
  process.exit(falhas ? 1 : 0);
})();
