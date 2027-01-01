/* Simulador de IUC - literaciafinanceira.pt/simulador-iuc (formulário, HTML e CSS nos embeds da página no Webflow) */
(function(){
  /* Tabelas do Código do IUC em vigor em 2027 (redação da Lei n.º 82/2023, sem alterações nos OE de 2025, 2026 e 2027).
     O adicional do gasóleo mantém-se em 2027 pelo artigo 121.º da Lei n.º 71-D/2026. Atualizar todos os anos em janeiro. */
  var ANO = 2027;
  /* Categoria A (art. 9.º): [limite gasolina cm3, limite outros combustíveis cm3, posterior a 1995, 1990 a 1995, 1981 a 1989] */
  var TAB_A = [
    [1000, 1500, 19.90, 12.55, 8.80],
    [1300, 2000, 39.95, 22.45, 12.55],
    [1750, 3000, 62.40, 34.87, 17.49],
    [2600, Infinity, 158.31, 83.49, 36.09],
    [3500, null, 287.49, 156.54, 79.72],
    [Infinity, null, 512.23, 263.11, 120.90]
  ];
  /* Adicional do gasóleo, categoria A (art. 216.º da Lei n.º 82-B/2014): [limite cm3, posterior a 1995, 1990 a 1995, 1981 a 1989] */
  var ADIC_A = [[1500, 3.14, 1.98, 1.39], [2000, 6.31, 3.55, 1.98], [3000, 9.86, 5.51, 2.76], [Infinity, 25.01, 13.19, 5.70]];
  /* Categoria B (art. 10.º) */
  var B_CIL = [[1250, 31.77], [1750, 63.74], [2500, 127.35], [Infinity, 435.84]];
  var B_CO2 = [[120, 140, 65.15], [180, 205, 97.63], [250, 260, 212.04], [Infinity, Infinity, 363.25]]; /* [NEDC, WLTP, taxa] */
  var B_CO2_ADIC = [[180, 205, 0], [250, 260, 31.77], [Infinity, Infinity, 63.74]]; /* só 1.ª matrícula a partir de 2017 */
  var ADIC_B = [[1250, 5.02], [1750, 10.07], [2500, 20.12], [Infinity, 68.85]];
  /* Categoria E (art. 13.º): [limite cm3, posterior a 1996, 1992 a 1996], a partir de 120 cm3 */
  var TAB_E = [[250, 6.19, 0], [350, 8.76, 6.19], [500, 21.18, 12.53], [750, 63.62, 37.47], [Infinity, 138.15, 67.76]];
  var MINIMO = 10, LIM_DEF = 240;

  function r2(v){ return Math.round((v + 1e-9) * 100) / 100; }
  function coef(ano){ return ano <= 2007 ? 1 : ano === 2008 ? 1.05 : ano === 2009 ? 1.10 : 1.15; }
  function escalao(lista, v, col){ for (var i=0;i<lista.length;i++){ if (lista[i][col] !== null && v <= lista[i][col]) return lista[i]; } return lista[lista.length - 1]; }

  function calcIUC(d){
    var r = { adicional: 0, isencao: 0, total: 0, liquidado: 0 };
    if (!d.ano || d.ano < 1900 || d.ano > ANO) return { erro: 'Indica um ano da primeira matrícula entre 1900 e ' + ANO + '.' };
    if (d.tipo === 'mota'){
      if (d.ano < 1992) return { naoSujeito: 'As motas com primeira matrícula antes de 1992 não pagam IUC.' };
      r.cat = 'E';
      if (d.comb === 'eletrico') { r.isento = 'eletrico'; return r; }
      if (!d.cil || d.cil <= 0) return { erro: 'Indica a cilindrada da mota em cm³.' };
      if (d.cil < 120) { r.semTaxa = true; r.base = 0; }
      else { var e = escalao(TAB_E, d.cil, 0); r.base = d.ano > 1996 ? e[1] : e[2]; }
      r.liquidado = r2(r.base);
    } else {
      if (d.ano < 1981) return { naoSujeito: 'Os carros com primeira matrícula antes de 1981 não pagam IUC.' };
      var catB = d.ano > 2007 || (d.ano === 2007 && !d.antesJulho);
      r.cat = catB ? 'B' : 'A';
      if (d.comb === 'eletrico') { r.isento = 'eletrico'; return r; }
      if (!d.cil || d.cil <= 0) return { erro: 'Indica a cilindrada do carro em cm³.' };
      if (!catB){
        var faixa = d.ano >= 1996 ? 2 : d.ano >= 1990 ? 3 : 4;
        var col = d.comb === 'gasolina' ? 0 : 1;
        r.base = escalao(TAB_A, d.cil, col)[faixa];
        if (d.comb === 'gasoleo') r.adicional = escalao(ADIC_A, d.cil, 0)[faixa - 1];
        r.faixaA = faixa;
        r.liquidado = r2(r.base);
      } else {
        if (!d.co2 || d.co2 <= 0) return { erro: 'Indica as emissões de CO2 em g/km. Encontras o valor no certificado de conformidade do carro.' };
        var c = d.norma === 'nedc' ? 0 : 1;
        r.cil = escalao(B_CIL, d.cil, 0)[1];
        r.co2 = escalao(B_CO2, d.co2, c)[2];
        r.co2Adic = d.ano >= 2017 ? escalao(B_CO2_ADIC, d.co2, c)[2] : 0;
        r.coef = coef(d.ano);
        r.base = r2(r.cil + r.co2 + r.co2Adic);
        r.liquidado = r2((r.cil + r.co2 + r.co2Adic) * r.coef);
        if (d.comb === 'gasoleo') r.adicional = escalao(ADIC_B, d.cil, 0)[1];
      }
    }
    var bruto = r2(r.liquidado + r.adicional);
    r.bruto = bruto;
    if (d.def){
      var co2ok = r.cat !== 'B' || (d.norma === 'nedc' ? d.co2 <= 180 : d.co2 <= 205);
      r.defOk = co2ok;
      if (co2ok) r.isencao = Math.min(bruto, LIM_DEF);
    }
    r.total = r2(bruto - r.isencao);
    r.semCobranca = r.total > 0 && r.total < MINIMO;
    r.pagar = r.semCobranca ? 0 : r.total;
    return r;
  }

  window.__lfIucCalc = calcIUC; /* exposto para testes */

  var normaManual = false;
  function el(id){ return document.getElementById(id); }
  function q(s){ return document.querySelector(s); }
  function num(dtype){
    var i = q('input[data-type="' + dtype + '"]'); if (!i) return 0;
    var n = parseFloat(String(i.value).replace(/\s/g,'').replace(/\./g,'').replace(',', '.'));
    return isFinite(n) ? n : 0;
  }
  function setNum(dtype, v, milhares){
    var i = q('input[data-type="' + dtype + '"]'); if (!i || !isFinite(v)) return;
    var s = String(Math.round(v)); i.value = milhares ? s.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : s;
  }
  function pill(g){ var a = q('[data-iuc-pills="' + g + '"] .lfc-iuc-pill.is-active'); return a ? a.getAttribute('data-iuc-value') : ''; }
  function setPill(g, v){
    var all = document.querySelectorAll('[data-iuc-pills="' + g + '"] .lfc-iuc-pill'), ok = false, i;
    for (i=0;i<all.length;i++){ if (all[i].getAttribute('data-iuc-value') === v) ok = true; }
    if (!ok) return;
    for (i=0;i<all.length;i++){ all[i].classList.toggle('is-active', all[i].getAttribute('data-iuc-value') === v); }
  }
  function fmt(v){
    if (!isFinite(v)) return '-';
    var p = Math.abs(v).toFixed(2).split('.');
    return (v < 0 ? '- ' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1] + '€';
  }
  function fmtN(v){ return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtCoef(c){ return '× ' + c.toFixed(2).replace('.', ','); }
  function b(s){ return '<strong>' + s + '</strong>'; }
  function grupo(g, ver){
    var all = document.querySelectorAll('[data-iuc-group="' + g + '"]');
    for (var i=0;i<all.length;i++) all[i].classList.toggle('lfc-iuc-hidden', !ver);
  }
  function pillVis(g, v, ver){ var p = q('[data-iuc-pills="' + g + '"] [data-iuc-value="' + v + '"]'); if (p) p.style.display = ver ? '' : 'none'; }

  function lerDados(){
    return { tipo: pill('tipo'), comb: pill('comb'), ano: num('ano'), antesJulho: pill('mes2007') === 'antes',
      cil: num('cilindrada'), co2: num('co2'), norma: pill('norma'), def: pill('def') === 'sim' };
  }
  function aplicarVisibilidade(){
    var d = lerDados(), carro = d.tipo === 'carro';
    pillVis('comb', 'gasoleo', carro); pillVis('comb', 'gpl', carro);
    var lbl = q('[data-iuc-pills="comb"] [data-iuc-value="eletrico"]'); if (lbl) lbl.textContent = carro ? '100% elétrico' : 'Elétrica';
    if (!carro && (d.comb === 'gasoleo' || d.comb === 'gpl')) { setPill('comb', 'gasolina'); d.comb = 'gasolina'; }
    var ele = d.comb === 'eletrico';
    var catB = carro && (d.ano > 2007 || (d.ano === 2007 && !d.antesJulho));
    grupo('mes2007', carro && d.ano === 2007);
    grupo('cil', !ele);
    grupo('co2', catB && !ele);
    grupo('norma', catB && !ele);
    grupo('def-sec', !ele); grupo('def', !ele);
    if (!normaManual && d.ano >= 1981) setPill('norma', d.ano >= 2019 ? 'wltp' : 'nedc');
  }

  function linha(label, valor, nota){
    return '<div class="lfc-iuc-row"><div class="lfc-iuc-row-main"><span class="lfc-iuc-row-label">' + label + '</span><span class="lfc-iuc-row-value">' + valor + '</span></div><div class="lfc-iuc-row-note">' + (nota || '') + '</div></div>';
  }
  function txtCil(lista, v, col, un){
    for (var i=0;i<lista.length;i++){ if (lista[i][col] !== null && v <= lista[i][col]){ var de = 0; for (var j=i-1;j>=0;j--){ if (lista[j][col] !== null){ de = lista[j][col]; break; } }
      return (lista[i][col] === Infinity ? 'Mais de ' + fmtN(de) : de ? 'Mais de ' + fmtN(de) + ' até ' + fmtN(lista[i][col]) : 'Até ' + fmtN(lista[i][col])) + ' ' + un; } }
    return '';
  }
  var NOME_COMB = { gasolina: 'gasolina', gasoleo: 'gasóleo', gpl: 'GPL ou GNV', eletrico: 'elétrico' };
  var FAIXA_A = { 2: 'matrícula de 1996 a junho de 2007', 3: 'matrícula de 1990 a 1995', 4: 'matrícula de 1981 a 1989' };

  function abrirResultados(){
    var w = document.querySelectorAll('.all-results_wrapper');
    for (var i=0;i<w.length;i++){ w[i].style.display = 'block'; }
    var ph = document.querySelectorAll('.placeholder-results_wrapper');
    for (var j=0;j<ph.length;j++){ ph[j].style.display = 'none'; }
    el('lfc-iuc').classList.remove('lfc-iuc-hidden');
    function ir(){ var a = q('[results-anchor]'); if (!a) return; var t = a.getBoundingClientRect().top + window.pageYOffset - 96; if (t < 0) t = 0; try { window.scrollTo({ top: t, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, t); } }
    setTimeout(ir, 150); setTimeout(ir, 700);
  }
  function aviso(msg){
    el('iuc-aviso').innerHTML = msg; el('iuc-aviso').style.display = 'block';
    el('iuc-corpo').style.display = 'none'; abrirResultados();
  }

  function calcular(){
    el('iuc-aviso').style.display = 'none'; el('iuc-corpo').style.display = 'block';
    var d = lerDados(), r = calcIUC(d);
    if (r.erro) { aviso(r.erro); return; }
    var veic = d.tipo === 'mota' ? 'mota' : 'carro';
    var html = '', nota = '', resumo = '', extra = '';
    if (r.naoSujeito){
      el('iuc-total').textContent = fmt(0); el('iuc-n-total').textContent = 'Não sujeito a IUC';
      el('iuc-linhas').innerHTML = '';
      el('iuc-resumo').innerHTML = r.naoSujeito + ' O IUC só se aplica aos ' + (d.tipo === 'mota' ? 'motociclos matriculados desde 1992' : 'carros ligeiros matriculados desde 1981') + ' (artigo 2.º do Código do IUC).';
      el('iuc-extra').style.display = 'none'; abrirResultados(); return;
    }
    var catTxt = r.cat === 'A' ? 'Carro com 1.ª matrícula entre 1981 e junho de 2007: paga pela cilindrada, combustível e idade' : r.cat === 'B' ? 'Carro com 1.ª matrícula a partir de julho de 2007: paga pela cilindrada e pelo CO2' : 'Motas, ciclomotores, triciclos e quadriciclos com matrícula desde 1992';
    html += linha('Categoria', r.cat, catTxt);
    if (r.isento === 'eletrico'){
      el('iuc-total').textContent = fmt(0); el('iuc-n-total').textContent = 'Isento';
      html += linha('Isenção', '100%', 'Veículos exclusivamente elétricos (artigo 5.º, n.º 1, alínea e) do Código do IUC)');
      el('iuc-linhas').innerHTML = html;
      el('iuc-resumo').innerHTML = 'Os veículos ' + b('100% elétricos') + ' estão isentos de IUC, seja qual for o ano. Os híbridos e os híbridos plug-in não estão: pagam pela cilindrada e pelas emissões de CO2.';
      el('iuc-extra').style.display = 'none'; abrirResultados(); return;
    }
    if (r.cat === 'B'){
      var nn = d.norma === 'nedc' ? 'NEDC' : 'WLTP', col = d.norma === 'nedc' ? 0 : 1;
      html += linha('Componente da cilindrada', fmt(r.cil), txtCil(B_CIL, d.cil, 0, 'cm³'));
      html += linha('Componente do CO2', fmt(r.co2), txtCil(B_CO2, d.co2, col, 'g/km') + ' (' + nn + ')');
      if (r.co2Adic > 0) html += linha('Taxa adicional de CO2', fmt(r.co2Adic), 'Carros com 1.ª matrícula a partir de 2017 e mais de ' + (d.norma === 'nedc' ? '180' : '205') + ' g/km (' + nn + ')');
      html += linha('Coeficiente do ano', fmtCoef(r.coef), r.coef === 1 ? '1.ª matrícula em 2007' : r.coef < 1.15 ? '1.ª matrícula em ' + d.ano : '1.ª matrícula em 2010 ou depois');
      if (r.adicional > 0) html += linha('Imposto (cilindrada e CO2)', fmt(r.liquidado), fmt(r.base) + ' ' + fmtCoef(r.coef));
    } else if (r.cat === 'A'){
      html += linha('Taxa da tabela', fmt(r.base), 'A ' + NOME_COMB[d.comb] + ', ' + txtCil(TAB_A, d.cil, d.comb === 'gasolina' ? 0 : 1, 'cm³').toLowerCase() + ', ' + FAIXA_A[r.faixaA]);
    } else {
      html += linha('Taxa da tabela', fmt(r.base), r.semTaxa ? 'Abaixo de 120 cm³ não há taxa' : txtCil(TAB_E, d.cil, 0, 'cm³') + ', matrícula ' + (d.ano > 1996 ? 'posterior a 1996' : 'de 1992 a 1996'));
    }
    if (r.adicional > 0) html += linha('Adicional do gasóleo', fmt(r.adicional), 'Taxa fixa para carros a gasóleo, cobrada com o IUC desde 2015');
    if (d.def && r.cat){
      if (r.defOk) html += linha('Isenção por incapacidade', '- ' + fmt(r.isencao), 'Até 240€ por ano, num só veículo. Pede-se nas Finanças até ao fim de fevereiro');
      else html += linha('Isenção por incapacidade', fmt(0), 'Não se aplica: o carro emite mais de ' + (d.norma === 'nedc' ? '180 g/km (NEDC)' : '205 g/km (WLTP)'));
    }
    el('iuc-linhas').innerHTML = html;
    el('iuc-total').textContent = fmt(r.pagar);
    if (r.semCobranca) nota = 'O imposto é de ' + fmt(r.total) + ', mas um total abaixo de 10€ não é cobrado';
    else if (r.pagar === 0) nota = r.isencao > 0 ? 'Isento' : 'Sem IUC a pagar';
    else if (d.ano === ANO) nota = 'No ano da matrícula pagas nos 30 dias a seguir ao prazo do registo';
    else nota = r.pagar > 500 ? 'Pagas em julho e outubro de 2027, ou tudo em julho' : 'Pagas em outubro de 2027, se o IUC de todos os teus veículos não passar de 500€';
    el('iuc-n-total').textContent = nota;

    if (r.semCobranca) resumo = 'O IUC ' + (d.tipo === 'mota' ? 'desta mota' : 'deste carro') + ' é de ' + b(fmt(r.total)) + '. Se for o teu único veículo, não pagas nada: as Finanças não cobram IUC quando o total dos teus veículos fica abaixo de 10€ (artigo 16.º, n.º 11 do Código do IUC).';
    else if (r.pagar === 0 && r.isencao > 0) resumo = 'Com a isenção por incapacidade, não pagas IUC por ' + (d.tipo === 'mota' ? 'esta mota' : 'este carro') + '. A isenção cobre até 240€ por ano e tens de a pedir nas Finanças até ao fim de fevereiro.';
    else if (r.pagar === 0) resumo = 'Esta mota não paga IUC: abaixo de 120 cm³, ou de 120 a 250 cm³ com matrícula de 1992 a 1996, a taxa da tabela é de 0€.';
    else if (r.cat === 'B'){
      resumo = 'Um carro a ' + NOME_COMB[d.comb] + ' de ' + b(fmtN(d.cil) + ' cm³') + ' e ' + b(d.co2 + ' g/km (' + (d.norma === 'nedc' ? 'NEDC' : 'WLTP') + ')') + ', matriculado em ' + d.ano + ', paga ' + b(fmt(r.pagar)) + ' de IUC em ' + ANO + '.';
      if (r.co2 > B_CO2[0][2]) resumo += ' Com até ' + (d.norma === 'nedc' ? '120' : '140') + ' g/km, o mesmo carro pagaria menos ' + fmt(r2((r.co2 + r.co2Adic - B_CO2[0][2]) * r.coef)) + ' por ano.';
      if (r.co2Adic > 0) resumo += ' Paga ainda a taxa adicional dos carros mais poluentes matriculados desde 2017.';
    } else if (r.cat === 'A'){
      resumo = 'Este carro é da categoria A, por isso o IUC depende só da cilindrada, do combustível e da idade, sem coeficiente nem CO2. Pagas ' + b(fmt(r.pagar)) + ' em ' + ANO + (r.adicional > 0 ? ', já com o adicional do gasóleo.' : '.');
    } else {
      resumo = 'Uma mota de ' + b(fmtN(d.cil) + ' cm³') + ' matriculada em ' + d.ano + ' paga ' + b(fmt(r.pagar)) + ' de IUC em ' + ANO + '.';
    }
    el('iuc-resumo').innerHTML = resumo;
    if (d.comb === 'gasoleo' && r.adicional > 0 && !r.semCobranca && r.pagar > 0){
      extra = b('O adicional do gasóleo.') + ' Desde 2015 os carros a gasóleo pagam mais ' + fmt(r.adicional) + ' por ano. É um adicional criado pelo Orçamento do Estado para 2015 e mantido todos os anos desde então, incluindo em ' + ANO + '.';
    }
    el('iuc-extra').innerHTML = extra; el('iuc-extra').style.display = extra ? 'block' : 'none';
    abrirResultados();
  }

  /* ---------- partilha ---------- */
  function buildShareUrl(){
    var d = lerDados();
    var p = 'tipo=' + d.tipo + '&comb=' + d.comb + '&ano=' + d.ano + '&cil=' + d.cil + '&co2=' + d.co2 + '&norma=' + d.norma + '&def=' + pill('def') + (d.ano === 2007 ? '&mes2007=' + pill('mes2007') : '');
    return window.location.origin + window.location.pathname + '?' + p;
  }
  function copiar(t){
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.setSelectionRange(0, t.length);
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta); return Promise.resolve();
  }
  function feedbackCopiado(){
    var si = document.querySelectorAll('[share-icon]'), ci = document.querySelectorAll('[copied-icon]'), ct = document.querySelectorAll('[copied-text]');
    var orig = ct.length ? ct[0].textContent : '', i;
    for (i=0;i<si.length;i++) si[i].style.display = 'none';
    for (i=0;i<ci.length;i++) ci[i].style.display = 'block';
    for (i=0;i<ct.length;i++) ct[i].textContent = 'Link copiado';
    setTimeout(function(){ for (var i=0;i<si.length;i++) si[i].style.display = ''; for (i=0;i<ci.length;i++) ci[i].style.display = 'none'; for (i=0;i<ct.length;i++) ct[i].textContent = orig; }, 1500);
  }
  function applyUrlParams(){
    if (!window.location.search || window.location.search.length < 2) return false;
    var o = {}, pares = window.location.search.substring(1).split('&');
    for (var i=0;i<pares.length;i++){ var kv = pares[i].split('='); if (kv[0]) o[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g,' ')); }
    if (o.ano === undefined) return false;
    if (o.tipo) setPill('tipo', o.tipo);
    if (o.comb) setPill('comb', o.comb);
    setNum('ano', parseFloat(o.ano), false);
    if (o.cil) setNum('cilindrada', parseFloat(o.cil), true);
    if (o.co2) setNum('co2', parseFloat(o.co2), false);
    if (o.norma) { setPill('norma', o.norma); normaManual = true; }
    if (o.def) setPill('def', o.def);
    if (o.mes2007) setPill('mes2007', o.mes2007);
    return true;
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', function(e){
    var s = e.target.closest ? e.target.closest('[share-url]') : null;
    if (s){ e.preventDefault(); e.stopImmediatePropagation(); copiar(buildShareUrl()).then(feedbackCopiado, feedbackCopiado); }
  }, true);
  document.addEventListener('click', function(e){
    if (!e.target.closest) return;
    var p = e.target.closest('.lfc-iuc-pill');
    if (p){
      var irmaos = p.parentNode.querySelectorAll('.lfc-iuc-pill');
      for (var i=0;i<irmaos.length;i++) irmaos[i].classList.remove('is-active');
      p.classList.add('is-active');
      if (p.parentNode.getAttribute('data-iuc-pills') === 'norma') normaManual = true;
      aplicarVisibilidade(); return;
    }
    if (e.target.closest('#calcular')){ e.preventDefault(); calcular(); }
  });
  document.addEventListener('keydown', function(e){
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('lfc-iuc-pill')){ e.preventDefault(); e.target.click(); }
  });
  var ai = q('input[data-type="ano"]'); if (ai) ai.setAttribute('max-value', String(ANO));
  if (ai) ai.addEventListener('input', aplicarVisibilidade);
  var com = applyUrlParams();
  aplicarVisibilidade();
  if (com) setTimeout(calcular, 300);
})();
