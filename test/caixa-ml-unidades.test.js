'use strict';
// b812 (V-27) — NO MERCADO LIVRE, A DEVOLUCAO NAO TEM MAIS CAIXAS DO QUE UNIDADES VENDIDAS.
//
// Dono, 30/11 (Girassol): card "⏳ CAIXA 1/2 — 1 de 2 caixas triadas — aguardando 1 pacote(s)" numa devolucao de
// 1 unidade de 1 produto, que vai numa caixa so. Era o 5o caso da mesma familia (11/09 registro repetido, 14/10
// etiqueta trocada, 29/10 Shopee, 31/10 trecho do CD). Medido na captura (rota /api/debug/capturadas): DOIS registros
// da MESMA claim, 1 unidade, duas etiquetas — uma MEL... vista pela ultima vez em "ready_to_ship" e outra "shipped",
// com 3 h entre as duas ultimas vistas. A regra de 14/10 so descarta a etiqueta velha se ela sumiu 6 h antes da outra:
// aqui nao descartou, e cada etiqueta virou uma caixa.
//
// Conserto que nao depende da forma do furo: uma caixa leva pelo menos 1 unidade. A captura do ML grava em
// produto_qtd as unidades DA VENDA (soma dos order_items), entao a conta de caixas de um pedido do ML para nesse numero.
//
// Parte 1: a contagem (lib/devolucao-parcial.js), com o formato real dos registros (numeros de pedido/claim/etiqueta
//          trocados — o repo e publico).
// Parte 2: as 3 empresas DE VERDADE (server.js → PostgREST real → PostgreSQL 16 com o schema de producao): a captura no
//          banco, a triagem gravada pela rota, e o painel do admin (/api/admin/devolucoes) sem o "CAIXA 1/2" — prova
//          tambem que as consultas das duas listas (GOOD e fabrica) trazem a coluna produto_qtd do banco.
// Roda com: node test/caixa-ml-unidades.test.js
const { esperadoDeCapturadas, anotar } = require('../lib/devolucao-parcial');
const { subirPostgres } = require('./_postgres-descartavel');
const { subirPostgrestReal } = require('./_postgrest-real');
const { subir } = require('./_boot-real');
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };

// o caso do dono, no formato que a captura devolve (as colunas que a lista do painel pede)
const PED = '2000099900000001';
const casoDoDono = (extra) => [
  Object.assign({ pedido: PED, marketplace: 'ml', tipo_tiktok: null, status: 'ready_to_ship', shipment: null, rastreio: 'MEL40000000001FMDOR01',
    visto_por_ultimo: '2026-11-11T11:21:39.763+00:00', claim_id: '5600000001', return_sn: null, no_cd_ml: 'false', produto_qtd: 1 }, extra),
  Object.assign({ pedido: PED, marketplace: 'ml', tipo_tiktok: null, status: 'shipped', shipment: null, rastreio: 'J6H3XXXXXXXXXXXXXXXXXXXX2A',
    visto_por_ultimo: '2026-11-11T14:27:39.906+00:00', claim_id: '5600000001', return_sn: null, no_cd_ml: 'false', produto_qtd: 1 }, extra),
];

