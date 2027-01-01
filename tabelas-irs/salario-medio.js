/* Salario medio em Portugal - literaciafinanceira.pt (/salario-medio-portugal)
   Usa o LF kit (pedrofintech/lf-site-assets, kit/) e, para o salario liquido, o motor de retencao do
   tabelas-irs.js (mesmo repositorio). Os dados vem de data/salarios.json, que o atualizar_salarios.py
   mantem a partir do INE, da DGCP/MTSSS e do Eurostat (ver o cabecalho desse ficheiro).

   Monta-se em dois sitios da pagina:
   - #lf-sal: comparador (percentil do salario do utilizador), so calcula ao clicar em "Calcular".
   - #lf-sal-dados: valores de referencia, graficos e tabelas, sempre visiveis.
   Os elementos [data-sal="chave"] do resto da pagina (introducao, glossario) recebem o valor atual.

   Percentil: decis do ganho mensal do Continente (DGCP/MTSSS, Quadros de Pessoal) mais a percentagem
   acumulada de trabalhadores por escalao de ganho (mesma fonte), com interpolacao linear entre pontos.
   Acima do ultimo escalao (5.000 EUR) o resultado fica no valor desse escalao. */
(function () {
  'use strict';
  if (window.__lfSalInit) return;
  window.__lfSalInit = true;

  var SS = 0.11, D = null;
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var SETORES = {
    A: 'Agricultura, floresta e pesca', B: 'Indústrias extrativas', C: 'Indústrias transformadoras', D: 'Eletricidade e gás',
    E: 'Água, saneamento e resíduos', F: 'Construção', G: 'Comércio e reparação de veículos', H: 'Transportes e armazenagem',
    I: 'Alojamento e restauração', J: 'Informação e comunicação', K: 'Banca e seguros', L: 'Atividades imobiliárias',
    M: 'Consultoria, ciência e atividades técnicas', N: 'Serviços administrativos e de apoio', O: 'Administração Pública e Defesa',
    P: 'Educação', Q: 'Saúde e apoio social', R: 'Artes, espetáculos e desporto', S: 'Outros serviços', U: 'Organismos internacionais'
  };
  var PROFISSOES = ['Dirigentes e gestores', 'Especialistas (atividades intelectuais e científicas)', 'Técnicos de nível intermédio',
    'Pessoal administrativo', 'Serviços pessoais, segurança e vendedores', 'Agricultura, pesca e floresta (qualificados)',
    'Indústria, construção e artífices (qualificados)', 'Operadores de máquinas e de montagem', 'Trabalhadores não qualificados'];
  var PAISES = {
    BE: 'Bélgica', BG: 'Bulgária', CZ: 'Chéquia', DK: 'Dinamarca', DE: 'Alemanha', EE: 'Estónia', IE: 'Irlanda', EL: 'Grécia',
    ES: 'Espanha', FR: 'França', HR: 'Croácia', IT: 'Itália', CY: 'Chipre', LV: 'Letónia', LT: 'Lituânia', LU: 'Luxemburgo',
    HU: 'Hungria', MT: 'Malta', NL: 'Países Baixos', AT: 'Áustria', PL: 'Polónia', PT: 'Portugal', RO: 'Roménia', SI: 'Eslovénia',
    SK: 'Eslováquia', FI: 'Finlândia', SE: 'Suécia'
  };
  var URL_INE = 'https://www.ine.pt/xurl/indx/', URL_SMN = 'https://ec.europa.eu/eurostat/databrowser/view/earn_mw_cur/default/table',
    URL_FTE = 'https://ec.europa.eu/eurostat/databrowser/view/nama_10_fte/default/table';

  function el(id) { return document.getElementById(id); }
  function e0(v) { return LFK.fmt(v, { decimals: 0 }); }
  function e2(v) { return LFK.fmt(v); }
  /* Valor escrito pelo utilizador: com centimos so quando os tem */
  function eX(v) { return Math.abs(v - Math.round(v)) < 0.005 ? e0(v) : e2(v); }
  function n1(v, d) { return LFK.fmt(v, { currency: false, decimals: d == null ? 1 : d }); }
  function pct(v, d) { return n1(v, d) + '%'; }
  function sinal(v) { return (v > 0 ? '+' : '') + e0(v); }
  function c(v) { return Math.round(v * 100) / 100; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function a(url, txt) { return '<a class="lfk-link" href="' + url + '" target="_blank" rel="noopener">' + txt + '</a>'; }
  function min(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  /* Nome do nivel de habilitacoes como aparece nas listas e nas frases */
  function habil(nome) { return nome === 'Inferior ao 1.º ciclo' ? 'Menos do que o 1.º ciclo' : nome; }
  function dataTxt(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? parseInt(m[3], 10) + ' de ' + MESES[parseInt(m[2], 10) - 1] + ' de ' + m[1] : '';
  }
  function semestre(p) {
    var m = /^(\d{4})-S(\d)$/.exec(p || '');
    return m ? m[2] + '.º semestre de ' + m[1] : p;
  }

  /* ---------- Calculos (expostos para testes) ---------- */
  /* Pontos [ganho mensal, % de trabalhadores que ganham ate esse valor], por ordem crescente */
  function pontos() {
    var q = D.distribuicao, p = [[q.rmmg, q.escaloes[0][1]]];
    q.decis.forEach(function (v, i) { p.push([v, (i + 1) * 10]); });
    q.escaloes.slice(1).forEach(function (x) { p.push([x[0], x[1]]); });
    p.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
    return p;
  }
  /* Percentagem de trabalhadores que ganham menos do que x. zona: 'abaixo' (menos do que o salario minimo do ano dos dados),
     'minimo' (igual ao salario minimo), 'meio' ou 'topo' (acima do ultimo escalao) */
  function percentil(x) {
    var q = D.distribuicao, p = pontos(), ult = p[p.length - 1];
    if (x < q.rmmg) return { p: 0, zona: 'abaixo' };
    if (x === q.rmmg) return { p: q.abaixo_rmmg, zona: 'minimo' };
    if (x >= ult[0]) return { p: ult[1], zona: 'topo' };
    for (var i = 1; i < p.length; i++) {
      if (x <= p[i][0]) {
        var p0 = p[i - 1], p1 = p[i];
        return { p: p0[1] + (p1[1] - p0[1]) * (x - p0[0]) / (p1[0] - p0[0]), zona: 'meio' };
      }
    }
    return { p: ult[1], zona: 'topo' };
  }
  /* Salario em 14 pagamentos a partir do valor mensal: k = parte dos subsidios de ferias e de Natal paga em duodecimos (0, 0.5 ou 1) */
  function base14(x, k) { return c(x / (1 + k / 6)); }
  /* Liquido mensal de um nao casado sem dependentes, no continente: menos 11% de Seguranca Social e a retencao de IRS das tabelas em vigor */
  function liquido(x) {
    var calc = window.__lfIrsCalc;
    if (!calc || !(x > 0)) return null;
    return c(x - c(x * SS) - c(calc(x, 'A', 'nc', 0, false, 'C').ret.valor));
  }
  window.__lfSal = { percentil: percentil, pontos: pontos, base14: base14, liquido: liquido, dados: function () { return D; } };

  /* ---------- Comparador ---------- */
  function ajuda(t) { return '<span class="lfk-help-wrap"><span class="lfk-help" tabindex="0" aria-label="Ajuda"></span><span class="lfk-help-box">' + t + '</span></span>'; }

  function htmlCalc() {
    var q = D.quadros, conc = q.concelhos.slice().sort(function (x, y) { return x[0].localeCompare(y[0], 'pt'); });
    var oc = '<option value="">Não comparar</option>' + conc.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[0]) + '</option>'; }).join('');
    var oi = '<option value="">Não comparar</option>' + q.idade.map(function (x, i) { return '<option value="' + i + '">' + esc(x.grupo) + '</option>'; }).join('');
    var oh = '<option value="">Não comparar</option>' + q.habilitacoes.map(function (x, i) { return '<option value="' + i + '">' + esc(habil(x[0])) + '</option>'; }).join('');
    var op = '<option value="">Não comparar</option>' + q.profissoes.map(function (x, i) { return '<option value="' + i + '">' + esc(PROFISSOES[i] || x[0]) + '</option>'; }).join('');
    var t = D.trimestre, d = D.distribuicao;
    function stat(l, v, sub) { return '<div class="lfk-stat"><div class="lfk-stat-l">' + l + '</div><div class="lfk-stat-v">' + v + '</div><div class="lfk-stat-s">' + sub + '</div></div>'; }
    return '' +
      '<div class="lfk-calc">' +
      '<div class="lfk-card is-sm" style="margin-bottom:1.5rem" id="sal-kpis"><div class="lfk-kpis">' +
      stat('Salário médio bruto', e0(t.total), min(t.trimestre) + ', com subsídios') +
      stat('Salário médio sem subsídios', e0(t.regular), min(t.trimestre) + ', sem férias e Natal') +
      stat('Salário mediano', e0(d.mediana), 'outubro de ' + d.ano + ', sem subsídios') +
      '</div></div>' +
      '<div class="lfk-calc-form"><div class="lfk-calc-inner">' +
      '<div class="lfk-calc-title">Compara o teu salário</div>' +
      '<form class="lfk-stack" id="sal-form" onsubmit="return false" novalidate>' +
      '<div class="lfk-field"><label class="lfk-label" for="sal-salario">Salário bruto por mês' + ajuda('O que ganhas num mês normal, antes de impostos: salário base mais o que recebes todos os meses (subsídio de refeição, diuturnidades, isenção de horário, turnos, prémios regulares e horas extra habituais). Sem subsídio de férias nem de Natal.') + '</label>' +
      '<div class="lfk-input-wrap"><input class="lfk-input lfk-num" id="sal-salario" name="salario" inputmode="decimal" value="1.500" aria-describedby="sal-erro"><span class="lfk-unit">€</span></div>' +
      '<span class="lfk-error" role="alert" id="sal-erro"></span></div>' +
      '<div class="lfk-field"><span class="lfk-label" id="sal-duo-l">Subsídios de férias e de Natal' + ajuda('Se recebes os subsídios em duodécimos, o teu salário mensal já inclui uma parte deles. Para comparar com as estatísticas, que não contam os subsídios, convertemos o valor para 14 pagamentos.') + '</span>' +
      '<div class="lfk-radios" role="radiogroup" aria-labelledby="sal-duo-l">' +
      '<label class="lfk-radio"><input type="radio" name="sal-duo" value="0" checked> <span>Por inteiro</span></label>' +
      '<label class="lfk-radio"><input type="radio" name="sal-duo" value="0.5"> <span>Metade em duodécimos</span></label>' +
      '<label class="lfk-radio"><input type="radio" name="sal-duo" value="1"> <span>Todos em duodécimos</span></label>' +
      '</div></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="sal-concelho">Concelho onde trabalhas (opcional)</label>' +
      '<select class="lfk-input" id="sal-concelho" name="concelho">' + oc + '</select></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="sal-idade">Idade (opcional)</label>' +
      '<select class="lfk-input" id="sal-idade" name="idade">' + oi + '</select></div>' +
      '<div class="lfk-field"><span class="lfk-label" id="sal-sexo-l">Sexo (opcional)</span>' +
      '<div class="lfk-radios" role="radiogroup" aria-labelledby="sal-sexo-l">' +
      '<label class="lfk-radio"><input type="radio" name="sal-sexo" value="" checked> <span>Não comparar</span></label>' +
      '<label class="lfk-radio"><input type="radio" name="sal-sexo" value="m"> <span>Mulher</span></label>' +
      '<label class="lfk-radio"><input type="radio" name="sal-sexo" value="h"> <span>Homem</span></label>' +
      '</div></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="sal-habil">Habilitações (opcional)</label>' +
      '<select class="lfk-input" id="sal-habil" name="habil">' + oh + '</select></div>' +
      '<div class="lfk-field"><label class="lfk-label" for="sal-prof">Profissão (opcional)' + ajuda('Os nove grandes grupos da Classificação Portuguesa das Profissões. Escolhe o que mais se aproxima do teu trabalho.') + '</label>' +
      '<select class="lfk-input" id="sal-prof" name="prof">' + op + '</select></div>' +
      '<button type="button" class="lfk-btn is-block" id="sal-calcular">Calcular</button>' +
      '</form></div></div>' +
      '<div class="lfk-calc-results" id="sal-area">' +
      '<div id="sal-resultados" hidden>' +
      '<div class="lfk-card">' +
      '<div class="lfk-card-head"><h2 class="lfk-h-sm">Resultados</h2></div>' +
      '<div class="lfk-kv is-total"><span>Trabalhadores que ganham menos do que tu</span><span id="sal-r-p">0%</span></div>' +
      '<div class="lfk-kv"><span id="sal-r-med-l">Diferença para o salário mediano</span><span id="sal-r-med">0€</span></div>' +
      '<div class="lfk-kv"><span id="sal-r-avg-l">Diferença para o salário médio</span><span id="sal-r-avg">0€</span></div>' +
      '<div id="sal-r-extra"></div>' +
      '<div class="lfk-kv" id="sal-r-liq-w"><span>Salário líquido estimado' + ajuda('Para uma pessoa não casada e sem dependentes, no continente: menos 11% de Segurança Social e a retenção de IRS das tabelas em vigor. O subsídio de refeição conta aqui como salário, por isso o teu líquido real pode ser um pouco mais alto. Se recebes duodécimos, o valor já inclui a parte dos subsídios paga em cada mês.') + '</span><span id="sal-r-liq">0,00€</span></div>' +
      '<p class="lfk-summary" style="margin-top:1.5rem" id="sal-r-frase"></p>' +
      '<div class="lfk-alert" style="margin-top:1rem" id="sal-r-nota"></div>' +
      '</div></div>' +
      '<div class="lfk-empty" id="sal-placeholder"><p>Escreve o teu salário e clica em <b>Calcular</b> para veres a tua posição.</p></div>' +
      '</div>' +
      '</div>';
  }

  function erro(txt) {
    var campo = el('sal-salario');
    campo.closest('.lfk-field').classList.toggle('is-error', !!txt);
    el('sal-erro').textContent = txt || '';
    if (txt) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
  }

  function linha(rotulo, valor) { return '<div class="lfk-kv"><span>' + rotulo + '</span><span>' + valor + '</span></div>'; }

  function calcular() {
    var campo = el('sal-salario'), x = LFK.num(campo.value);
    if (!(x > 0)) { erro('Indica o teu salário bruto mensal.'); campo.focus(); return false; }
    if (x > 1000000) { erro('Indica um valor mensal até 1.000.000€.'); campo.focus(); return false; }
    erro('');
    var r = document.querySelector('input[name="sal-duo"]:checked'), k = r ? parseFloat(r.value) || 0 : 0;
    var q = D.quadros, d = D.distribuicao, b = base14(x, k), res = percentil(b);
    var pTxt = res.zona === 'abaixo' ? '0%' : res.p < 1 ? 'Menos de 1%' : res.zona === 'topo' ? 'Mais de ' + pct(Math.floor(res.p), 0) : pct(Math.round(res.p), 0);
    el('sal-r-p').textContent = pTxt;
    el('sal-r-med-l').textContent = 'Diferença para o salário mediano (' + e0(d.mediana) + ')';
    el('sal-r-med').textContent = sinal(Math.round(b - d.mediana));
    el('sal-r-avg-l').textContent = 'Diferença para o salário médio (' + e0(q.media_pt) + ')';
    el('sal-r-avg').textContent = sinal(Math.round(b - q.media_pt));

    var extra = '', vc = el('sal-concelho').value, vi = el('sal-idade').value, vh = el('sal-habil').value, partes = [];
    if (vc) {
      var co = q.concelhos.filter(function (z) { return z[0] === vc; })[0];
      if (co) { extra += linha('Salário médio no teu concelho (' + esc(co[0]) + ')', e0(co[1])); partes.push((b >= co[1] ? 'acima' : 'abaixo') + ' da média do teu concelho (' + e0(co[1]) + ')'); }
    }
    /* Idade e sexo: com os dois, compara com a media desse sexo nesse grupo de idade */
    var sx = document.querySelector('input[name="sal-sexo"]:checked'), vs = sx ? sx.value : '', quem = vs === 'm' ? 'das mulheres' : vs === 'h' ? 'dos homens' : '';
    var id = vi !== '' ? q.idade[parseInt(vi, 10)] : null;
    if (id || (vs && q.sexo[vs])) {
      var vm = id ? id[vs || 'hm'] : q.sexo[vs], alvo = (quem ? quem + (id ? ' ' : '') : '') + (id ? 'dos ' + esc(id.grupo) : '');
      if (vm) { extra += linha('Salário médio ' + alvo, e0(vm)); partes.push((b >= vm ? 'acima' : 'abaixo') + ' da média ' + alvo + ' (' + e0(vm) + ')'); }
    }
    if (vh !== '') {
      var ha = q.habilitacoes[parseInt(vh, 10)];
      if (ha) { extra += linha('Média de quem tem ' + esc(min(habil(ha[0]))), e0(ha[1])); partes.push((b >= ha[1] ? 'acima' : 'abaixo') + ' da média de quem tem ' + esc(min(habil(ha[0]))) + ' (' + e0(ha[1]) + ')'); }
    }
    var vp = el('sal-prof') ? el('sal-prof').value : '';
    if (vp !== '') {
      var pr = q.profissoes[parseInt(vp, 10)];
      if (pr) { extra += linha('Média do teu grupo profissional (' + esc(min(String(PROFISSOES[parseInt(vp, 10)] || pr[0]).replace(/ \(.*\)$/, ''))) + ')', e0(pr[1])); partes.push((b >= pr[1] ? 'acima' : 'abaixo') + ' da média do teu grupo profissional (' + e0(pr[1]) + ')'); }
    }
    el('sal-r-extra').innerHTML = extra;

    /* Com duodecimos, a parte dos subsidios paga em cada mes tem retencao autonoma, a mesma taxa do salario (artigo 99.o-C, n.os 5 e 6, do CIRS) */
    var liq = liquido(b);
    if (liq !== null) liq = c(liq * (1 + k / 6));
    el('sal-r-liq-w').hidden = liq === null;
    if (liq !== null) el('sal-r-liq').textContent = e2(liq);

    /* como nas outras calculadoras do site, os valores principais do resumo vao a negrito */
    function B(v) { return '<b>' + v + '</b>'; }
    var f = 'Com ' + B(eX(x) + ' brutos por mês') + (k ? ', que correspondem a ' + eX(b) + ' em 14 pagamentos' : '') + ', ';
    if (res.zona === 'abaixo') f += 'ficas abaixo do salário mínimo de ' + d.ano + ' (' + e0(d.rmmg) + '), o valor mais baixo que um trabalhador a tempo completo podia receber nesse ano. Se trabalhas a tempo parcial, a comparação não se aplica, porque as estatísticas só contam quem trabalha a tempo completo.';
    else if (res.zona === 'minimo') f += 'ganhas o salário mínimo de ' + d.ano + ', como cerca de ' + pct(d.escaloes[0][1] - d.abaixo_rmmg, 0) + ' dos trabalhadores a tempo completo nesse ano.';
    else if (res.zona === 'topo') f += 'estás entre os ' + B(pct(100 - res.p, 0) + ' de trabalhadores que mais ganham') + '.';
    else f += 'ganhas mais do que ' + B(pct(Math.round(res.p), 0) + ' dos trabalhadores') + ' por conta de outrem a tempo completo do Continente.';
    var dm = Math.round(b - d.mediana);
    f += ' Ficas ' + (dm === 0 ? 'em cima do' : B(e0(Math.abs(dm)) + (dm > 0 ? ' acima' : ' abaixo')) + ' do') + ' salário mediano, o valor que divide os trabalhadores ao meio.';
    if (partes.length) f += ' Também ficas ' + partes.join(partes.length > 2 ? ', ' : ' e ').replace(/, ([^,]*)$/, ' e $1') + '.';
    el('sal-r-frase').innerHTML = f;

    var t = D.trimestre, nota = 'A comparação usa os salários de outubro de ' + d.ano + ', o último ano publicado nos Quadros de Pessoal.';
    if (t.ref_quadros && t.ref_quadros.regular && t.regular > t.ref_quadros.regular) {
      nota += ' Desde o ' + t.ref_quadros.trimestre + ', a remuneração regular média subiu ' + pct((t.regular / t.ref_quadros.regular - 1) * 100) + ' (INE), por isso a tua posição hoje tende a ser um pouco mais baixa.';
    }
    el('sal-r-nota').textContent = nota;
  }

  function montarCalc() {
    var root = el('lf-sal');
    if (!root) return;
    root.className = 'lfk';
    root.innerHTML = htmlCalc();
    if (LFK.selects) LFK.selects(root);
    /* O site usa o Lenis (scroll suave): data-lenis-prevent devolve o scroll nativo a cada lista */
    Array.prototype.forEach.call(root.querySelectorAll('.lfk-dd-list'), function (l) { l.setAttribute('data-lenis-prevent', ''); });
    /* Banner do parceiro (componente nativo, #sal-pub): entre o formulario e o placeholder, depois a seguir aos resultados */
    var pub = el('sal-pub'), area = el('sal-area');
    if (pub && area) { pub.style.marginTop = '0'; area.insertBefore(pub, el('sal-placeholder')); }
    if (LFK.numInputs) LFK.numInputs(root);
    if (LFK.theme) LFK.theme(root);
    el('sal-salario').addEventListener('input', function () { erro(''); });
    LFK.calc(el('sal-calcular'), { results: '#sal-resultados', empty: '#sal-placeholder', run: calcular,
      textStale: 'Resultado anterior. Clica em "Calcular novamente" para atualizares os valores.' });
  }

  /* ---------- Valores de referencia, graficos e tabelas ---------- */
  function bloco(id, titulo, texto, corpo) {
    return '<section class="lfk-stack" id="' + id + '"><h2 class="lfk-h">' + titulo + '</h2>' + (texto ? '<p class="lfk-text">' + texto + '</p>' : '') + corpo + '</section>';
  }
  function cartaoTabela(id, fonte, destaque) { return '<div class="lfk-card">' + (destaque || '') + '<div id="' + id + '"' + (destaque ? ' style="margin-top:1.5rem"' : '') + '></div><p class="lfk-table-note">' + fonte + '</p></div>'; }
  function destaque(rotulo, valor) { return '<div class="lfk-kv is-total"><span>' + rotulo + '</span><span>' + valor + '</span></div>'; }
  /* Como nas calculadoras do site: separadores a esquerda, menu a direita e o titulo dentro do grafico */
  function cartaoGrafico(id, fonte, ficheiro) {
    return '<div class="lfk-card" id="' + id + '">' +
      '<div class="lfk-chart-head">' +
      '<div class="lfk-toggle"><button type="button" class="lfk-tab is-active" data-lfk-tab="g">Gráfico</button><button type="button" class="lfk-tab" data-lfk-tab="t">Tabela</button></div>' +
      '<div class="lfk-menu" data-chart="#' + id + '-c" data-table="#' + id + '-t" data-file="' + ficheiro + '"></div></div>' +
      '<div data-lfk-view="g"><div class="lfk-chart"><canvas id="' + id + '-c"></canvas></div></div>' +
      '<div data-lfk-view="t" hidden><div id="' + id + '-t"></div></div>' +
      '<p class="lfk-table-note">' + fonte + '</p></div>';
  }
  function fonteIne(cod, txt, iso) { return 'Fonte: ' + a(URL_INE + cod + '/PT', txt) + (iso ? ', atualizado a ' + dataTxt(iso) : '') + '.'; }

  /* Salario medio anual a precos do ultimo ano: corrige cada ano pela inflacao acumulada ate ao ultimo ano da serie */
  function serieReal() {
    var anos = Object.keys(D.anual.serie).sort(), ipc = D.ipc.dados, ult = anos[anos.length - 1], out = [];
    anos.forEach(function (ano) {
      var f = 1, ok = true;
      for (var y = parseInt(ano, 10) + 1; y <= parseInt(ult, 10); y++) { if (ipc[y] == null) ok = false; else f *= 1 + ipc[y] / 100; }
      out.push({ ano: ano, nominal: D.anual.serie[ano].total, real: ok ? Math.round(D.anual.serie[ano].total * f) : null, ipc: ipc[ano] });
    });
    return out;
  }
  window.__lfSal.serieReal = serieReal;

  function textoHabil() {
    var h = D.quadros.habilitacoes, topo = h[0], sec = null;
    h.forEach(function (x) { if (x[1] > topo[1]) topo = x; if (/secund/i.test(x[0])) sec = x; });
    return 'Quem tem ' + min(habil(topo[0])) + ' ganha em média ' + e0(topo[1]) + ' brutos por mês' + (sec && sec !== topo ? ', contra ' + e0(sec[1]) + ' de quem tem o ' + min(sec[0]) : '') + '.';
  }
  function textoDim() {
    var dm = D.trimestre.dimensao, topo = dm[0];
    dm.forEach(function (x) { if (x[1] > topo[1]) topo = x; });
    return 'As empresas maiores pagam mais: o salário médio é de ' + e0(topo[1]) + ' nas que têm ' + dimTxt(topo[0]) + ' trabalhadores, contra ' + e0(dm[0][1]) + ' nas que têm ' + dimTxt(dm[0][0]) + '.';
  }
  function dimTxt(s) { return s.replace(/\s*-\s*/, ' a ').replace(/\s*pessoas/, ''); }
  /* Posicao de Portugal numa lista [[codigo, valor]] por ordem decrescente, e os paises com o mesmo valor */
  function posicao(lista) {
    var pt = 0, pos = 1, iguais = [];
    lista.forEach(function (p) { if (p[0] === 'PT') pt = p[1]; });
    lista.forEach(function (p) { if (p[1] > pt) pos++; else if (p[1] === pt && p[0] !== 'PT') iguais.push(({ LU: 'o ', NL: 'os ', CY: '', MT: '', ES: '' }[p[0]] == null ? 'a ' : { LU: 'o ', NL: 'os ', CY: '', MT: '', ES: '' }[p[0]]) + (PAISES[p[0]] || p[0])); });
    return { valor: pt, pos: pos, iguais: iguais };
  }

  function htmlDados() {
    var t = D.trimestre, an = D.anual, q = D.quadros, d = D.distribuicao, eu = D.europa, h = '';
    var fQp = 'trabalhadores por conta de outrem a tempo completo, ganho mensal de outubro de ' + q.ano;

    h += bloco('sal-resumo', 'Qual é o salário médio em Portugal?',
      'O salário médio bruto em Portugal é de <b>' + e0(t.total) + ' por mês</b> (' + t.trimestre + '), segundo o Instituto Nacional de Estatística (INE). Este valor inclui os subsídios de férias e de Natal e os prémios. Sem eles, a remuneração regular é de ' + e0(t.regular) + ' e a remuneração base de ' + e0(t.base) + '.',
      cartaoTabela('sal-t-resumo', fonteIne('0011131', 'INE, Remuneração bruta mensal média por trabalhador, ' + t.trimestre, t.ine_atualizado) + ' Valores provisórios, por posto de trabalho.'));

    h += bloco('sal-mediana', 'Salário mediano: metade dos trabalhadores ganha menos de ' + e0(d.mediana),
      'O salário mediano é o valor que divide os trabalhadores ao meio e fica abaixo do salário médio, que é puxado para cima pelos salários mais altos. Em outubro de ' + d.ano + ', metade dos trabalhadores a tempo completo do Continente ganhava menos de ' + e0(d.mediana) + ' brutos por mês e um em cada dez ganhava mais de ' + e0(d.decis[8]) + '.',
      cartaoGrafico('sal-g-decis', 'Fonte: ' + a(d.url, 'DGCP/MTSSS, Quadros de Pessoal ' + d.ano) + ' (Continente, ' + n1(d.trabalhadores / 1e6, 1) + ' milhões de trabalhadores por conta de outrem a tempo completo e com remuneração completa).', 'salario-por-percentil'));

    h += bloco('sal-setor', 'Salário médio por setor de atividade',
      'O setor que paga mais é o de ' + min(SETORES[an.setores[0].cod]) + ' (' + e0(an.setores[0].total) + '), cerca de ' + n1(an.setores[0].total / an.setores[an.setores.length - 1].total, 1) + ' vezes o valor do que paga menos, o de ' + min(SETORES[an.setores[an.setores.length - 1].cod]) + ' (' + e0(an.setores[an.setores.length - 1].total) + '). Os valores são a média de ' + an.ano + ' com subsídios e prémios. Incluem a função pública.',
      cartaoTabela('sal-t-setor', fonteIne('0011136', 'INE, Remuneração bruta total mensal média por atividade económica, ' + an.ano, an.ine_atualizado), destaque('Todos os setores (' + an.ano + ')', e0(an.serie[String(an.ano)].total))));

    h += bloco('sal-concelho-b', 'Salário médio por concelho',
      q.concelhos[0][0] + ' é o concelho com o salário médio mais alto (' + e0(q.concelhos[0][1]) + ' brutos por mês) e ' + q.concelhos[q.concelhos.length - 1][0] + ' o que tem o mais baixo (' + e0(q.concelhos[q.concelhos.length - 1][1]) + '). Conta o concelho onde fica o local de trabalho.',
      '<div class="lfk-card">' +
      '<div class="lfk-field"><label class="lfk-label" for="sal-ver-concelho">Procura um concelho</label><select class="lfk-input" id="sal-ver-concelho"><option value="">Escolhe um concelho</option>' +
      q.concelhos.slice().sort(function (x, y) { return x[0].localeCompare(y[0], 'pt'); }).map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[0]) + '</option>'; }).join('') + '</select></div>' +
      '<div id="sal-ver-res" role="status" aria-live="polite"></div>' +
      '<div id="sal-t-concelho" style="margin-top:1.5rem"></div>' +
      '<p class="lfk-table-note">' + fonteIne('0012656', 'INE/MTSSS, Quadros de Pessoal ' + q.ano + ', ganho médio mensal por município', q.ine_atualizado) + ' Inclui ' + fQp + '.</p></div>');

    h += bloco('sal-distrito', 'Salário médio por distrito',
      d.distritos[0][0] + ' é o distrito com o salário médio mais alto (' + e0(d.distritos[0][1]) + '). Seguem-se ' + d.distritos[1][0] + ' e ' + d.distritos[2][0] + '. ' + d.distritos[d.distritos.length - 1][0] + ' tem o mais baixo (' + e0(d.distritos[d.distritos.length - 1][1]) + ').',
      cartaoTabela('sal-t-distrito', 'Fonte: ' + a(d.url, 'DGCP/MTSSS, Quadros de Pessoal ' + d.ano) + ' (Continente, por distrito do estabelecimento).', destaque('Continente', e0(d.media_continente))));

    h += bloco('sal-idade-b', 'Salário médio por idade e sexo',
      'Os homens ganham em média ' + e0(q.sexo.h) + ' e as mulheres ' + e0(q.sexo.m) + ', uma diferença de ' + pct((1 - q.sexo.m / q.sexo.h) * 100) + '.',
      cartaoTabela('sal-t-idade', fonteIne('0014412', 'INE/MTSSS, Quadros de Pessoal ' + q.ano + ', ganho médio mensal por sexo e grupo etário', null)));

    h += bloco('sal-habil-b', 'Salário médio por habilitações',
      textoHabil(),
      cartaoTabela('sal-t-habil', fonteIne('0012653', 'INE/MTSSS, Quadros de Pessoal ' + q.ano + ', ganho médio mensal por nível de educação', null)));

    h += bloco('sal-prof-b', 'Salário médio por profissão',
      'Os valores seguem os nove grandes grupos da Classificação Portuguesa das Profissões.',
      cartaoTabela('sal-t-prof', fonteIne('0012655', 'INE/MTSSS, Quadros de Pessoal ' + q.ano + ', ganho médio mensal por profissão', null)));

    h += bloco('sal-dim-b', 'Salário médio por dimensão da empresa',
      textoDim(),
      cartaoTabela('sal-t-dim', fonteIne('0011131', 'INE, Remuneração bruta total mensal média por escalão de pessoal ao serviço, ' + t.trimestre, null)));

    var sr = serieReal(), s0 = sr[0], s1 = sr[sr.length - 1];
    h += bloco('sal-evol', 'Evolução do salário médio e da inflação',
      'Entre ' + s0.ano + ' e ' + s1.ano + ', o salário médio bruto passou de ' + e0(s0.nominal) + ' para ' + e0(s1.nominal) + ', uma subida de ' + pct((s1.nominal / s0.nominal - 1) * 100, 0) + '.' + (s0.real ? ' Descontada a inflação, a subida foi de ' + pct((s1.nominal / s0.real - 1) * 100, 0) + '.' : ''),
      cartaoGrafico('sal-g-evol', fonteIne('0011136', 'INE, Remuneração bruta total mensal média por trabalhador', null) + ' Valores a preços de ' + s1.ano + ' calculados com a taxa de variação média anual do Índice de Preços no Consumidor (INE).', 'salario-medio-evolucao'));

    var sm = eu.salario_minimo, pp = posicao(sm.paises), pos = pp.pos, ptv = pp.valor;
    h += bloco('sal-europa', 'Salário mínimo em Portugal e na União Europeia',
      'No ' + semestre(sm.periodo) + ', Portugal tinha o ' + pos + '.º salário mínimo mais alto' + (pp.iguais.length ? ' (empatado com ' + pp.iguais.join(' e ') + ')' : '') + ' entre os ' + sm.paises.length + ' países da União Europeia que têm um salário mínimo nacional. Para comparar países, o Eurostat converte tudo em 12 pagamentos por ano, por isso os 14 pagamentos de Portugal aparecem como ' + e0(ptv) + ' por mês.',
      cartaoTabela('sal-t-smn', 'Fonte: ' + a(URL_SMN, 'Eurostat, salário mínimo mensal, ' + semestre(sm.periodo)) + '. Dinamarca, Itália, Áustria, Finlândia e Suécia não têm salário mínimo nacional.', destaque('Portugal (' + pos + '.º em ' + sm.paises.length + ')', e0(ptv))));

    if (eu.salario_anual) {
      var sa = eu.salario_anual, pa = posicao(sa.paises), ptA = pa.valor, posA = pa.pos;
      h += bloco('sal-europa-anual', 'Salário médio anual: Portugal face à União Europeia',
        'Em ' + sa.ano + ', o salário médio anual de um trabalhador a tempo completo em Portugal foi de ' + e0(ptA) + (sa.ue27 ? ', ' + pct((1 - ptA / sa.ue27) * 100, 0) + ' abaixo da média da União Europeia (' + e0(sa.ue27) + ')' : '') + '. É o ' + posA + '.º mais alto entre os ' + sa.paises.length + ' países' + (sa.paises.length < 27 ? ' com dados' : '') + '.',
        cartaoTabela('sal-t-anual', 'Fonte: ' + a(URL_FTE, 'Eurostat, salário médio anual ajustado a tempo completo, ' + sa.ano) + '.', destaque('Portugal (' + posA + '.º em ' + sa.paises.length + ')', e0(ptA)) + (sa.ue27 ? '<div class="lfk-kv"><span>Média da União Europeia</span><span>' + e0(sa.ue27) + '</span></div>' : '')));
    }

    h += '<p class="lfk-small">Dados verificados a ' + dataTxt(D.verificado) + '. A página atualiza-se sozinha quando o INE, a DGCP/MTSSS ou o Eurostat publicam valores novos.</p>';
    return '<div class="lfk-calc"><div class="lfk-stack is-lg">' + h + '</div></div>';
  }

  function montarDados() {
    var root = el('lf-sal-dados');
    if (!root) return;
    root.className = 'lfk';
    root.innerHTML = htmlDados();
    var t = D.trimestre, an = D.anual, q = D.quadros, d = D.distribuicao, eu = D.europa;

    LFK.table(el('sal-t-resumo'), { head: ['Remuneração', 'Todos', 'Privado', 'Público'], num: [false, true, true, true],
      rows: [['Total', 'total'], ['Regular', 'regular'], ['Base', 'base']].map(function (r) {
        return [r[0], e0(t[r[1]]), e0(t.privado[r[1]]), e0(t.publico[r[1]])];
      }) });

    var lab = d.decis.map(function (v, i) { return (i + 1) * 10 + '%'; });
    LFK.views(el('sal-g-decis'));
    LFK.bar(el('sal-g-decis-c'), { labels: lab, title: 'Salário bruto mensal por percentil', xTitle: 'Percentagem de trabalhadores que ganham menos', money: e0,
      datasets: [{ label: 'Salário bruto mensal', data: d.decis.map(function (v) { return Math.round(v); }) }] });
    LFK.table(el('sal-g-decis-t'), { head: ['Trabalhadores', 'Ganham menos de'], num: [false, true],
      rows: d.decis.map(function (v, i) { return [(i + 1) * 10 + '%' + (i === 4 ? ' (mediana)' : ''), e0(v)]; }) });

    LFK.table(el('sal-t-setor'), { head: ['Setor', 'Salário médio'], num: [false, true], limit: 10,
      rows: an.setores.map(function (s) { return [SETORES[s.cod] || esc(s.nome), e0(s.total)]; }) });

    LFK.table(el('sal-t-concelho'), { head: ['Concelho', 'Salário médio'], num: [false, true], limit: 10,
      rows: q.concelhos.map(function (x, i) { return [(i + 1) + '.º ' + esc(x[0]), e0(x[1])]; }) });
    el('sal-ver-concelho').addEventListener('change', function () {
      var v = this.value, i = -1;
      q.concelhos.forEach(function (x, j) { if (x[0] === v) i = j; });
      el('sal-ver-res').innerHTML = i < 0 ? '' : '<div class="lfk-kv is-total" style="margin-top:1rem"><span>' + esc(v) + ' (' + (i + 1) + '.º em ' + q.concelhos.length + ')</span><span>' + e0(q.concelhos[i][1]) + '</span></div>' +
        '<p class="lfk-summary">' + (q.concelhos[i][1] >= q.media_pt ? pct((q.concelhos[i][1] / q.media_pt - 1) * 100) + ' acima' : pct((1 - q.concelhos[i][1] / q.media_pt) * 100) + ' abaixo') + ' da média nacional de ' + e0(q.media_pt) + '.</p>';
    });

    LFK.table(el('sal-t-distrito'), { head: ['Distrito', 'Salário médio'], num: [false, true], limit: 10,
      rows: d.distritos.map(function (x) { return [esc(x[0]), e0(x[1])]; }) });

    LFK.table(el('sal-t-idade'), { head: ['Idade', 'Todos', 'Homens', 'Mulheres'], num: [false, true, true, true],
      rows: q.idade.map(function (x) { return [esc(x.grupo), e0(x.hm), e0(x.h), e0(x.m)]; }).concat([['<b>Total</b>', '<b>' + e0(q.sexo.hm) + '</b>', '<b>' + e0(q.sexo.h) + '</b>', '<b>' + e0(q.sexo.m) + '</b>']]) });

    LFK.table(el('sal-t-habil'), { head: ['Habilitações', 'Salário médio'], num: [false, true],
      rows: q.habilitacoes.map(function (x) { return [esc(habil(x[0])), e0(x[1])]; }) });

    LFK.table(el('sal-t-prof'), { head: ['Profissão', 'Salário médio'], num: [false, true],
      rows: q.profissoes.map(function (x, i) { return [PROFISSOES[i] || esc(x[0]), e0(x[1])]; }) });

    LFK.table(el('sal-t-dim'), { head: ['Trabalhadores da empresa', 'Salário médio'], num: [false, true],
      rows: t.dimensao.map(function (x) { return [esc(dimTxt(x[0])), e0(x[1])]; }) });

    var sr = serieReal(), ult = sr[sr.length - 1].ano;
    LFK.views(el('sal-g-evol'));
    LFK.line(el('sal-g-evol-c'), { labels: sr.map(function (s) { return s.ano; }), title: 'Salário médio bruto mensal', money: e0,
      datasets: [{ label: 'Salário médio', data: sr.map(function (s) { return s.nominal; }) }, { label: 'A preços de ' + ult, data: sr.map(function (s) { return s.real; }) }] });
    LFK.table(el('sal-g-evol-t'), { head: ['Ano', 'Salário médio', 'A preços de ' + ult, 'Inflação'], num: [false, true, true, true],
      rows: sr.map(function (s) { return [s.ano, e0(s.nominal), s.real ? e0(s.real) : '-', s.ipc == null ? '-' : pct(s.ipc)]; }) });

    function pais(p) { var n = PAISES[p[0]] || p[0]; return p[0] === 'PT' ? ['<b>' + n + '</b>', '<b>' + e0(p[1]) + '</b>'] : [n, e0(p[1])]; }
    LFK.table(el('sal-t-smn'), { head: ['País', 'Salário mínimo'], num: [false, true], limit: 10, rows: eu.salario_minimo.paises.map(pais) });
    if (eu.salario_anual) {
      LFK.table(el('sal-t-anual'), { head: ['País', 'Salário anual'], num: [false, true], limit: 10, rows: eu.salario_anual.paises.map(pais) });
    }
    if (LFK.selects) LFK.selects(root);
    if (LFK.menus) LFK.menus(root);
    if (LFK.theme) LFK.theme(root);
    if (window.ScrollTrigger && window.ScrollTrigger.refresh) window.ScrollTrigger.refresh();
  }

  /* Valores atuais nos textos da pagina: <span data-sal="media">1.696€</span> */
  function preencher() {
    var t = D.trimestre, q = D.quadros, d = D.distribuicao, an = D.anual, eu = D.europa, lm = liquido(t.regular), lmed = liquido(d.mediana);
    var sr = serieReal(), s0 = sr[0], s1 = sr[sr.length - 1], sm = posicao(eu.salario_minimo.paises), sa = eu.salario_anual ? posicao(eu.salario_anual.paises) : null;
    function acima(x) { return pct(Math.round(100 - percentil(x).p), 0); }
    var v = {
      acima_1500: acima(1500), acima_2000: acima(2000), acima_2500: acima(2500), acima_5000: acima(5000),
      ano_inicial: s0.ano, var_nominal: pct((s1.nominal / s0.nominal - 1) * 100, 0), var_real: s0.real ? pct((s1.nominal / s0.real - 1) * 100, 0) : null,
      var_precos: s0.real ? pct((s0.real / s0.nominal - 1) * 100, 0) : null,
      smn_posicao: sm.pos + '.º', smn_paises: String(eu.salario_minimo.paises.length), smn_eurostat: e0(sm.valor), smn_14: e0(Math.round(sm.valor * 12 / 14)), smn_periodo: semestre(eu.salario_minimo.periodo),
      anual_pt: sa ? e0(sa.valor) : null, anual_ue: sa && eu.salario_anual.ue27 ? e0(eu.salario_anual.ue27) : null, anual_ano: sa ? String(eu.salario_anual.ano) : null,
      anual_dif: sa && eu.salario_anual.ue27 ? pct((1 - sa.valor / eu.salario_anual.ue27) * 100, 0) : null,
      media: e0(t.total), regular: e0(t.regular), base: e0(t.base), trimestre: t.trimestre, publico: e0(t.publico.total), privado: e0(t.privado.total),
      var_total: t.var_total == null ? null : pct(t.var_total), media_anual: e0(an.serie[String(an.ano)].total), ano_anual: String(an.ano),
      mediana: e0(d.mediana), ano_quadros: String(q.ano), media_quadros: e0(q.media_pt), trimestre_min: min(t.trimestre), decil9: e0(d.decis[8]), decil1: e0(d.decis[0]),
      regular_liquido: lm === null ? null : e0(lm), mediana_liquido: lmed === null ? null : e0(lmed), salario_minimo_quadros: e0(d.rmmg)
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-sal]'), function (s) {
      var k = s.getAttribute('data-sal');
      if (v[k] != null) s.textContent = v[k];
    });
  }

  window.__lfSal.preencher = preencher;

  function montar(d) {
    D = d;
    try { montarCalc(); } catch (e1) { if (window.console) console.error(e1); }
    try { montarDados(); } catch (e2) { if (window.console) console.error(e2); }
    preencher();
    /* O motor de IRS pode receber tabelas novas do data/irs.json depois de a pagina abrir */
    setTimeout(preencher, 3000);
  }

  function falha() {
    ['lf-sal', 'lf-sal-dados'].forEach(function (id) {
      var r = el(id);
      if (r && !r.innerHTML) { r.className = 'lfk'; r.innerHTML = '<div class="lfk-calc"><div class="lfk-alert is-warn">Não foi possível carregar os dados. Atualiza a página para tentar outra vez.</div></div>'; }
    });
  }

  /* Os dados lidos so servem se trouxerem o essencial: evita montar a pagina com uma resposta partida. */
  function valido(d) {
    return !!(d && d.trimestre && d.trimestre.total > 0 && d.trimestre.regular > 0 && d.anual && d.anual.serie && d.quadros && d.quadros.concelhos && d.quadros.concelhos.length > 300 &&
      d.distribuicao && d.distribuicao.decis && d.distribuicao.decis.length === 9 && d.europa && d.europa.salario_minimo && d.ipc);
  }

  /* De onde vem o data/salarios.json, por ordem:
     1. window.__lfSalDados, se a pagina o definir;
     2. o GitHub Pages do repositorio, quando o script vem do jsDelivr. No jsDelivr o script esta preso a um commit e os
        dados desse commit nunca mudam. No GitHub Pages esta sempre a ultima versao gravada pelo atualizar_salarios.py;
     3. a copia ao lado do script (no jsDelivr, a do commit fixo), que fica de reserva se a leitura anterior falhar. */
  function origens() {
    var sc = document.querySelector('script[src*="salario-medio.js"]'), src = sc ? sc.src : '', lista = [];
    var m = /^https:\/\/cdn\.jsdelivr\.net\/gh\/([\w.-]+)\/([\w.-]+)@[^\/]+\/(.*)salario-medio\.js/.exec(src);
    if (window.__lfSalDados) lista.push(String(window.__lfSalDados));
    if (m) lista.push('https://' + m[1].toLowerCase() + '.github.io/' + m[2] + '/' + m[3] + 'data/salarios.json');
    if (src) lista.push(src.replace(/salario-medio\.js.*$/, 'data/salarios.json'));
    return lista.filter(function (u, i) { return u && lista.indexOf(u) === i; });
  }

  function carregar() {
    var lista = origens(), dia = new Date().toISOString().slice(0, 10);
    if (!lista.length || !window.fetch) { falha(); return; }
    (function ler(i) {
      var url = lista[i];
      /* O parametro do dia evita ficar com a copia de ontem em cache. No jsDelivr o ficheiro de um commit nunca muda. */
      fetch(/cdn\.jsdelivr\.net/.test(url) ? url : url + (url.indexOf('?') < 0 ? '?' : '&') + 'd=' + dia)
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) { if (!valido(d)) throw new Error('dados incompletos'); return d; })
        .then(function (d) {
          window.__lfSal.origem = url;
          try { montar(d); } catch (e) { if (window.console) console.error(e); }
        }, function (e) {
          if (window.console) console.error(e);
          if (i + 1 < lista.length) ler(i + 1); else falha();
        });
    })(0);
  }

  var espera = 0;
  function iniciar() {
    /* Espera pelo kit. O motor de IRS e opcional: sem ele, a pagina abre sem os valores liquidos. */
    if (window.LFK && LFK.calc && (window.__lfIrsCalc || espera > 60)) { carregar(); limparMotor(); setTimeout(limparMotor, 2000); }
    else { espera++; setTimeout(iniciar, 50); }
  }
  /* O motor de IRS desenha as tabelas de retencao no div escondido #lf-dp. Esta pagina so usa o calculo, por isso esse texto escondido sai do HTML. */
  function limparMotor() { var dp = document.getElementById('lf-dp'); if (dp && dp.hidden && window.__lfIrsCalc) dp.innerHTML = ''; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
