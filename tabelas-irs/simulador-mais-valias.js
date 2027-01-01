/* Simulador de mais-valias na venda de casa - literaciafinanceira.pt/simulador-mais-valias-venda-casa (formulário, HTML e CSS nos embeds da página no Webflow) */
(function(){
  /* Regras por ano da venda. Quando sair a portaria dos coeficientes de 2027 (costuma ser em outubro):
     pôr a tabela nova em COEF_2027, trocar a portaria em ANOS[2027] e pôr provisorio a false. */
  var P2026 = { nome: 'Portaria n.º 457/2026/1, de 15 de outubro', url: 'https://diariodarepublica.pt/dr/detalhe/portaria/457-2026-1180341125' };
  var COEF_2026 = {1989:3.07,1990:2.75,1991:2.43,1992:2.23,1993:2.05,1994:1.96,1995:1.88,1996:1.84,1997:1.81,1998:1.76,1999:1.74,2000:1.71,2001:1.58,2002:1.52,2003:1.48,2004:1.46,2005:1.43,2006:1.37,2007:1.35,2008:1.31,2009:1.33,2010:1.31,2011:1.27,2012:1.23,2013:1.23,2014:1.23,2015:1.23,2016:1.22,2017:1.21,2018:1.20,2019:1.20,2020:1.20,2021:1.19,2022:1.08,2023:1.04,2024:1.02,2025:1.00,2026:1.00};
  var COEF_2027 = COEF_2026;
  var ANOS = {
    2026: { coef: COEF_2026, portaria: P2026, provisorio: false, solid: 80000,
      esc: [[8342,0.122],[12587,0.152],[17838,0.207],[23089,0.236],[29397,0.306],[43090,0.346],[46566,0.431],[86634,0.446],[Infinity,0.48]] },
    2027: { coef: COEF_2027, portaria: P2026, provisorio: true, solid: 89995, /* artigos 68.º e 68.º-A do CIRS, redação da Lei n.º 71-D/2026 */
      esc: [[8666,0.122],[13075,0.152],[18530,0.207],[23985,0.236],[30538,0.306],[44762,0.346],[48373,0.431],[89995,0.446],[Infinity,0.48]] }
  };
  /* Exclusões para vendas a partir de 2027 de casas que não são a HPP do vendedor (artigo 10.º, n.os 32 a 38 do CIRS) */
  var LIM_TOTAL = 300000, LIM_PARCIAL = 500000, MAX_CREDITO = 50000;
  var LEI_OE = 'https://diariodarepublica.pt/dr/detalhe/lei/71-d-2026-1208661855';
  var CAMPOS = ['ano-aquisicao','valor-aquisicao','despesas-aquisicao','obras','preco-venda','despesas-venda','quota','rendimento','emprestimo','reinvestimento'];
  var PILLS = ['aquisicao','ano-venda','residencia','tributacao','hpp','habitacao','reinvestir','tipo'];

  function el(id){ return document.getElementById(id); }
  function setTxt(id, s){ var e = el(id); if (e) e.textContent = s; }
  function input(t){ return document.querySelector('input[data-type="' + t + '"]'); }
  function val(t){
    var i = input(t);
    if (!i) return 0;
    var v = String(i.value).replace(/\s/g,'').replace(/€/g,'').replace(/\./g,'').replace(',', '.');
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }
  function pill(g){
    var a = document.querySelector('[data-mv-pills="' + g + '"] .lfc-mv-pill.is-active');
    return a ? a.getAttribute('data-mv-value') : '';
  }
  function setPill(g, v){
    var all = document.querySelectorAll('[data-mv-pills="' + g + '"] .lfc-mv-pill');
    var found = false;
    for (var i=0;i<all.length;i++){ if (all[i].getAttribute('data-mv-value') === v) found = true; }
    if (!found) return;
    for (var j=0;j<all.length;j++){ all[j].classList.toggle('is-active', all[j].getAttribute('data-mv-value') === v); }
  }
  function fmt(v){
    if (!isFinite(v)) return '-';
    var neg = v < 0; v = Math.abs(v);
    var p = v.toFixed(2).split('.');
    var s = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1] + '€';
    return (neg ? '- ' : '') + s;
  }
  function fmtInput(t, n){
    if (t === 'ano-aquisicao') return String(Math.round(n));
    if (t === 'quota') return String(n).replace('.', ',');
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function fmtPct(v){ return (v*100).toFixed(2).replace('.', ',') + '%'; }
  function fmtCoef(c){ return String(c.toFixed(2)).replace('.', ','); }
  function b(s){ return '<strong>' + s + '</strong>'; }
  function escalao(R, rc){ for (var i=0;i<R.esc.length;i++){ if (rc <= R.esc[i][0]) return R.esc[i][1]; } return 0.48; }
  function irsEscaloes(R, rc){
    if (rc <= 0) return 0;
    var t = 0, prev = 0;
    for (var i=0;i<R.esc.length;i++){
      var lim = R.esc[i][0];
      var parte = Math.min(rc, lim) - prev;
      if (parte > 0) t += parte * R.esc[i][1];
      prev = lim;
      if (rc <= lim) break;
    }
    return t;
  }
  function solid(R, rc){
    var t = 0;
    if (rc > R.solid) t += (Math.min(rc, 250000) - R.solid) * 0.025;
    if (rc > 250000) t += (rc - 250000) * 0.05;
    return t;
  }
  function colecta(R, rc, conjunta){
    if (conjunta){ var h = rc/2; return 2 * (irsEscaloes(R, h) + solid(R, h)); }
    return irsEscaloes(R, rc) + solid(R, rc);
  }

  /* Cálculo sem DOM. d: { ano, anoAq, quota (0 a 1), preco, aquisicao, despesas, emprestimo, reinvestimento (euros, casa toda exceto
     reinvestimento), rc, conjunta, hpp, habitacao, reinvestir, tipo } */
  function simular(d){
    var R = ANOS[d.ano], q = d.quota, r = { R: R, avisos: [] };
    if (!d.anoAq || d.anoAq < 1900 || d.anoAq > d.ano){ r.erro = 'Verifica o ano de aquisição. Tem de ser um ano entre 1900 e ' + d.ano + '.'; return r; }
    if (d.anoAq < 1989){ r.erro = 'Adquiriste o imóvel antes de 1 de janeiro de 1989, por isso a venda não paga mais-valias em IRS. Mesmo assim tens de declarar a venda no anexo G1 da tua declaração.'; return r; }
    r.vr = d.preco * q;
    r.temCoef = (d.ano - d.anoAq) >= 2;
    r.coef = r.temCoef ? (R.coef[d.anoAq] || 1) : 1;
    r.vaOriginal = d.aquisicao * q;
    r.vac = r.vaOriginal * r.coef;
    r.desp = d.despesas * q;
    r.mv = r.vr - r.vac - r.desp;
    r.excluida = 0; r.base = 0; r.reinv = 0; r.sensivel = false; r.parte = 0.5; r.beneficio = '';
    var novo = d.ano >= 2027 && !d.hpp;
    if (novo && d.habitacao && r.mv > 0){
      if (d.preco <= LIM_TOTAL){ r.beneficio = 'total'; r.excluida = r.mv; }
      else if (d.preco <= LIM_PARCIAL){ r.beneficio = 'parcial'; r.parte = 0.25; }
      else r.avisos.push('O preço de venda passa os 500.000€, por isso o benefício das casas vendidas para habitação permanente não se aplica.');
    }
    if (d.reinvestir && r.mv > 0 && r.beneficio !== 'total'){
      if ((d.tipo === 'hpp' || d.tipo === 'reforma') && !d.hpp){
        r.avisos.push('O reinvestimento em nova casa ou em produtos de reforma só exclui a mais-valia quando o imóvel vendido era a tua habitação própria e permanente. O cálculo abaixo não aplica qualquer exclusão por reinvestimento. Se o teu caso é a compra de um imóvel para arrendar' + (novo ? ' ou a amortização do crédito da tua casa' : '') + ', escolhe essa opção.');
      } else if (d.tipo === 'credito' && !(novo && d.preco <= LIM_TOTAL)){
        r.avisos.push(novo ? 'A exclusão por amortização do crédito habitação só existe em vendas até 300.000€. O cálculo abaixo não a aplica.' : 'A exclusão por amortização do crédito habitação só existe em vendas a partir de 2027 de casas que não eram a tua habitação própria e permanente.');
      } else {
        r.base = Math.max(r.vr - d.emprestimo * q, 0);
        r.reinv = Math.min(d.reinvestimento, r.base);
        r.sensivel = r.base > 0;
        r.excluir = function(x){ var e = r.base > 0 ? r.mv * x / r.base : 0; return d.tipo === 'credito' ? Math.min(e, MAX_CREDITO) : e; };
        r.excluida = r.excluir(r.reinv);
      }
    }
    r.tributavel = Math.max(r.mv - r.excluida, 0);
    r.saldo = r.tributavel * r.parte;
    r.impostoSem = colecta(R, d.rc, d.conjunta);
    r.impostoCom = colecta(R, d.rc + r.saldo, d.conjunta);
    r.irs = Math.max(r.impostoCom - r.impostoSem, 0);
    r.solidExtra = d.conjunta ? 2 * (solid(R, (d.rc + r.saldo)/2) - solid(R, d.rc/2)) : (solid(R, d.rc + r.saldo) - solid(R, d.rc));
    r.baseEsc = d.conjunta ? (d.rc + r.saldo)/2 : (d.rc + r.saldo);
    r.marginal = escalao(R, r.baseEsc);
    r.linhas = [];
    if (r.sensivel && r.mv > 0){
      var pcts = [0, 25, 50, 75, 100];
      for (var i=0;i<pcts.length;i++){
        var x = r.base * pcts[i] / 100;
        var s = Math.max(r.mv - r.excluir(x), 0) * r.parte;
        r.linhas.push([pcts[i], x, Math.max(colecta(R, d.rc + s, d.conjunta) - r.impostoSem, 0)]);
      }
    }
    return r;
  }
  window.__lfMvSimular = simular; /* exposto para testes */

  function mostrarAviso(msg){ var a = el('mv-aviso'); a.innerHTML = msg; a.style.display = 'block'; }

  function irParaResultados(){
    var anchor = document.querySelector('[results-anchor]');
    if (!anchor) return;
    var topo = anchor.getBoundingClientRect().top + window.pageYOffset - 96;
    if (topo < 0) topo = 0;
    try { window.scrollTo({ top: topo, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, topo); }
  }
  function abrirResultados(){
    var w = document.querySelectorAll('.all-results_wrapper');
    for (var i=0;i<w.length;i++){ w[i].style.display = 'block'; }
    var ph = document.querySelectorAll('.placeholder-results_wrapper');
    for (var j=0;j<ph.length;j++){ ph[j].style.display = 'none'; }
    el('lfc-mv').classList.remove('lfc-mv-hidden');
    setTimeout(irParaResultados, 150);
    setTimeout(irParaResultados, 700);
  }

  function rotulo(id, txt){ var e = el(id); e = e && e.parentNode.querySelector('.lfc-mv-row-label'); if (e) e.textContent = txt; }

  function calcular(){
    var aviso = el('mv-aviso');
    aviso.style.display = 'none';
    aviso.innerHTML = '';
    el('mv-corpo').style.display = 'block';

    var quota = Math.min(Math.max(val('quota'), 1), 100), q = quota / 100;
    var residencia = pill('residencia');
    var d = {
      ano: parseInt(pill('ano-venda'), 10) || 2026,
      anoAq: Math.round(val('ano-aquisicao')), quota: q, preco: val('preco-venda'), aquisicao: val('valor-aquisicao'),
      despesas: val('despesas-aquisicao') + val('obras') + val('despesas-venda'),
      emprestimo: val('emprestimo'), reinvestimento: val('reinvestimento'), rc: val('rendimento'),
      conjunta: pill('tributacao') === 'conjunta' && residencia === 'residente',
      hpp: pill('hpp') === 'sim', habitacao: pill('habitacao') === 'sim', reinvestir: pill('reinvestir') === 'sim', tipo: pill('tipo')
    };
    var r = simular(d), R = r.R;
    if (r.erro){
      mostrarAviso(r.erro);
      el('mv-corpo').style.display = 'none';
      abrirResultados();
      return;
    }
    var mv = r.mv, rc = d.rc, pctParte = r.parte === 0.25 ? '25%' : '50%';

    setTxt('mv-irs', fmt(r.irs));
    setTxt('mv-bruta', fmt(mv));
    setTxt('mv-saldo', fmt(r.saldo));
    rotulo('mv-saldo', 'Mais-valia tributada (' + pctParte + ')');
    setTxt('mv-rc', fmt(rc + r.saldo));
    setTxt('mv-marginal', fmtPct(r.marginal));
    setTxt('mv-taxa', mv > 0 ? fmtPct(r.irs / mv) : '0,00%');
    setTxt('mv-vr', fmt(r.vr));
    setTxt('mv-vac', fmt(r.vac));
    setTxt('mv-desp', fmt(r.desp));
    setTxt('mv-lbl-vac', r.temCoef ? ('Valor de aquisição corrigido (coeficiente ' + fmtCoef(r.coef) + ')') : 'Valor de aquisição (sem correção monetária)');
    setTxt('mv-excluida', fmt(r.excluida));
    rotulo('mv-excluida', r.beneficio === 'total' ? 'Parte excluída de IRS' : d.tipo === 'credito' ? 'Parte excluída por amortizares o crédito' : 'Parte excluída por reinvestimento');
    el('mv-linha-excluida').style.display = r.excluida > 0 ? 'block' : 'none';
    setTxt('mv-solid', fmt(r.solidExtra));
    el('mv-linha-solid').style.display = r.solidExtra > 0.5 ? 'block' : 'none';

    setTxt('mv-n-irs', 'Coleta com a mais-valia ' + fmt(r.impostoCom) + ' menos coleta sem a mais-valia ' + fmt(r.impostoSem));
    setTxt('mv-n-bruta', fmt(r.vr) + ' - ' + fmt(r.vac) + ' - ' + fmt(r.desp));
    setTxt('mv-n-excluida', r.beneficio === 'total' ? 'Venda até 300.000€ de uma casa que passa a habitação permanente'
      : fmt(mv) + ' × (' + fmt(r.reinv) + (d.tipo === 'credito' ? ' amortizados ÷ ' : ' reinvestidos ÷ ') + fmt(r.base) + ' disponíveis)' + (d.tipo === 'credito' && r.excluida === MAX_CREDITO ? ', com o máximo de 50.000€' : ''));
    setTxt('mv-n-saldo', pctParte + ' × ' + fmt(r.tributavel) + (r.beneficio === 'parcial' ? ', em vez de 50%, por ser uma venda entre 300.000€ e 500.000€ para habitação permanente' : ''));
    setTxt('mv-n-rc', fmt(rc) + ' + ' + fmt(r.saldo));
    setTxt('mv-n-marginal', d.conjunta ? ('Escalão onde caem ' + fmt(r.baseEsc) + ' (' + fmt(rc + r.saldo) + ' ÷ 2, por tributação conjunta)') : ('Escalão onde caem ' + fmt(rc + r.saldo)));
    setTxt('mv-n-solid', '2,5% sobre a parte entre ' + fmt(R.solid).replace(',00', '') + ' e 250.000€ e 5% acima de 250.000€' + (d.conjunta ? ', aplicado a metade do rendimento' : ''));
    setTxt('mv-n-taxa', fmt(r.irs) + ' ÷ ' + fmt(mv));
    setTxt('mv-n-vr', q < 1 ? (fmt(d.preco) + ' × ' + fmtCoef(quota).replace(',00','') + '% (a tua parte)') : 'Preço de venda');
    setTxt('mv-n-vac', r.temCoef ? (fmt(r.vaOriginal) + ' × ' + fmtCoef(r.coef) + (R.provisorio ? ' (coeficiente de 2026, provisório)' : '')) : 'Menos de 24 meses entre a aquisição e a venda, sem coeficiente');

    var avisos = r.avisos.slice();
    if (mv <= 0) avisos.push('A venda gerou uma menos-valia de ' + fmt(Math.abs(mv)) + ', por isso não há IRS a pagar. Declara na mesma a venda no anexo G: metade do saldo negativo pode abater a mais-valias de outros imóveis vendidos no mesmo ano.');
    if (R.provisorio && r.temCoef && r.beneficio !== 'total') avisos.push('Os coeficientes para as vendas de ' + d.ano + ' ainda não foram publicados. Usámos os de 2026, por isso este valor é provisório.');
    if (avisos.length) mostrarAviso(avisos.join('<br><br>'));

    var linhas = '';
    for (var i=0;i<r.linhas.length;i++) linhas += '<tr><td>' + r.linhas[i][0] + '%</td><td>' + fmt(r.linhas[i][1]) + '</td><td>' + fmt(r.linhas[i][2]) + '</td></tr>';
    el('mv-sens').innerHTML = linhas;
    el('mv-bloco-sens').style.display = linhas ? 'block' : 'none';
    var tit = el('mv-bloco-sens').querySelector('.lfc-mv-sub'), th = el('mv-bloco-sens').querySelector('th');
    if (tit) tit.textContent = d.tipo === 'credito' ? 'Quanto poupas conforme o valor que amortizas' : 'Quanto poupas conforme o valor que reinvestes';
    if (th) th.textContent = d.tipo === 'credito' ? 'Amortizado' : 'Reinvestido';

    var resumo = '';
    if (mv > 0){
      resumo = 'Vendes por ' + b(fmt(r.vr)) + ' um imóvel que adquiriste em ' + b(d.anoAq) + '. Depois de corrigir o valor de aquisição pela inflação e de descontar despesas e obras, a mais-valia é de ' + b(fmt(mv));
      if (r.beneficio === 'total') resumo += '. Como a venda não passa os 300.000€ e a casa vai ser habitação permanente, ' + b('não pagas IRS') + ' sobre este ganho.';
      else {
        if (r.excluida > 0) resumo += ', da qual ' + b(fmt(r.excluida)) + ' fica excluída ' + (d.tipo === 'credito' ? 'por amortizares o crédito habitação' : 'pelo reinvestimento');
        resumo += '. Como só ' + (r.parte === 0.25 ? '25%' : 'metade') + (r.excluida > 0 ? ' do resto' : '') + ' é tributad' + (r.parte === 0.25 ? 'o' : 'a') + ', somas ' + b(fmt(r.saldo)) + ' ao teu rendimento coletável e pagas cerca de ' + b(fmt(r.irs)) + ' de IRS, o equivalente a ' + fmtPct(r.irs/mv) + ' do ganho.';
      }
      if (r.beneficio) resumo += ' A casa tem de passar a habitação permanente em 6 meses e manter-se assim durante 5 anos. Pede que este regime fique escrito na escritura: se quem comprou deixar de cumprir antes dos 5 anos, é essa pessoa que paga o imposto e não tu.';
      if (residencia === 'nao-residente') resumo += ' Como não resides em Portugal, tens de declarar também os rendimentos obtidos no estrangeiro para determinar a taxa aplicável.';
    }
    el('mv-resumo').innerHTML = resumo;

    var port = '<a href="' + R.portaria.url + '" target="_blank" rel="noopener">' + R.portaria.nome + '</a>';
    el('mv-fonte').innerHTML = 'Coeficientes de desvalorização da moeda da ' + port + ', aplicável às vendas feitas em 2026' + (R.provisorio ? ' e usada aqui de forma provisória para as vendas de ' + d.ano : '') + '. ' +
      (d.ano >= 2027 ? 'Escalões de IRS, adicional de solidariedade e exclusões para a venda de casas que não são a habitação própria do <a href="' + LEI_OE + '" target="_blank" rel="noopener">Orçamento do Estado para 2027</a> (Lei n.º 71-D/2026). Nos limites de 300.000€ e 500.000€ usamos o preço total da casa.'
        : 'Escalões de IRS de 2026 do Orçamento do Estado (Lei n.º 73-A/2025), com as taxas do 1.º ao 6.º escalão do Decreto-Lei n.º 212/2026, de 4 de novembro, para todo o ano.') +
      ' Este simulador tem fins informativos e não substitui aconselhamento fiscal: os resultados são estimativas com base nas regras em vigor e podem diferir da liquidação da Autoridade Tributária.';

    abrirResultados();
  }

  function aplicarVisibilidade(){
    var novo = pill('ano-venda') === '2027' && pill('hpp') === 'nao';
    var credito = document.querySelector('[data-mv-pills="tipo"] [data-mv-value="credito"]');
    if (credito) credito.classList.toggle('lfc-mv-hidden', !novo);
    if (!novo && pill('tipo') === 'credito') setPill('tipo', 'hpp');
    var hab = document.querySelectorAll('[data-mv-group="habitacao"]');
    for (var h=0;h<hab.length;h++){ hab[h].classList.toggle('lfc-mv-hidden', !novo); }
    var lblRe = document.querySelector('[data-mv-label="reinvestimento"]');
    if (lblRe) lblRe.textContent = pill('tipo') === 'credito' ? 'Quanto vais amortizar no crédito da tua casa' : 'Quanto vais reinvestir';
    var helpRe = document.querySelector('[data-mv-help="reinvestimento"]');
    if (helpRe){
      if (!helpRe.getAttribute('data-orig')) helpRe.setAttribute('data-orig', helpRe.textContent);
      helpRe.textContent = pill('tipo') === 'credito' ? 'Capital que vais abater, nos 6 meses a seguir à venda, ao crédito da tua habitação própria e permanente, do teu agregado ou dos teus descendentes. Ficam de fora do IRS até 50.000€ de ganho.' : helpRe.getAttribute('data-orig');
    }
    var reinvestir = pill('reinvestir') === 'sim';
    var grupos = document.querySelectorAll('[data-mv-group="reinv"]');
    for (var i=0;i<grupos.length;i++){ grupos[i].classList.toggle('lfc-mv-hidden', !reinvestir); }
    var naoResidente = pill('residencia') === 'nao-residente';
    var trib = document.querySelectorAll('[data-mv-group="tributacao"]');
    for (var j=0;j<trib.length;j++){ trib[j].classList.toggle('lfc-mv-hidden', naoResidente); }
    var lbl = document.querySelector('[data-mv-label="rendimento"]');
    if (lbl) lbl.textContent = naoResidente ? 'Rendimento coletável anual (incluindo o estrangeiro)' : 'Rendimento coletável anual';
    var lblAq = document.querySelector('[data-mv-label="valor-aquisicao"]');
    var helpAq = document.querySelector('[data-mv-help="valor-aquisicao"]');
    if (pill('aquisicao') === 'heranca'){
      if (lblAq) lblAq.textContent = 'Valor considerado na herança ou doação';
      if (helpAq) helpAq.textContent = 'Valor que serviu de base ao imposto do selo. Quando não houve liquidação, o VPT do imóvel à data do óbito ou da doação.';
    } else {
      if (lblAq) lblAq.textContent = 'Valor de aquisição';
      if (helpAq) helpAq.textContent = 'Preço que consta da escritura de compra. Se o valor que serviu de base ao IMT foi superior, usa esse.';
    }
  }

  function buildShareUrl(){
    var p = [];
    for (var i=0;i<CAMPOS.length;i++){ p.push(CAMPOS[i] + '=' + encodeURIComponent(String(val(CAMPOS[i])))); }
    for (var j=0;j<PILLS.length;j++){ p.push(PILLS[j] + '=' + encodeURIComponent(pill(PILLS[j]))); }
    return window.location.origin + window.location.pathname + '?' + p.join('&');
  }
  function copiar(texto){
    if (navigator.clipboard && navigator.clipboard.writeText){ return navigator.clipboard.writeText(texto); }
    var ta = document.createElement('textarea');
    ta.value = texto; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus(); ta.setSelectionRange(0, texto.length);
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    return Promise.resolve();
  }
  function feedbackCopiado(){
    var si = document.querySelectorAll('[share-icon]'), ci = document.querySelectorAll('[copied-icon]'), ct = document.querySelectorAll('[copied-text]');
    var orig = ct.length ? ct[0].textContent : '';
    for (var i=0;i<si.length;i++) si[i].style.display = 'none';
    for (var j=0;j<ci.length;j++) ci[j].style.display = 'block';
    for (var k=0;k<ct.length;k++) ct[k].textContent = 'Link copiado';
    setTimeout(function(){
      for (var i=0;i<si.length;i++) si[i].style.display = '';
      for (var j=0;j<ci.length;j++) ci[j].style.display = 'none';
      for (var k=0;k<ct.length;k++) ct[k].textContent = orig;
    }, 1500);
  }
  function applyUrlParams(){
    if (!window.location.search || window.location.search.length < 2) return false;
    var q = {}, pares = window.location.search.substring(1).split('&');
    for (var i=0;i<pares.length;i++){ var kv = pares[i].split('='); if (kv[0]) q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); }
    var tem = false;
    for (var c=0;c<CAMPOS.length;c++){
      if (q[CAMPOS[c]] !== undefined){
        var n = parseFloat(q[CAMPOS[c]]);
        var inp = input(CAMPOS[c]);
        if (inp && isFinite(n)){ inp.value = fmtInput(CAMPOS[c], n); tem = true; }
      }
    }
    for (var g=0;g<PILLS.length;g++){ if (q[PILLS[g]]){ setPill(PILLS[g], q[PILLS[g]]); tem = true; } }
    return tem;
  }
  function tecladoNumerico(){
    var ins = document.querySelectorAll('#calc-mv input');
    for (var i=0;i<ins.length;i++){ ins[i].setAttribute('inputmode', 'decimal'); ins[i].setAttribute('autocomplete', 'off'); }
  }

  document.addEventListener('click', function(e){
    var share = e.target.closest ? e.target.closest('[share-url]') : null;
    if (share){
      e.preventDefault(); e.stopImmediatePropagation();
      copiar(buildShareUrl()).then(feedbackCopiado, feedbackCopiado);
      return;
    }
  }, true);

  document.addEventListener('click', function(e){
    var p = e.target.closest ? e.target.closest('.lfc-mv-pill') : null;
    if (p){
      var irmaos = p.parentNode.querySelectorAll('.lfc-mv-pill');
      for (var i=0;i<irmaos.length;i++){ irmaos[i].classList.remove('is-active'); }
      p.classList.add('is-active');
      aplicarVisibilidade();
      return;
    }
    var btn = e.target.closest ? e.target.closest('#calcular') : null;
    if (btn){ e.preventDefault(); calcular(); }
  });

  tecladoNumerico();
  var comParams = applyUrlParams();
  aplicarVisibilidade();
  if (comParams){ setTimeout(calcular, 300); }
})();