console.log('── parte 1: a contagem');
{
  ok(esperadoDeCapturadas(casoDoDono())[PED] === 1, '⚠️ V-27 o caso do dono (1 unidade, 1 claim, 2 etiquetas vistas com 3 h de diferenca): espera 1 caixa, nao 2');
  ok(esperadoDeCapturadas(casoDoDono({ marketplace: 'mercadolivre' }))[PED] === 1, '  o rotulo antigo "mercadolivre" tambem e ML');
  ok(esperadoDeCapturadas(casoDoDono({ produto_qtd: '1' }))[PED] === 1, '  quantidade que chega como texto ("1") vale igual');
  // 1 unidade em DUAS claims (o caso de 11/09: "duas claims, ou a mesma vista por duas rotas"): 1 caixa
  const duasClaims = casoDoDono(); duasClaims[1] = Object.assign({}, duasClaims[1], { claim_id: '5600000002' });
  ok(esperadoDeCapturadas(duasClaims)[PED] === 1, '⚠️ V-27 1 unidade em duas claims diferentes: 1 caixa (a regra nao depende da claim)');
  // 3 envios do mesmo pedido de 1 unidade, sem claim nenhuma (linha antiga): 1
  const semClaim = casoDoDono({ claim_id: null }).concat([{ pedido: PED, marketplace: 'ml', status: 'shipped', rastreio: 'TERCEIRA', produto_qtd: 1 }]);
  ok(esperadoDeCapturadas(semClaim)[PED] === 1, '  3 etiquetas, sem claim, 1 unidade: 1 caixa');

  // o que NAO pode mudar
  const doisReais = [
    { pedido: 'P2', marketplace: 'ml', status: 'shipped', shipment: 'S1', claim_id: '1', produto_qtd: 2 },
    { pedido: 'P2', marketplace: 'ml', status: 'shipped', shipment: 'S2', claim_id: '2', produto_qtd: 2 },
  ];
  ok(esperadoDeCapturadas(doisReais).P2 === 2, '⚠️ V-27 venda de 2 unidades voltando em 2 envios: continua esperando 2 caixas');
  ok(esperadoDeCapturadas(doisReais.concat([{ pedido: 'P2', marketplace: 'ml', status: 'shipped', shipment: 'S3', claim_id: '3', produto_qtd: 2 }])).P2 === 2,
    '  2 unidades e 3 envios: para em 2 (nunca mais caixas que unidades)');
  ok(esperadoDeCapturadas([doisReais[0]]).P2 === 1, '  2 unidades e 1 envio so: espera 1 (a trava so baixa a conta, nunca sobe)');
  ok(esperadoDeCapturadas([Object.assign({}, doisReais[0], { produto_qtd: 2 }), Object.assign({}, doisReais[1], { produto_qtd: 1 })]).P2 === 2,
    '  linhas do mesmo pedido com quantidades diferentes: vale a MAIOR (na duvida, espera mais)');
  ok(esperadoDeCapturadas(casoDoDono({ produto_qtd: null }))[PED] === 2, '  sem a quantidade (linha antiga, venda nao lida): igual a antes — na duvida, espera');
  for (const q of [0, -1, 1.5, 'abc', '']) {
    ok(esperadoDeCapturadas(casoDoDono({ produto_qtd: q }))[PED] === 2, '  quantidade invalida (' + JSON.stringify(q) + ') nao limita nada');
  }
  // TikTok: produto_qtd e o que cada SOLICITACAO cobre — 2 solicitacoes de 1 unidade = 2 caixas de verdade (o caso de 29/08)
  ok(esperadoDeCapturadas([
    { pedido: 'TK1', marketplace: 'tiktok', tipo_tiktok: 'RETURN_AND_REFUND', status: 'X', rastreio: 'TR1', produto_qtd: 1 },
    { pedido: 'TK1', marketplace: 'tiktok', tipo_tiktok: 'RETURN_AND_REFUND', status: 'X', rastreio: 'TR2', produto_qtd: 1 },
  ]).TK1 === 2, '⚠️ V-27 TikTok (uma solicitacao por item, 1 unidade cada): continua 2 caixas — a trava e so do ML');
  // Shopee: produto_qtd e o que cada DEVOLUCAO cobre
  ok(esperadoDeCapturadas([
    { pedido: 'SH1', marketplace: 'shopee', status: 'X', rastreio: 'BR111111111111A', return_sn: '2610010AAAAAAAA', produto_qtd: 1 },
    { pedido: 'SH1', marketplace: 'shopee', status: 'X', rastreio: 'BR222222222222B', return_sn: '2610010BBBBBBBB', produto_qtd: 1 },
  ]).SH1 === 2, '  Shopee com 2 devolucoes de 1 unidade: continua 2 caixas');

  // o card: 1 triagem + a captura do caso do dono → sem selo de parcial (o card volta ao normal)
  const [t] = anotar([{ id: 7, order_id: PED, created_at: '2026-11-30T21:40:00Z' }], esperadoDeCapturadas(casoDoDono()));
  ok(t && !t.parcial, '⚠️ V-27 o card do dono sai sem "CAIXA 1/2" e sem "aguardando outra caixa"' + (t && t.parcial ? ' (veio: ' + t.parcial.rotulo + ')' : ''));
}

