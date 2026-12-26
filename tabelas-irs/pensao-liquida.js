/* Simulador de pensao liquida 2027 - literaciafinanceira.pt/simulador-pensao-liquida
   Usa o LF kit (pedrofintech/lf-site-assets, kit/), o motor de retencao do tabelas-irs.js e o aumento do aumento-pensoes.js
   (mesmo repositorio). Monta-se em #lf-pl.
   Regras:
   - Aumento de 2027: window.__lfPensoesSimular (aumento-pensoes.js). As percentagens mudam so la, na constante CONFIG.
   - IRS: tabelas de pensoes VIII a XI. Continente: data/irs.json, atualizado sozinho pelo atualizar_irs.py. Acores e Madeira:
     RET_A e RET_M do tabelas-irs.js. Quando essas passarem a 2027, mudar ANO_REG aqui em baixo.
     A parcela por dependente das pensoes (DEP_PENSAO no tabelas-irs.js) tambem se atualiza a mao.
   - ADSE: 3,5% das pensoes acima de 635 EUR, sem a pensao poder ficar abaixo de 635 EUR (artigo 47.o do DL n.o 118/83).
   - Subsidios de ferias e de Natal: mesmo valor da pensao e retencao a parte (artigo 99.o-D do CIRS), por isso o ano sao 14 pagamentos iguais.
   - T26: tabelas de pensoes de 2026 das tres regioes, fixas, so para calcular o que a pessoa recebia em 2026. NAO ATUALIZAR. */
