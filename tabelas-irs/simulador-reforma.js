/* Simulador de reforma - literaciafinanceira.pt/simulador-reforma (formulário, HTML e CSS nos embeds da página no Webflow) */
(function(){
  /* Regras de 2027 (fontes na nota de fonte e no glossário). Atualizar todos os anos em janeiro: ANO, IAS, FS, N_MESES, ESP_VIDA_65, minimo() e a nota de fonte */
  var ANO = 2027;
  var IAS = 555.39;              /* Portaria n.º 620-E/2026/1 */
  var FS = 0.8196;               /* fator de sustentabilidade 2027, Portaria n.º 583/2026/1 */
  var N_MESES = 803;             /* 66 anos e 11 meses, Portaria n.º 476/2025/1 */
  var MIN_FLEX = 720;            /* 60 anos */
  var MAX_BONUS = 840;           /* 70 anos */
  var ESP_VIDA_65 = 20.29;       /* esperança de vida aos 65, INE, triénio 2024-2026 */
  var CAMPOS = ['idade','salario','anos','ref-anos','ref-meses','salario-medio'];

  function el(id){ return document.getElementById(id); }
  function mobile(){ return window.innerWidth <= 767; }
  function setTxt(id, s){ var e = el(id); if (e) e.textContent = s; }
  function setHtml(id, s){ var e = el(id); if (e) e.innerHTML = s; }
  function input(t){ return document.querySelector('input[data-type="' + t + '"]'); }
  function val(t){
    var i = input(t);
    if (!i) return 0;
    var v = String(i.value).replace(/\s/g,'').replace(/€/g,'').replace(/\./g,'').replace(',', '.');
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }
  function pill(){
    var a = document.querySelector('[data-ref-pills="quando"] .lfc-ref-pill.is-active');
    return a ? a.getAttribute('data-ref-value') : 'normal';
  }
  function setPill(v){
    var all = document.querySelectorAll('[data-ref-pills="quando"] .lfc-ref-pill');
    for (var j=0;j<all.length;j++){ all[j].classList.toggle('is-active', all[j].getAttribute('data-ref-value') === v); }
    var o = el('ref-outra'); if (o) o.classList.toggle('is-open', v === 'outra');
  }
  function fmt(v){
    if (!isFinite(v)) return '-';
    var neg = v < 0; v = Math.abs(v);
    var p = v.toFixed(2).split('.');
    var s = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1] + '€';
    return (neg ? '- ' : '') + s;
  }
  function fmtSinal(v){
    if (!isFinite(v)) return '-';
    if (Math.abs(v) < 0.005) return '0,00€';
    return (v > 0 ? '+ ' : '- ') + fmt(Math.abs(v));
  }
  function fmtPct(v, d){ return v.toFixed(d === undefined ? 1 : d).replace('.', ',') + '%'; }
  function fmtIdade(m){
    var a = Math.floor(m / 12), r = m % 12;
    if (r === 0) return a + ' anos';
    return a + ' anos e ' + r + (r === 1 ? ' mês' : ' meses');
  }
  function fmtInput(t, n){
    if (t === 'salario' || t === 'salario-medio') return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return String(Math.round(n));
  }
  function b(s){ return '<strong>' + s + '</strong>'; }
  function fmt0(v){ return String(Math.round(v / 10) * 10).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '€'; }
  /* Idade a partir da qual a pessoa se pode reformar sem corte, contando os anos de descontos que terá nessa idade (ponto fixo) */
  function idadeSemCorte(A, D){
    for (var m = MIN_FLEX; m <= N_MESES; m++){
      var carreira = Math.floor(D + (m/12 - A) + 1e-9);
      var Pm = N_MESES - 4 * Math.max(0, carreira - 40);
      if (Pm < MIN_FLEX) Pm = MIN_FLEX;
      if (m >= Pm) return m;
    }
    return N_MESES;
  }
  function primeiroAcesso(A, D, rr){
    for (var m = Math.max(MIN_FLEX, A * 12); m <= N_MESES; m++){
      var s = simular(A, D, m, rr);
      if (!s.erro) return m;
    }
    return N_MESES;
  }
  /* Idade (meses) a partir da qual quem esperou já recebeu mais no total do que quem se reformou mais cedo */
  function breakEven(pe, Re, pl, Rl){
    if (pl <= pe + 0.005) return null;
    return Rl + pe * (Rl - Re) / (pl - pe);
  }
  function fmtIdadeCurta(m){
    var a = Math.floor(m / 12), r = m % 12;
    return r === 0 ? a + ' anos' : a + 'a ' + r + 'm';
  }

  /* ---------- Motor de cálculo (DL 187/2007, artigos 20.º, 28.º a 37.º) ---------- */
  function tgf(rr, n){
    if (n < 15) return 0;
    if (n <= 20) return 0.02 * n;
    var t = 0, a = 1.1*IAS, bb = 2*IAS, c = 4*IAS, d = 8*IAS;
    t += Math.min(rr, a) * 0.023;
    if (rr > a) t += (Math.min(rr, bb) - a) * 0.0225;
    if (rr > bb) t += (Math.min(rr, c) - bb) * 0.022;
    if (rr > c) t += (Math.min(rr, d) - c) * 0.021;
    if (rr > d) t += (rr - d) * 0.02;
    return t * n / rr;
  }
  function taxaBonus(n){ if (n >= 40) return 0.01; if (n >= 35) return 0.0065; if (n >= 25) return 0.005; if (n >= 15) return 0.0033; return 0; }
  function minimo(n){ if (n >= 31) return 510.30; if (n >= 21) return 408.24; if (n >= 15) return 369.97; return 352.68; } /* artigo 4.º da Portaria n.º 620-C/2026/1 */

  /* A idade atual (anos), D anos de descontos até hoje, R idade de reforma em meses, rr remuneração de referência */
  function simular(A, D, R, rr){
    var descR = D + (R/12 - A);
    var nCarreira = Math.floor(descR + 1e-9);
    var n = Math.min(nCarreira, 40);
    var startAge = A - D;
    var desc60 = Math.floor(D + (60 - A) + 1e-9);
    var out = { descR: descR, nCarreira: nCarreira, n: n, rr: rr, R: R };
    if (R/12 < A) { out.erro = 'passado'; return out; }
    if (nCarreira < 15) { out.erro = 'garantia'; return out; }
    var P = N_MESES - 4 * Math.max(0, nCarreira - 40);
    if (P < MIN_FLEX) P = MIN_FLEX;
    out.P = P;
    out.tgf = tgf(rr, n);
    var est = rr * out.tgf;
    out.est = est;
    var fator = 1, regime = 'normal', pen = 0, bon = 0, fs = false, mesesPen = 0, mesesBon = 0;
    if (R >= P){
      mesesBon = Math.max(0, Math.min(R, MAX_BONUS) - P);
      bon = mesesBon * taxaBonus(nCarreira);
      fator = 1 + bon;
      regime = mesesBon > 0 ? 'bonificada' : 'normal';
    } else {
      var longa = R >= MIN_FLEX && (nCarreira >= 48 || (nCarreira >= 46 && startAge < 17));
      if (longa){ regime = 'longa'; }
      else if (R >= MIN_FLEX && nCarreira >= 40){
        mesesPen = P - R; pen = mesesPen * 0.005; fator = 1 - pen;
        fs = desc60 < 40; if (fs) fator *= FS;
        regime = 'antecipada';
      } else { out.erro = 'semacesso'; return out; }
    }
    var pensao = est * fator;
    if (bon > 0 && pensao > 0.92 * rr){ pensao = 0.92 * rr; out.teto = true; }
    var min = minimo(nCarreira);
    if (regime !== 'antecipada' && pensao < min){ pensao = min; out.minimo = true; }
    out.pensao = pensao; out.regime = regime; out.pen = pen; out.bon = bon; out.fs = fs; out.mesesPen = mesesPen; out.mesesBon = mesesBon;
    out.taxaBonus = taxaBonus(nCarreira);
    return out;
  }

  window.__lfRefSimular = simular; /* exposto para testes */
  window.__lfRefApoio = { idadeSemCorte: idadeSemCorte, breakEven: breakEven, fmtIdade: fmtIdade, tgf: tgf, N_MESES: N_MESES };

  /* ---------- Resultados ---------- */
  function mostrarAviso(msg){ var a = el('ref-aviso'); a.innerHTML = msg; a.style.display = 'block'; }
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
    el('lfc-ref').classList.remove('lfc-ref-hidden');
    setTimeout(irParaResultados, 150);
    setTimeout(irParaResultados, 700);
  }
  function idadeReformaMeses(){
    if (pill() === 'normal') return N_MESES;
    var a = Math.round(val('ref-anos')), m = Math.round(val('ref-meses'));
    if (m < 0) m = 0; if (m > 11) m = 11;
    return a * 12 + m;
  }
  function anoReforma(A, R){
    var hoje = new Date();
    var mesesAte = R - (A * 12 + 6);
    return hoje.getFullYear() + Math.round(mesesAte / 12);
  }
  function descricaoRegime(r){
    if (r.regime === 'antecipada'){
      var s = r.mesesPen + ' meses de antecipação: 0,5% por mês, ' + fmtPct(r.pen * 100);
      if (r.fs) s += ', mais ' + fmtPct((1 - FS) * 100, 2) + ' do fator de sustentabilidade (pelas tuas contas não tinhas 40 anos de descontos ao completar 60)';
      else s += ', sem fator de sustentabilidade (40 anos de descontos aos 60)';
      return s + '.';
    }
    if (r.regime === 'longa') return 'Carreira muito longa (' + r.nCarreira + ' anos de descontos): sem penalização nem fator de sustentabilidade.';
    if (r.regime === 'bonificada') return r.mesesBon + ' meses de bonificação, ' + fmtPct(r.taxaBonus * 100, 2) + ' por mês: mais ' + fmtPct(r.bon * 100) + (r.teto ? ', limitada a 92% da remuneração de referência' : '') + '.'
    return 'Sem penalização nem bonificação.';
  }

  function calcular(){
    var aviso = el('ref-aviso');
    aviso.style.display = 'none'; aviso.innerHTML = '';
    el('ref-corpo').style.display = 'block';

    var A = Math.round(val('idade'));
    var sal = val('salario');
    var D = Math.round(val('anos'));
    var salMedio = val('salario-medio');
    var rr = salMedio > 0 ? salMedio : sal;
    var R = idadeReformaMeses();

    if (!(A >= 16) || !(sal > 0) || !(D >= 0)){
      mostrarAviso('Indica a tua idade, o salário bruto mensal e os anos de descontos até hoje para calcular.');
      el('ref-corpo').style.display = 'none'; abrirResultados(); return;
    }
    if (D > A - 14){
      mostrarAviso('Com ' + A + ' anos não podes ter ' + D + ' anos de descontos. Confirma a idade e os anos de descontos.');
      el('ref-corpo').style.display = 'none'; abrirResultados(); return;
    }
    if (R < 12 * 55 || R > MAX_BONUS){
      mostrarAviso('Escolhe uma idade de reforma entre os 55 e os 70 anos. Depois dos 70 a bonificação deixa de contar e a pensão fica igual à dos 70.');
      el('ref-corpo').style.display = 'none'; abrirResultados(); return;
    }

    var r = simular(A, D, R, rr);
    if (r.erro === 'passado'){
      mostrarAviso('A idade de reforma que escolheste é mais baixa do que a tua idade atual. Escolhe uma idade igual ou superior a ' + A + ' anos.');
      el('ref-corpo').style.display = 'none'; abrirResultados(); return;
    }
    if (r.erro === 'garantia'){
      mostrarAviso('Aos ' + fmtIdade(R) + ' terias ' + r.nCarreira + ' anos de descontos. A pensão de velhice exige pelo menos 15 anos de descontos (prazo de garantia). Sem eles, só há acesso à pensão social de velhice.');
      el('ref-corpo').style.display = 'none'; abrirResultados(); return;
    }
    var Rq = R;
    if (r.erro === 'semacesso'){
      var primeiro = primeiroAcesso(A, D, rr);
      var motivo = R < MIN_FLEX ? 'ainda não tens 60 anos' : ('só terias ' + r.nCarreira + ' anos de descontos e são precisos 40');
      if (primeiro >= N_MESES){
        mostrarAviso('Aos ' + fmtIdade(R) + ' não te podes reformar antecipadamente: ' + motivo + '. Só completas os 40 anos de descontos depois da idade normal. As exceções são o desemprego de longa duração e os regimes especiais de algumas profissões.');
        el('ref-corpo').style.display = 'none'; abrirResultados(); return;
      }
      var pr = simular(A, D, primeiro, rr);
      mostrarAviso('Aos ' + fmtIdade(R) + ' não te podes reformar antecipadamente: ' + motivo + '. A primeira idade em que podes pedir a reforma antecipada é ' + b(fmtIdade(primeiro)) + ', com ' + pr.nCarreira + ' anos de descontos. Os resultados abaixo são para essa idade.');
      R = primeiro;
      r = simular(A, D, R, rr);
    }

    /* Aviso: salário atual usado como média de toda a carreira (pessoas perto da reforma) */
    if (!(salMedio > 0) && A >= 55){
      var avisoMedia = 'Estás a usar o teu salário atual como média de toda a carreira. Se já descontas há muitos anos, os salários antigos costumam ser mais baixos e a pensão real pode ficar bem abaixo deste valor. Para uma estimativa mais próxima, indica o salário médio de toda a carreira em ' + b('Afinar a simulação') + ' ou faz a <a href="https://www.seg-social.pt/ptss/pssd/menu/simuladores/simuladores-prestacoes-sociais" target="_blank" rel="noopener">simulação oficial na Segurança Social Direta</a>.';
      if (aviso.innerHTML) mostrarAviso(aviso.innerHTML + '<br><br>' + avisoMedia);
      else mostrarAviso(avisoMedia);
    }

    var taxa = r.pensao / sal * 100;
    var ver;
    if (r.regime === 'antecipada') ver = 'Se te reformares aos ' + fmtIdade(R) + ', a tua pensão bruta estimada é de <strong class="is-down">' + fmt(r.pensao) + ' por mês</strong>, ' + fmtPct(taxa) + ' do teu salário atual, já com o corte por antecipação.';
    else if (r.regime === 'bonificada') ver = 'Se te reformares aos ' + fmtIdade(R) + ', a tua pensão bruta estimada é de <strong class="is-up">' + fmt(r.pensao) + ' por mês</strong>, ' + fmtPct(taxa) + ' do teu salário atual.';
    else ver = 'Se te reformares aos ' + fmtIdade(R) + ', a tua pensão bruta estimada é de <strong>' + fmt(r.pensao) + ' por mês</strong>, ' + fmtPct(taxa) + ' do teu salário atual.';
    setHtml('ref-veredicto', ver);

    setTxt('ref-pensao', fmt(r.pensao));
    var anosAte = Math.max(0, Math.round((R - (A * 12 + 6)) / 12));
    var notaInfl = anosAte >= 1 ? (' Em euros de ' + anoReforma(A, R) + ', com 2% de inflação por ano, são cerca de ' + fmt0(r.pensao * Math.pow(1.02, anosAte)) + '.') : '';
    setTxt('ref-n-pensao', 'Valor a preços de hoje, bruto, 14 vezes por ano.' + (r.minimo ? ' É a pensão mínima garantida para a tua carreira.' : '') + notaInfl);
    setTxt('ref-taxa', fmtPct(taxa));
    setTxt('ref-n-taxa', 'Pensão a dividir pelo salário atual');
    setTxt('ref-idade', fmtIdade(R));
    setTxt('ref-n-idade', 'Por volta de ' + anoReforma(A, R) + '. Com a idade legal de ' + ANO + ', que tem subido cerca de 1 mês por ano');

    setTxt('ref-anos', r.nCarreira + ' anos');
    setTxt('ref-n-anos', D + ' até hoje mais ' + (r.nCarreira - D) + ' até à reforma' + (r.nCarreira > 40 ? '. Só 40 contam para a taxa de formação' : ''));
    setTxt('ref-tgf', fmtPct(r.tgf * 100, 2));
    setTxt('ref-n-tgf', r.n <= 20 ? ('2% por cada um dos ' + r.n + ' anos') : '2% a 2,3% por ano de descontos, conforme o salário face ao IAS');
    setTxt('ref-est', fmt(r.est));
    setTxt('ref-n-est', fmt(rr) + ' × ' + fmtPct(r.tgf * 100, 2));

    var la = el('ref-linha-ajuste');
    la.classList.remove('is-up', 'is-down');
    if (r.regime === 'antecipada'){
      la.classList.add('is-down');
      setTxt('ref-lbl-ajuste', 'Penalização por antecipação');
      setTxt('ref-ajuste', fmtSinal(r.pensao - r.est));
    } else if (r.regime === 'bonificada'){
      la.classList.add('is-up');
      setTxt('ref-lbl-ajuste', pill() === 'normal' ? 'Bonificação por carreira longa' : 'Bonificação por adiamento');
      setTxt('ref-ajuste', fmtSinal(r.pensao - r.est));
    } else {
      setTxt('ref-lbl-ajuste', 'Ajuste');
      setTxt('ref-ajuste', fmtSinal(r.pensao - r.est));
    }
    setTxt('ref-n-ajuste', descricaoRegime(r));
    var Pstar = idadeSemCorte(A, D);
    setTxt('ref-pessoal', fmtIdade(Pstar));
    el('ref-linha-pessoal').style.display = (Pstar < N_MESES && Pstar / 12 >= A) ? 'block' : 'none';

    /* Bloco da reforma antecipada */
    var bloco = el('ref-bloco-antecipada');
    if (r.regime === 'antecipada'){
      var rs = simular(A, D, Pstar, rr);
      var rn = simular(A, D, N_MESES, rr);
      var semCorteOk = !rs.erro && Pstar / 12 >= A;
      var corteTotal = 1 - r.pensao / r.est;
      setTxt('ref-corte', '- ' + fmt(r.est - r.pensao) + ' por mês');
      setTxt('ref-n-corte', fmtPct(corteTotal * 100) + ' da pensão estatutária, para sempre' + (r.fs ? '. Penalização e fator multiplicam-se, não se somam' : ''));
      setTxt('ref-fs', r.fs ? fmtPct((1 - FS) * 100, 2) : 'Não se aplica');
      setTxt('ref-n-fs', r.fs ? 'Pelas tuas contas, aos 60 anos não tinhas 40 anos de descontos, por isso entras pelo regime antigo, que aplica o fator de ' + ANO + ' (' + String(FS).replace('.', ',') + '). Se na verdade já os tinhas ao completar 60, o fator não se aplica' : 'Aos 60 anos já tens 40 anos de descontos, por isso ficas dispensado do fator de sustentabilidade');
      setTxt('ref-c1-l', 'Aos ' + fmtIdadeCurta(R)); setTxt('ref-c1-v', fmt(r.pensao)); setTxt('ref-c1-s', 'corte de ' + fmtPct(corteTotal * 100));
      if (semCorteOk){ setTxt('ref-c2-l', 'Sem corte, aos ' + fmtIdadeCurta(Pstar)); setTxt('ref-c2-v', fmt(rs.pensao)); setTxt('ref-c2-s', Pstar < N_MESES ? 'idade pessoal' : 'idade normal'); }
      else { setTxt('ref-c2-l', 'Sem corte'); setTxt('ref-c2-v', '-'); setTxt('ref-c2-s', ''); }
      setTxt('ref-c3-l', 'Idade normal, ' + fmtIdadeCurta(N_MESES)); setTxt('ref-c3-v', rn.erro ? '-' : fmt(rn.pensao)); setTxt('ref-c3-s', rn.erro ? '' : (rn.regime === 'bonificada' ? 'com bonificação' : 'sem corte'));
      var beTxt = '-', beNote = '';
      if (semCorteOk && Pstar > R){
        var be = breakEven(r.pensao, R, rs.pensao, Pstar);
        if (be){
          beTxt = fmtIdade(Math.round(be));
          beNote = 'Até aos ' + fmtIdade(Math.round(be)) + ' quem se reformou aos ' + fmtIdade(R) + ' já recebeu mais no total. A partir daí, quem esperou até aos ' + fmtIdade(Pstar) + ' passa à frente e a diferença cresce todos os meses. A esperança de vida aos 65 anos em Portugal é de ' + String(ESP_VIDA_65).replace('.', ',') + ' anos (INE), ou seja, viver até perto dos ' + Math.round(65 + ESP_VIDA_65) + ' anos.';
        }
      }
      setTxt('ref-be', beTxt); setTxt('ref-n-be', beNote);
      bloco.style.display = 'block';
    } else {
      bloco.style.display = 'none';
    }

    /* Tabela por idade */
    var base = simular(A, D, N_MESES, rr);
    var basePensao = base.erro ? null : base.pensao;
    var linhas = '';
    var idades = [];
    for (var i = 60; i <= 70; i++) idades.push(i * 12);
    var escolhidaNaLista = false;
    for (var k=0;k<idades.length;k++){ if (idades[k] === R) escolhidaNaLista = true; }
    if (!escolhidaNaLista) { idades.push(R); idades.sort(function(x,y){ return x - y; }); }
    if (idades.indexOf(N_MESES) < 0) { idades.push(N_MESES); idades.sort(function(x,y){ return x - y; }); }
    for (var q=0;q<idades.length;q++){
      var m = idades[q];
      if (m / 12 < A) continue;
      var s = simular(A, D, m, rr);
      var lbl = fmtIdade(m);
      var tag = '';
      if (m === N_MESES) tag = 'idade normal';
      else if (!s.erro && m === Pstar) tag = 'sem corte';
      var lblHtml = tag ? (mobile() ? (lbl + '<span class="lfc-ref-delta">' + tag + '</span>') : (lbl + ' (' + tag + ')')) : lbl;
      var tr = '<tr' + (m === R ? ' class="is-escolhida"' : '') + '><td>' + lblHtml + '</td>';
      if (s.erro){
        var txt = s.erro === 'garantia' ? 'Menos de 15 anos de descontos' : 'Sem acesso à reforma antecipada';
        tr += '<td>' + s.nCarreira + '</td><td class="is-muted" colspan="2">' + txt + '</td></tr>';
      } else {
        var d = basePensao === null ? 0 : s.pensao - basePensao;
        var cls = d > 0.5 ? ' class="is-up"' : (d < -0.5 ? ' class="is-down"' : '');
        tr += '<td>' + s.nCarreira + '</td><td>' + fmt(s.pensao) + '</td><td' + cls + '>' + (basePensao === null ? '-' : fmtSinal(d)) + '</td></tr>';
      }
      linhas += tr;
    }
    el('ref-cenarios').innerHTML = linhas;
    setTxt('ref-th-dif', mobile() ? 'vs. normal' : 'Face à idade normal');

    /* Resumo */
    var resumo = 'Tens ' + b(A + ' anos') + ', ganhas ' + b(fmt(sal)) + ' brutos por mês e levas ' + b(D + ' anos de descontos') + '. ';
    if (R !== Rq) resumo += 'Aos ' + fmtIdade(Rq) + ' ainda não te podes reformar, por isso os números são para os ' + fmtIdade(R) + ', a primeira idade possível. ';
    resumo += 'Se trabalhares até aos ' + fmtIdade(R) + ' chegas lá com ' + r.nCarreira + ' anos de carreira. ';
    resumo += 'Com uma remuneração de referência de ' + fmt(rr) + ' e uma taxa global de formação de ' + fmtPct(r.tgf * 100, 2) + ', a pensão estatutária é de ' + fmt(r.est) + '. ';
    if (r.regime === 'antecipada') resumo += 'Como antecipas ' + r.mesesPen + ' meses, a pensão cai para ' + b(fmt(r.pensao)) + (r.fs ? ', com o fator de sustentabilidade incluído' : '') + '. ';
    else if (r.regime === 'bonificada') resumo += 'Como te reformas ' + r.mesesBon + ' meses depois da idade em que já podias sair sem corte, a pensão sobe para ' + b(fmt(r.pensao)) + (r.teto ? ', o máximo permitido (92% da remuneração de referência)' : '') + '. ';
    else if (r.regime === 'longa') resumo += 'Com ' + r.nCarreira + ' anos de descontos entras no regime das carreiras muito longas e a pensão fica em ' + b(fmt(r.pensao)) + ', sem cortes. ';
    else resumo += 'A pensão final fica em ' + b(fmt(r.pensao)) + '. ';
    if (Pstar < N_MESES && Pstar / 12 >= A){
      var ps = simular(A, D, Pstar, rr);
      var pa = simular(A, D, Pstar - 4, rr);
      var pn = simular(A, D, N_MESES, rr);
      if (!ps.erro){
        resumo += 'Aos ' + fmtIdade(Pstar) + ' reformas-te sem corte, com ' + b(fmt(ps.pensao)) + '.';
        if (!pa.erro && Pstar - 4 >= A * 12) resumo += ' Se te reformares 4 meses antes, cais para ' + fmt(pa.pensao) + '.';
        if (!pn.erro) resumo += ' Esperar até aos ' + fmtIdade(N_MESES) + (pn.pensao - ps.pensao > 0.5 ? ' só te dá mais ' + fmt(pn.pensao - ps.pensao) : ' não aumenta a pensão') + '.';
      }
    }
    setHtml('ref-resumo', resumo);

    var fonte = 'Cálculo pela fórmula geral do <a href="https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/2007-34524275" target="_blank" rel="noopener">Decreto-Lei n.º 187/2007</a> (artigos 20.º e 26.º a 37.º) e pelo regime de flexibilização do <a href="https://diariodarepublica.pt/dr/detalhe/decreto-lei/119-2018-117503935" target="_blank" rel="noopener">Decreto-Lei n.º 119/2018</a>, com os valores de 2027: idade normal de acesso de 66 anos e 11 meses (<a href="https://diariodarepublica.pt/dr/detalhe/portaria/476-2025-992879815" target="_blank" rel="noopener">Portaria n.º 476/2025/1</a>), fator de sustentabilidade de 0,8196 (<a href="https://diariodarepublica.pt/dr/detalhe/portaria/583-2026-1207368194" target="_blank" rel="noopener">Portaria n.º 583/2026/1</a>), IAS de 555,39€ (<a href="https://files.diariodarepublica.pt/1s/2026/12/25203/0003200032.pdf" target="_blank" rel="noopener">Portaria n.º 620-E/2026/1</a>) e pensões mínimas da <a href="https://files.diariodarepublica.pt/1s/2026/12/25203/0002100029.pdf" target="_blank" rel="noopener">Portaria n.º 620-C/2026/1</a>. ';
    fonte += 'O ponto de equilíbrio soma as pensões recebidas em euros de hoje, sem juros nem atualizações anuais. Assume que descontas todos os anos até à reforma, que os teus salários revalorizados valem em média o valor que indicaste e que as regras de 2027 se mantêm, quando na verdade a idade normal sobe quase todos os anos (67 anos em 2028) e o fator de sustentabilidade agrava. Não considera o regime transitório para quem se inscreveu na Segurança Social antes de 2002 nem a pensão unificada com a CGA. ';
    fonte += 'Para uma simulação com a tua carreira real, usa o <a href="https://www.seg-social.pt/ptss/pssd/menu/simuladores/simuladores-prestacoes-sociais" target="_blank" rel="noopener">simulador da Segurança Social Direta</a>. Este simulador tem fins informativos e não substitui essa simulação nem aconselhamento profissional.';
    setHtml('ref-fonte', fonte);

    abrirResultados();
  }

  /* ---------- Share URL ---------- */
  function buildShareUrl(){
    var p = [];
    for (var i=0;i<CAMPOS.length;i++){ p.push(CAMPOS[i] + '=' + encodeURIComponent(String(val(CAMPOS[i])))); }
    p.push('quando=' + encodeURIComponent(pill()));
    return window.location.origin + window.location.pathname + '?' + p.join('&');
  }
  function copiar(texto){
    if (navigator.clipboard && navigator.clipboard.writeText){ return navigator.clipboard.writeText(texto); }
    var ta = document.createElement('textarea');
    ta.value = texto; ta.contentEditable = 'true'; ta.readOnly = false;
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    try { var range = document.createRange(); range.selectNodeContents(ta); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); ta.setSelectionRange(0, 999999); } catch (e) { ta.focus(); ta.select(); }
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
    if (q.quando){ setPill(q.quando); tem = true; }
    for (var c=0;c<CAMPOS.length;c++){
      if (q[CAMPOS[c]] !== undefined){
        var n = parseFloat(q[CAMPOS[c]]);
        var inp = input(CAMPOS[c]);
        if (inp && isFinite(n)){ inp.value = n > 0 || CAMPOS[c] === 'ref-meses' ? fmtInput(CAMPOS[c], n) : ''; tem = true; }
      }
    }
    return tem;
  }
  function tecladoNumerico(){
    var ins = document.querySelectorAll('#calc-ref input');
    for (var i=0;i<ins.length;i++){ ins[i].setAttribute('autocomplete', 'off'); if (!ins[i].getAttribute('inputmode')) ins[i].setAttribute('inputmode', 'decimal'); }
  }
  function soInteiros(){
    var tipos = ['idade','anos','ref-anos','ref-meses'];
    for (var i=0;i<tipos.length;i++){
      (function(t){
        var inp = input(t); if (!inp) return;
        inp.addEventListener('input', function(){ var limpo = this.value.replace(/[^0-9]/g, ''); if (limpo !== this.value) this.value = limpo; });
      })(tipos[i]);
    }
  }

  document.addEventListener('click', function(e){
    var share = e.target.closest ? e.target.closest('[share-url]') : null;
    if (share){ e.preventDefault(); e.stopImmediatePropagation(); copiar(buildShareUrl()).then(feedbackCopiado, feedbackCopiado); }
  }, true);

  document.addEventListener('click', function(e){
    var p = e.target.closest ? e.target.closest('.lfc-ref-pill') : null;
    if (p){ setPill(p.getAttribute('data-ref-value')); return; }
    var tg = e.target.closest ? e.target.closest('#ref-toggle') : null;
    if (tg){ tg.classList.toggle('is-open'); el('ref-afinar').classList.toggle('is-open'); return; }
    var btn = e.target.closest ? e.target.closest('#calcular') : null;
    if (btn){ pedirCalculo(e); }
  });

  var ultimoCalculo = 0;
  function pedirCalculo(e){
    if (e && e.preventDefault) e.preventDefault();
    var agora = new Date().getTime();
    if (agora - ultimoCalculo < 500) return;
    ultimoCalculo = agora;
    calcular();
  }
  function ligarBotao(){
    var btn = document.getElementById('calcular');
    if (!btn || btn.getAttribute('data-ref-ligado')) return;
    btn.setAttribute('data-ref-ligado', '1');
    btn.addEventListener('touchend', pedirCalculo);
    btn.addEventListener('click', pedirCalculo);
  }

  tecladoNumerico();
  soInteiros();
  ligarBotao();
  setTimeout(ligarBotao, 500);
  if (applyUrlParams()){ setTimeout(calcular, 300); }
})();
