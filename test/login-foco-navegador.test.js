'use strict';
// b824 (V-36) — O FOCO AUTOMATICO DO LOGIN NAO ROUBA O CAMPO QUE JA ESTA EM USO (3 empresas, Chromium de verdade).
//
// O caso (bateria do Codex, 08/12, e reproduzido aqui com 4 baterias ao mesmo tempo): o `ref-id-navegador` ficou 30s
// esperando a resposta do login. A requisicao nem saiu: o campo do usuario estava com "estos1" e a senha VAZIA — o
// `required` barrou o envio. A tela de login, ao aparecer, agenda `loginUser.focus()` para 100ms depois; quando a senha
// ja tinha recebido o foco e a digitacao caia nesse meio, o foco voltava pro usuario e o resto ia parar la.
// Conserto (auth.js da GOOD e js-AMB/auth.js da AMB/Girassol): o foco automatico so vai pro usuario se nenhum campo da
// tela de login estiver em uso.
//
// Prova, sem corrida com o relogio: a resposta do /api/auth/me fica PRESA ate o teste armar, dentro da pagina, um
// observador que poe o foco na senha no MESMO instante em que a tela aparece (antes dos 100ms); 400ms depois o foco
// tem que continuar na senha, e o que se digita vai pra senha. Sem ninguem tocar em nada, o foco continua indo pro
// usuario (o atalho de sempre). E o login entra.
// Roda com: node test/login-foco-navegador.test.js
const { subir } = require('./_boot-real');
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('FALHA Playwright nao instalado: ' + e.message); process.exit(1); }

const EMPRESAS = [{ nome: 'GOOD', rota: '' }, { nome: 'AMB', rota: '/amb', prefixo: 'AMB_' }, { nome: 'Girassol', rota: '/girassol', prefixo: 'GIRASSOL_' }];

(async () => {
  const env = {
    USERS: 'esto:s1:Esto,dono:s2:Dono', ADMIN_USER: 'dono', GOOD_USERS: 'esto:s1:Esto,dono:s2:Dono', GOOD_ADMIN_USER: 'dono',
    SESSION_SECRET: 'segredo-da-good-so-pra-teste-0123456789', ADMIN_SESSION_SECRET: 'segredo-fixo-de-teste-com-40-caracteres!!',
  };
  for (const e of EMPRESAS.slice(1)) { env[e.prefixo + 'USERS'] = 'esto:s1,dono:s2'; env[e.prefixo + 'ADMIN_USER'] = 'dono'; env[e.prefixo + 'SESSION_SECRET'] = 'segredo-da-' + e.nome.toLowerCase() + '-so-pra-teste-0123456789'; }
  const s = await subir({ env, tetoMs: 45000 });
  let navegador = null;
  try {
    ok(s.subiu, '⚠️ o server.js subiu' + (!s.subiu ? ' — ' + s.motivo + '\n' + s.fimDoLog() : ''));
    if (!s.subiu) throw new Error('nao subiu');
    navegador = await chromium.launch();
    for (const e of EMPRESAS) {
      console.log('\n── ' + e.nome);
      const url = 'http://127.0.0.1:' + s.porta + e.rota + '/';
      const ctx = await navegador.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
      await ctx.route('https://cdn.jsdelivr.net/**', (route) => route.abort());

      // ── 1. a senha ja esta em uso quando os 100ms vencem ──
      const page = await ctx.newPage();
      const presos = []; let soltar = false;
      await page.route('**/api/auth/me', async (route) => {
        if (!soltar) await new Promise((r) => presos.push(r));
        await route.continue();
      });
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => {
        const tela = document.getElementById('loginScreen');
        window.__focoDepois = new Promise((resolve) => {
          const obs = new MutationObserver(() => {
            if (!tela.classList.contains('show')) return;
            obs.disconnect();
            document.getElementById('loginPass').focus();   // na mesma volta em que a tela apareceu: antes dos 100ms
            setTimeout(() => resolve((document.activeElement || {}).id || ''), 400);
          });
          obs.observe(tela, { attributes: true, attributeFilter: ['class'] });
        });
      });
      soltar = true; presos.splice(0).forEach((r) => r());
      const ativo = await page.evaluate(() => window.__focoDepois);
      ok(ativo === 'loginPass', '⚠️ a senha recebeu o foco antes dos 100ms: o foco automatico NAO a tira dela (foco em "' + ativo + '")');
      await page.keyboard.type('s1');
      const campos = await page.evaluate(() => ({ u: document.getElementById('loginUser').value, p: document.getElementById('loginPass').value }));
      ok(campos.p === 's1' && campos.u === '', '  o que se digita vai pra senha, e o usuario fica como estava (usuario "' + campos.u + '", senha com ' + campos.p.length + ' caractere(s))');
      await page.fill('#loginUser', 'esto');
      const [resp] = await Promise.all([page.waitForResponse((r) => /\/api\/auth\/login/.test(r.url()), { timeout: 8000 }), page.click('#btnLogin')]);
      ok(resp.status() === 200, '  e o login entra (status ' + resp.status() + ')');
      await page.waitForSelector('#btnPacoteMeli', { timeout: 8000 });
      ok(true, '  a tela de triagem aparece');
      await page.close();

      // ── 2. ninguem tocou em nada: o foco vai pro usuario, como sempre ──
      const ctx2 = await navegador.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
      await ctx2.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
      const page2 = await ctx2.newPage();
      await page2.goto(url, { waitUntil: 'load' });
      await page2.waitForSelector('#loginScreen.show', { timeout: 8000 });
      const focou = await page2.waitForFunction(() => document.activeElement && document.activeElement.id === 'loginUser', null, { timeout: 5000 }).then(() => true, () => false);
      ok(focou, '⚠️ sem nenhum campo em uso, o foco automatico continua indo pro usuario');
      await ctx2.close();
      await ctx.close();
    }
  } catch (err) {
    falhas++; console.log('FALHA ' + (err && err.stack || err));
  } finally {
    if (navegador) await navegador.close().catch(() => {});
    await s.matar();
  }
  console.log(falhas ? '=== ' + falhas + ' FALHA(S)' : '=== todos passaram');
  process.exit(falhas ? 1 : 0);
})();