const EMPRESAS = [
  { nome: 'GOOD', rota: '', sufixo: '', cookie: 'sessao', dados: 'good' },
  { nome: 'AMB', rota: '/amb', sufixo: '_amb', prefixo: 'AMB_', cookie: 'sessao_amb', dados: 'amb' },
  { nome: 'Girassol', rota: '/girassol', sufixo: '_girassol', prefixo: 'GIRASSOL_', cookie: 'sessao_girassol', dados: 'girassol' },
];
const json = (r) => { try { return JSON.parse(r.corpo); } catch (e) { return null; } };
const lit = (v) => v == null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'";

(async () => {
  console.log('\n── parte 2: o painel das 3 empresas com o banco de verdade');
  let pg = null, rest = null, s = null;
  try {
    pg = await subirPostgres();
    rest = await subirPostgrestReal(pg);
    const chave = rest.chave('service_role');
    const env = {
      SUPABASE_URL: rest.url, SUPABASE_KEY: chave, GOOD_SUPABASE_URL: rest.url, GOOD_SUPABASE_KEY: chave,
      USERS: 'esto:s1:Estoquista,dono:s2:Dono', ADMIN_USER: 'dono', GOOD_USERS: 'esto:s1:Estoquista,dono:s2:Dono', GOOD_ADMIN_USER: 'dono',
      SESSION_SECRET: 'segredo-da-good-so-pra-teste-0123456789', ADMIN_SESSION_SECRET: 'segredo-fixo-de-teste-com-40-caracteres!!',
    };
    for (const e of EMPRESAS.slice(1)) {
      env[e.prefixo + 'SUPABASE_URL'] = rest.url; env[e.prefixo + 'SUPABASE_KEY'] = chave;
      env[e.prefixo + 'USERS'] = 'esto:s1,dono:s2'; env[e.prefixo + 'ADMIN_USER'] = 'dono';
      env[e.prefixo + 'SESSION_SECRET'] = 'segredo-da-' + e.nome.toLowerCase() + '-so-pra-teste-0123456789';
    }
    s = await subir({ env, tetoMs: 60000 });
    ok(s.subiu, '  o server.js subiu falando com o PostgREST de verdade' + (!s.subiu ? ' — ' + s.motivo + '\n' + s.fimDoLog() : ''));
    if (!s.subiu) throw new Error('nao subiu');
    const login = async (e, u, p) => {
      const r = await s.pedir(e.rota + '/api/auth/login', { metodo: 'POST', corpo: { usuario: u, senha: p } });
      return ((r.headers['set-cookie'] || []).find((x) => x.startsWith(e.cookie + '=')) || '').split(';')[0];
    };
    // uma linha da captura, como a espreita grava (chave unica: empresa + marketplace + chave_marketplace)
    const capturar = (e, c) => pg.sql('insert into public.devolucoes_capturadas (empresa, marketplace, chave_marketplace, pedido, rastreio, produto_sku, produto_qtd, status, cru, visto_por_ultimo) values ('
      + [lit(e.dados), lit(c.marketplace), lit(c.rastreio), lit(c.pedido), lit(c.rastreio), lit('PM1'), c.produto_qtd == null ? 'null' : Number(c.produto_qtd), lit(c.status),
        lit(JSON.stringify({ claim_id: Number(c.claim_id), no_cd_ml: false, itens: [{ qtd: c.produto_qtd, sku: 'PM1' }] })) + '::jsonb', lit(c.visto_por_ultimo)].join(', ') + ')');

    for (const [i, e] of EMPRESAS.entries()) {
      console.log('\n── ' + e.nome);
      const esto = await login(e, 'esto', 's1'), dono = await login(e, 'dono', 's2');
      ok(esto && dono, '  login do estoquista e do admin');
      const p1 = '20000999' + i + '0000011', p2 = '20000999' + i + '0000022';   // o caso do dono / o controle de 2 unidades
      for (const c of casoDoDono()) capturar(e, Object.assign({}, c, { pedido: p1, rastreio: c.rastreio + i }));
      capturar(e, { pedido: p2, marketplace: 'ml', status: 'shipped', rastreio: 'CTRLA' + i, claim_id: '5611', produto_qtd: 2, visto_por_ultimo: '2026-11-11T14:00:00Z' });
      capturar(e, { pedido: p2, marketplace: 'ml', status: 'shipped', rastreio: 'CTRLB' + i, claim_id: '5612', produto_qtd: 2, visto_por_ultimo: '2026-11-11T14:00:00Z' });
      // a triagem da 1a caixa de cada pedido, gravada pela rota de verdade
      for (const [n, ped] of [[1, p1], [2, p2]]) {
        const r = await s.pedir(e.rota + '/api/triagem/aprovar', { metodo: 'POST', cookie: esto, corpo: {
          marketplace: 'mercadolivre', order_id: ped, shipment_id: '4800099' + i + n, buyer_nome: 'Cliente Teste', produto_sku: 'PM1',
          produto_titulo: 'Produto de teste', produto_qtd: 1, nf_numero: '9' + i + n, nf_serie: '1', fotos: [] } });
        ok(r.status === 200 && (json(r) || {}).ok === true, '  triagem do pedido ' + n + ' gravada (' + r.status + ' ' + String(r.corpo).slice(0, 160) + ')');
      }
      const antes = rest.pedidos.length;
      const r = await s.pedir(e.rota + '/api/admin/devolucoes', { cookie: dono });
      const lista = (json(r) || {}).aprovadas || [];
      const card = (ped) => lista.find((d) => String(d.order_id) === ped);
      const c1 = card(p1), c2 = card(p2);
      ok(r.status === 200 && c1 && c2, '  a lista do admin trouxe os 2 cards (' + r.status + ')');
      const leuCaptura = rest.pedidos.slice(antes).filter((p) => /devolucoes_capturadas/.test(p.caminho));
      ok(leuCaptura.length > 0 && leuCaptura.every((p) => p.status < 400), '  a consulta da captura foi aceita pelo PostgREST de verdade ('
        + leuCaptura.map((p) => p.status + ' ' + String(p.erro || '').slice(0, 120)).join(' | ') + ')');
      ok(c1 && !c1.parcial, '⚠️ V-27 ' + e.nome + ': o card de 1 unidade NAO diz "CAIXA 1/2 — aguardando outra caixa"' + (c1 && c1.parcial ? ' (veio: ' + c1.parcial.rotulo + ')' : ''));
      ok(c2 && c2.parcial && c2.parcial.esperadas === 2 && c2.parcial.completo === false,
        '  controle: a venda de 2 unidades em 2 envios continua "1 de 2 — aguardando" (' + JSON.stringify(c2 && c2.parcial && { esperadas: c2.parcial.esperadas, completo: c2.parcial.completo }) + ')');
    }
  } catch (err) {
    falhas++; console.log('FALHA ' + (err && err.stack || err));
    if (s && s.fimDoLog) console.log(s.fimDoLog());
  } finally {
    if (s) await s.matar();
    if (rest) rest.parar();
    if (pg) pg.parar();
  }
  console.log(falhas ? '\n=== ' + falhas + ' FALHA(S)' : '\n=== todos passaram');
  process.exit(falhas ? 1 : 0);
})();
