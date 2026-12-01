'use strict';
// b815 (01/12, varredura de segurança): o repositório é PÚBLICO, e um comentário de exemplo em lib/nf-pessoa.js
// trazia um CPF com dígitos verificadores válidos — dado que pode ser de gente de verdade. Este teste lê os arquivos
// versionados e falha se aparecer CPF formatado (000.000.000-00) com dígitos VÁLIDOS fora da lista de fictícios
// conhecidos. CPF de mentira com dígito errado (os de teste costumam ser assim) não incomoda.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const FICTICIOS = new Set(['123.456.789-09', '111.111.111-11', '000.000.000-00', '999.999.999-99']);

function cpfValido(c) {
  const d = c.replace(/\D/g, '').split('').map(Number);
  if (d.length !== 11 || d.every((x) => x === d[0])) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); return (s * 10 % 11) % 10; };
  return dv(9) === d[9] && dv(10) === d[10];
}

let falhas = 0;
const ok = (c, m) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + m); };

/* a regra do dígito funciona (senão o teste passaria por nunca achar nada) */
ok(cpfValido('123.456.789-09') && !cpfValido('123.456.789-00') && !cpfValido('111.111.111-11'), 'a conta do dígito verificador confere');

const arquivos = execFileSync('git', ['ls-files', '-z'], { cwd: RAIZ, encoding: 'utf8' }).split('\0').filter(Boolean)
  .filter((f) => /\.(js|html|md|json|sql|txt|csv)$/i.test(f) && !f.startsWith('node_modules/'));
ok(arquivos.length > 50, 'leu os arquivos versionados (' + arquivos.length + ')');

const achados = [];
for (const f of arquivos) {
  let txt; try { txt = fs.readFileSync(path.join(RAIZ, f), 'utf8'); } catch (e) { continue; }
  for (const m of txt.match(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g) || []) {
    if (!FICTICIOS.has(m) && cpfValido(m)) achados.push(f);   // só o arquivo: o número não vai pro log
  }
}
ok(achados.length === 0, 'nenhum CPF válido (fora os fictícios) no código' + (achados.length ? ' — achado em: ' + [...new Set(achados)].join(', ') : ''));

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