(function () {
  'use strict';
  if (window.__lfPlInit) return;
  window.__lfPlInit = true;

  var ANO = 2027;
  var ANO_REG = { A: 2026, M: 2026 };
  var anoC = 2026;
  var ADSE = 0.035, ADSE_MIN = 635;
  var DEP26 = { nc: 34.29, c2: 21.43, c1: 42.86 };
  /* [pensao mensal ate, taxa em %, parcela a abater ou [taxa, fator, constante]] */
  var T26 = {
    C: {
      VIII: [[920,0,0],[1042,12.5,[12.5,2.6,1320.92]],[1100,15.7,[15.7,1.35,1627.01]],[1133,15.7,111.7],[1239,21.2,174.02],[1869,24.1,209.96],[2114,31.1,340.79],[2361,34.9,421.13],[3462,43.1,614.74],[5833,44.6,666.67],[18332,50.5,1010.82],[null,53,1469.12]],
      IX: [[920,0,0],[1042,12.5,[12.5,2.6,1381.69]],[1100,12.5,[12.5,1.728,1553.11]],[1170,12.5,97.88],[1526,15.9,137.66],[1884,19.28,189.24],[2314,21.77,236.16],[3245,27.92,378.48],[3480,32.33,521.59],[6085,32.37,522.99],[18350,42.93,1165.57],[null,53,3013.42]],
      X: [[1816,0,0],[2063,24.1,437.66],[2492,31.1,582.07],[3280,34.9,676.77],[4598,43.1,945.73],[6627,44.6,1014.7],[18529,50.5,1405.7],[null,53,1868.93]],
      XI: [[2257,0,0],[2782,18.22,411.23],[3359,23.73,564.52],[4074,30.17,780.84],[6266,36.37,1033.43],[18169,46.97,1697.63],[null,53,2793.23]] },
    A: {
      VIII: [[966,0,0],[1042,8.75,[8.75,2.6,1438.38]],[1100,10.99,[10.99,1.35,1840.67]],[1133,11.97,120.67],[1239,14.84,153.19],[1869,17.86,190.61],[2114,22.27,273.04],[2361,24.43,318.71],[3462,28.28,409.61],[5833,29.25,443.2],[18332,32.83,652.03],[null,34.45,949.01]],
      IX: [[1055,0,0],[1100,8.75,[8.75,1.7,1703.51]],[1159,8.75,91.25],[1511,11.13,118.84],[1866,13.49,154.5],[2291,15.24,187.16],[3212,19.54,285.68],[3445,22.63,384.94],[6025,22.66,385.98],[18168,30.45,855.33],[null,34.45,1582.05]],
      X: [[2202,0,0],[2492,21.77,481.51],[3280,24.43,547.8],[4598,30.17,736.08],[6627,31.22,784.36],[18529,34.85,1024.93],[null,36.57,1343.63]],
      XI: [[2821,0,0],[3293,16.61,478.97],[3994,21.12,627.49],[6266,25.46,800.83],[18169,32.88,1265.77],[null,37.1,2032.51]] },
    M: {
      VIII: [[980,0,0],[1028,8.72,[8.72,2.6,1356.92]],[1099,12.04,[12.04,1.35,1696.78]],[1218,13.04,108.16],[1843,20.61,200.37],[2248,23.3,249.95],[2450,25.79,305.93],[3362,31.72,451.22],[4904,32.6,480.81],[5758,34.13,555.85],[19327,36.18,673.89],[null,38.55,1131.94]],
      IX: [[1028,0,0],[1099,8.72,[8.72,1.834,1635.71]],[1218,8.72,85.84],[1804,13.06,138.71],[2172,17.71,222.6],[2984,20.23,277.34],[3914,22.78,353.44],[4142,23.49,381.23],[4616,28.08,571.35],[19327,29.93,656.75],[null,38.55,2322.74]],
      X: [[2197,0,0],[2362,22.3,489.94],[3173,25.46,564.58],[4104,29.77,701.34],[5476,31.22,760.85],[5950,34.13,920.21],[19517,36.16,1041],[null,38.55,1507.46]],
      XI: [[2918,0,0],[3844,10.04,292.97],[4409,14.49,464.03],[5858,18.13,624.52],[5950,25.54,1058.6],[19196,32.65,1481.65],[null,38.55,2614.22]] }
  };

  function el(id) { return document.getElementById(id); }
  function radio(name) { var r = document.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ''; }
  function f(v) { return window.LFK && LFK.fmt ? LFK.fmt(v) : (Math.round(v * 100) / 100) + '€'; }
  function pct(v) { return (window.LFK && LFK.fmt ? LFK.fmt(v, { currency: false }) : String(Math.round(v * 100) / 100)) + '%'; }
  function c(v) { return Math.round(v * 100) / 100; }
  function kv(a, b, total) { return '<div class="lfk-kv' + (total ? ' is-total' : '') + '"><span>' + a + '</span><span>' + b + '</span></div>'; }

  function irs26(p, sit, dep, def, reg) {
    var k = def ? (sit === 'c1' ? 'XI' : 'X') : (sit === 'c1' ? 'IX' : 'VIII'), t = T26[reg][k], i = 0;
    while (t[i][0] !== null && p > t[i][0]) i++;
    if (t[i][1] === 0) return 0;
    var parcela = typeof t[i][2] === 'number' ? t[i][2] : t[i][2][0] / 100 * t[i][2][1] * (t[i][2][2] - p);
    return Math.max(0, p * t[i][1] / 100 - parcela - DEP26[sit] * dep);
  }
  function adse(p) { return p > ADSE_MIN ? Math.min(c(p * ADSE), c(p - ADSE_MIN)) : 0; }

  /* Exposto para testes */
  function simular(o) {
    var a = o.modo === '2026' ? window.__lfPensoesSimular(o.p) : null;
    var bruto = a ? a.nova : o.p;
    var x = window.__lfIrsCalc(bruto, 'H', o.sit, o.dep, o.def, o.reg).ret;
    var irs = c(x.valor), ad = o.adse ? adse(bruto) : 0;
    var r = { bruto: bruto, irs: irs, adse: ad, liquido: c(bruto - irs - ad), tabela: x.k, aumento: a };
    r.ano = c(r.liquido * 14);
    if (a) {
      r.irs26 = c(irs26(o.p, o.sit, o.dep, o.def, o.reg));
      r.liquido26 = c(o.p - r.irs26 - (o.adse ? adse(o.p) : 0));
      r.mais = c(r.liquido - r.liquido26);
    }
    return r;
  }
  window.__lfPlSimular = simular;

  function html() {
    var dep = '';
    for (var d = 0; d <= 5; d++) dep += '<option value="' + d + '">' + (d === 0 ? 'Nenhum' : d) + '</option>';
    var ajuda = function (t) { return '<span class="lfk-help-wrap"><span class="lfk-help" tabindex="0" aria-label="Ajuda"></span><span class="lfk-help-box">' + t + '</span></span>'; };
    return '' +
      '<div class="lfk-calc">' +
      '<div class="lfk-calc-form"><div class="lfk-calc-inner">' +
      '<div class="lfk-calc-title">Calculadora de pensão líquida</div>' +
      '<form class="lfk-stack" id="pl-form" onsubmit="return false">' +
      '<div class="lfk-field"><label class="lfk-label" for="pl-valor">Pensão bruta por mês' + ajuda('O valor antes dos descontos, que vem no recibo da pensão. Não somes o subsídio de férias nem o de Natal.') + '</label>' +
      '<div class="lfk-input-wrap"><input class="lfk-input lfk-num" id="pl-valor" name="pensao" inputmode="decimal" value="1.200"><span class="lfk-unit">€</span></div></div>' +
      '<div class="lfk-field"><span class="lfk-label">Este valor é da pensão de' + ajuda('Se escreveste o que recebias em 2026, o simulador junta primeiro o aumento de janeiro de 2027. Quem se reformou durante 2026 também tem este aumento.') + '</span>' +
      '<div class="lfk-radios">' +
      '<label class="lfk-radio"><input type="radio" name="pl-modo" value="2026" checked> <span>2026, sem o aumento</span></label>' +
      '<label class="lfk-radio"><input type="radio" name="pl-modo" value="2027"> <span>2027, já com o aumento</span></label>' +
      '</div></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="pl-regiao">Morada fiscal</label>' +
      '<select class="lfk-input" id="pl-regiao" name="regiao"><option value="C">Portugal continental</option><option value="A">Região Autónoma dos Açores</option><option value="M">Região Autónoma da Madeira</option></select></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="pl-sit">Estado civil' + ajuda('Para o IRS, quem vive em união de facto conta como casado. Escolhe "um titular" se só um dos dois tem rendimentos, ou se um deles ganha 95% ou mais do total.') + '</label>' +
      '<select class="lfk-input" id="pl-sit" name="sit"><option value="nc">Não casado</option><option value="c2">Casado, dois titulares</option><option value="c1">Casado, um titular</option></select></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="pl-dep">Dependentes</label>' +
      '<select class="lfk-input" id="pl-dep" name="dep">' + dep + '</select></div>' +
      '<div class="lfk-field"><label class="lfk-check"><input type="checkbox" id="pl-def" name="def"> <span>Tenho um grau de incapacidade de 60% ou mais</span></label></div>' +
      '<div class="lfk-field"><label class="lfk-check"><input type="checkbox" id="pl-adse" name="adse"> <span>Desconto para a ADSE</span></label></div>' +
      '<button type="button" class="lfk-btn is-block" id="pl-calcular">Calcular</button>' +
      '</form></div></div>' +
      '<div class="lfk-calc-results" id="pl-area">' +
      '<div id="pl-resultados" hidden>' +
      '<div class="lfk-card">' +
      '<div class="lfk-card-head"><h2 class="lfk-h-sm">Resultados</h2></div>' +
      '<div id="pl-r-linhas"></div>' +
      '<p class="lfk-summary" style="margin-top:1.5rem" id="pl-r-frase"></p>' +
      '<div id="pl-r-alerta"></div>' +
      '</div></div>' +
      '<div class="lfk-empty" id="pl-placeholder"><p>Preenche os dados e clica em <b>Calcular</b> para veres os resultados.</p></div>' +
      '</div>' +
      '</div>';
  }

  var DE = { C: 'do continente', A: 'dos Açores', M: 'da Madeira' };

  function calcular() {
    var p = LFK.num(el('pl-valor').value);
    if (!(p > 0) || !window.__lfIrsCalc || !window.__lfPensoesSimular) return false;
    var o = { p: p, modo: radio('pl-modo'), reg: el('pl-regiao').value, sit: el('pl-sit').value, dep: parseInt(el('pl-dep').value, 10) || 0, def: el('pl-def').checked, adse: el('pl-adse').checked };
    var r = simular(o), a = r.aumento;

    var l = kv('Pensão líquida por mês em ' + ANO, f(r.liquido), true);
    l += kv('Pensão bruta' + (a && a.aumento > 0 ? ' com o aumento de ' + pct(c(a.pct * 100)) : ''), f(r.bruto));
    l += kv('Retenção de IRS', f(r.irs));
    if (o.adse) l += kv('ADSE (3,5%)', f(r.adse));
    if (a) {
      l += kv('Recebias em 2026, líquido', f(r.liquido26));
      l += kv('Diferença por mês', (r.mais > 0 ? '+' : '') + f(r.mais));
    }
    l += kv('Líquido por ano (14 pagamentos)', f(r.ano));
    el('pl-r-linhas').innerHTML = l;

    var frase = '';
    if (a && a.aumento > 0) frase += 'A tua pensão sobe ' + f(a.aumento) + ' brutos por mês e ' + (r.mais >= a.aumento ? 'recebes esse valor por inteiro' : 'ficas com ' + f(r.mais) + ' depois dos descontos') + '. ';
    else if (a) frase += 'As pensões acima de ' + f(a.l12) + ' não são atualizadas em ' + ANO + ', por isso o valor bruto fica igual. ';
    frase += r.irs > 0
      ? 'A Tabela ' + r.tabela + ' ' + DE[o.reg] + ' retém ' + pct(c(r.irs / r.bruto * 100)) + ' da pensão. '
      : 'Com este valor não tens retenção de IRS. ';
    frase += 'Nos meses do subsídio de férias e do subsídio de Natal recebes o dobro.';
    el('pl-r-frase').textContent = frase;

    var av = [], anoT = o.reg === 'C' ? anoC : ANO_REG[o.reg];
    if (a && a.aumento > 0 && !window.__lfPensoesConfig.final) av.push('O aumento é uma previsão, calculada com a inflação definitiva de novembro. Falta a portaria que o fixa.');
    if (anoT < ANO) av.push('O IRS está calculado com as tabelas de ' + anoT + ', as que estão em vigor. As de ' + ANO + ' saem por despacho no início do ano e o simulador passa a usá-las.');
    el('pl-r-alerta').innerHTML = av.length ? '<div class="lfk-alert is-warn" style="margin-top:1rem">' + av.join(' ') + '</div>' : '';
  }

  function lerAno() {
    var sc = document.querySelector('script[src*="pensao-liquida.js"]');
    if (!sc || !window.fetch) return;
    fetch(sc.src.replace(/pensao-liquida\.js.*$/, 'data/irs.json') + '?d=' + new Date().toISOString().slice(0, 10)).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var m = d && d.retencao && /(\d{4})$/.exec(d.retencao.inicio || '');
      if (m) anoC = parseInt(m[1], 10);
    }).catch(function () {});
  }

  function montar() {
    var root = el('lf-pl');
    if (!root) return;
    lerAno();
    root.className = 'lfk';
    root.innerHTML = html();
    if (LFK.selects) LFK.selects(root);
    /* O site usa o Lenis (scroll suave): data-lenis-prevent devolve o scroll nativo a cada lista */
    Array.prototype.forEach.call(root.querySelectorAll('.lfk-dd-list'), function (l) { l.setAttribute('data-lenis-prevent', ''); });
    /* Banner (componente nativo, #pl-pub): entre o formulario e o placeholder, depois a seguir aos resultados */
    var pub = el('pl-pub'), area = el('pl-area');
    if (pub && area) { pub.style.marginTop = '0'; area.insertBefore(pub, el('pl-placeholder')); }
    if (LFK.numInputs) LFK.numInputs(root);
    if (LFK.theme) LFK.theme(root);
    LFK.calc(el('pl-calcular'), { results: '#pl-resultados', empty: '#pl-placeholder', run: calcular });
  }

  function iniciar() {
    if (window.LFK && LFK.calc && window.__lfIrsCalc && window.__lfPensoesSimular) montar();
    else setTimeout(iniciar, 50);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
