'use strict';
require('./_fonte-fabrica');   // docs/MODULARIZACAO.md: le a fabrica (app-AMB.js) com os blocos de lib-AMB de volta no lugar
// b816 (V-31, 02/12) — O RELOGIO DA ESPREITA PASSOU DE 3 PARA 15 MIN, NAS 3 EMPRESAS.
// Medido no Supabase (log de 24 h, dado do dono): 98% do log do projeto do Devolucoes eram as consultas que a espreita
// faz a cada remontagem (devolucoes, devolucoes_girassol, devolucoes_amb, espreita_notas*), ~11.700/dia, cada uma com
// a lista inteira de pedidos na URL. O log ia a ~2 GB/mes contra 1 GB do plano gratis. As fontes (ML, Shopee, Magalu)
// so se atualizam a cada 25-30 min — remontar a cada 3 min nao trazia nada novo.
// O que NAO pode mudar: o painel da GOOD continua abrindo na hora (serve o cache) e cada abertura remonta por tras;
// a rota da Girassol/AMB continua montando a cada abertura; o cache da GOOD vale o mesmo tempo do relogio (senao,
// com o relogio em 15 e o cache em 3, toda abertura depois de 3 min esperaria uma montagem inteira).
// Codigo legado (server.js monolitico): inspecao de fonte com marcadores estaveis (test/_recorte.js).
const fs = require('fs');
const path = require('path');
const { entreMarcadores } = require('./_recorte');
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };
const semComentario = (s) => s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

const SRV = semComentario(fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8'));
const APP = semComentario(fs.readFileSync(path.join(__dirname, '..', 'amb-devolucoes', 'app-AMB.js'), 'utf8'));

/* GOOD */
const ttl = SRV.match(/^const ESP_CACHE_TTL = (.+?);/m);
ok(!!ttl, 'GOOD: ESP_CACHE_TTL existe');
ok(ttl && eval(ttl[1]) === 15 * 60 * 1000, 'GOOD: o cache da espreita vale 15 min (era 3)');
const relogios = SRV.match(/agendaGood\.intervalo\(preAquecerEspreita, [^)]+\)/g) || [];
ok(relogios.length === 1, 'GOOD: um relogio so pro pre-aquecimento da espreita (achei ' + relogios.length + ')');
ok(relogios[0] === 'agendaGood.intervalo(preAquecerEspreita, ESP_CACHE_TTL)', 'GOOD: o relogio usa o MESMO tempo do cache (ESP_CACHE_TTL)');
ok(SRV.indexOf('const ESP_CACHE_TTL') < SRV.indexOf('agendaGood.intervalo(preAquecerEspreita'), 'GOOD: a constante vem antes do relogio (sem TDZ no boot)');
ok(/agendaGood\.daquiA\(preAquecerEspreita, 90 \* 1000\);/.test(SRV), 'GOOD: a primeira montagem continua 90 s depois do boot');

const rota = entreMarcadores(SRV, "app.get('/api/admin/espreita', requerAdmin", '\napp.');
ok(/if \(!forcar && ESP_CACHE && \(agora - ESP_CACHE_TS\) < ESP_CACHE_TTL\) \{/.test(rota), 'GOOD: a rota serve o cache enquanto ele tem menos que ESP_CACHE_TTL');
ok(/if \(!ESP_MONTANDO\) \{\s*ESP_MONTANDO = montarEspreita\(\)\s*\.then\(r => \{ guardarCacheEspreita\(r\); \}\)/.test(rota), 'GOOD: e cada abertura com cache remonta por tras, como antes');
ok(/const forcar = req\.query\.fresh === '1';/.test(rota), 'GOOD: ?fresh=1 continua forcando a montagem na hora');

/* GIRASSOL e AMB (a fabrica) */
const relAMB = APP.match(/drenagem\.intervalo\(\(\) => preAquecerEspreitaAMB\('relogio'\), [^)]+\);/g) || [];
ok(relAMB.length === 1 && relAMB[0] === "drenagem.intervalo(() => preAquecerEspreitaAMB('relogio'), 15 * 60 * 1000);", 'Girassol/AMB: o relogio da espreita e de 15 min (era 3)');
ok(/router\.get\('\/api\/espreita', auth\.requerLogin, async \(req, res\) => \{\s*res\.json\(await montarEspreitaAMBUnica\(\)\);/.test(APP), 'Girassol/AMB: a rota continua montando na hora a cada abertura');

console.log('');
console.log(falhas === 0 ? '=== TODOS OS CASOS PASSARAM' : '=== ' + falhas + ' FALHA(S)');
process.exit(falhas ? 1 : 0);
