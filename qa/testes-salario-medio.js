/* Testes de utilizadores simulados da pagina de salario medio: corre na consola de uma pagina do staging.
   Abre /salario-medio-portugal num iframe, preenche salario, duodecimos, concelho, idade, sexo, habilitacoes e profissao,
   clica em Calcular e compara cada resultado com um calculo independente:
   - percentil: interpolacao linear entre o salario minimo, os decis e os escaloes dos Quadros de Pessoal;
   - diferencas para a mediana e para a media;
   - liquido: salario em 14 pagamentos menos 11% de Seguranca Social e a retencao de IRS do motor das
     tabelas de IRS, multiplicado por (1 + k/6) quando ha duodecimos (artigo 99.o-C, n.os 5 e 6, do CIRS).
   Uso: await testesSalarioMedio(500) */
async function testesSalarioMedio(N) {
  var c = function (v) { return Math.round(v * 100) / 100; };
  var rnd = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  var eur = function (t) { return parseFloat(String(t).replace(/[−–]/g, '-').replace(/[^\d,\-]/g, '').replace(',', '.')); };
  var e0 = function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '€'; };
  var ptNum = function (v) { var p = v.toFixed(2).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] === '00' ? '' : ',' + p[1]); };
  var SAL = [1, 500, 819.99, 820, 820.01, 870, 911, 920, 958, 1000, 1018, 1090.9, 1191.02, 1200, 1335.83, 1500, 1551, 1893.43, 2000, 2500, 2644.06, 3000, 3750, 4999.99, 5000, 7500, 12000, 50000, 250000, 1000000];

  var f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:900px;opacity:0;pointer-events:none';
  f.src = '/salario-medio-portugal?t=' + Date.now();
  document.body.appendChild(f);
  await new Promise(function (r) { f.onload = r; });
  await new Promise(function (r) { setTimeout(r, 3500); });
  var d = f.contentDocument, w = f.contentWindow, D = w.__lfSal.dados(), dist = D.distribuicao, q = D.quadros;

  /* referencia independente do percentil */
  var K = [[dist.rmmg, dist.escaloes[0][1]]];
  dist.decis.forEach(function (v, i) { K.push([v, (i + 1) * 10]); });
  dist.escaloes.slice(1).forEach(function (e) { K.push([e[0], e[1]]); });
  K.sort(function (a, b) { return a[0] - b[0]; });
  var topo = K[K.length - 1];
  function ref(x) {
    if (x < K[0][0]) return 0;
    if (x >= topo[0]) return topo[1];
    for (var i = 1; i < K.length; i++) if (x < K[i][0]) return K[i - 1][1] + (x - K[i - 1][0]) / (K[i][0] - K[i - 1][0]) * (K[i][1] - K[i - 1][1]);
  }
  function set(id, v) { var e = d.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
  function txt(id) { return d.getElementById(id).textContent; }

  var conc = q.concelhos.map(function (z) { return z[0]; }), erros = [], n = 0;
  for (var i = 0; i < N; i++) {
    var o = {
      sal: i < SAL.length ? SAL[i] : (Math.random() < 0.3 ? rnd(SAL) : c(600 + Math.pow(Math.random(), 2) * 9000)),
      duo: i < SAL.length ? '0' : rnd(['0', '0.5', '1']),
      conc: Math.random() < 0.6 ? rnd(conc) : '',
      idade: Math.random() < 0.6 ? String(Math.floor(Math.random() * q.idade.length)) : '',
      habil: Math.random() < 0.6 ? String(Math.floor(Math.random() * q.habilitacoes.length)) : '',
      sexo: rnd(['', '', 'm', 'h']),
      prof: Math.random() < 0.5 ? String(Math.floor(Math.random() * q.profissoes.length)) : ''
    };
    set('sal-salario', ptNum(o.sal));
    var r = d.querySelector('input[name="sal-duo"][value="' + o.duo + '"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true }));
    set('sal-concelho', o.conc); set('sal-idade', o.idade); set('sal-habil', o.habil); set('sal-prof', o.prof);
    var rs = d.querySelector('input[name="sal-sexo"][value="' + o.sexo + '"]'); rs.checked = true; rs.dispatchEvent(new Event('change', { bubbles: true }));
    d.getElementById('sal-calcular').click();
    await new Promise(function (r2) { setTimeout(r2, 30); });
    n++;

    var k = parseFloat(o.duo), base = c(o.sal / (1 + k / 6)), p = ref(base), bad = [];
    var espP = base < dist.rmmg ? '0%' : base === dist.rmmg ? 'Menos de 1%' : base >= topo[0] ? 'Mais de ' + Math.floor(topo[1]) + '%' : Math.round(p) + '%';
    var liq = c(c(base - c(base * 0.11) - c(w.__lfIrsCalc(base, 'A', 'nc', 0, false, 'C').ret.valor)) * (1 + k / 6));
    var R = d.getElementById('sal-resultados'), extra = d.getElementById('sal-r-extra').innerText;
    if (R.hidden) bad.push('resultados escondidos');
    if (txt('sal-r-p') !== espP) bad.push('percentil ' + txt('sal-r-p') + ' != ' + espP);
    if (eur(txt('sal-r-med')) !== Math.round(base - dist.mediana)) bad.push('mediana ' + txt('sal-r-med'));
    if (eur(txt('sal-r-avg')) !== Math.round(base - q.media_pt)) bad.push('media ' + txt('sal-r-avg'));
    if (Math.abs(eur(txt('sal-r-liq')) - liq) > 0.011) bad.push('liquido ' + txt('sal-r-liq') + ' != ' + liq);
    if (liq < 0 || liq > o.sal) bad.push('liquido fora dos limites');
    if (o.conc) { var vc = q.concelhos.filter(function (z) { return z[0] === o.conc; })[0][1]; if (extra.indexOf(o.conc) < 0 || extra.indexOf(e0(vc)) < 0) bad.push('concelho ' + o.conc); }
    var quem = o.sexo === 'm' ? 'das mulheres' : o.sexo === 'h' ? 'dos homens' : '';
    if (o.idade !== '') { var vi = q.idade[+o.idade]; if (extra.indexOf('Salário médio ' + (quem ? quem + ' ' : '') + 'dos ' + vi.grupo) < 0 || extra.indexOf(e0(vi[o.sexo || 'hm'])) < 0) bad.push('idade ' + o.idade + ' sexo ' + o.sexo); }
    else if (o.sexo && (extra.indexOf('Salário médio ' + quem) < 0 || extra.indexOf(e0(q.sexo[o.sexo])) < 0)) bad.push('sexo ' + o.sexo);
    if (o.prof !== '' && (extra.indexOf('grupo profissional') < 0 || extra.indexOf(e0(q.profissoes[+o.prof][1])) < 0)) bad.push('profissao ' + o.prof);
    var nLinhas = (o.conc ? 1 : 0) + (o.idade !== '' || o.sexo ? 1 : 0) + (o.habil !== '' ? 1 : 0) + (o.prof !== '' ? 1 : 0);
    if (d.querySelectorAll('#sal-r-extra .lfk-kv').length !== nLinhas) bad.push('numero de linhas extra');
    if (o.habil !== '' && extra.indexOf(e0(q.habilitacoes[+o.habil][1])) < 0) bad.push('habilitacoes ' + o.habil);
    if (nLinhas === 0 && extra.trim() !== '') bad.push('linhas extra a mais');
    if (/NaN|undefined|null|Infinity/.test(R.innerText)) bad.push('texto partido');
    if (bad.length) erros.push(JSON.stringify(o) + ' => ' + bad.join('; '));
  }

  /* entradas invalidas: mostram erro no campo e nao mudam os resultados */
  var invalidos = ['', '0', 'abc', '1.000.001'], antes = txt('sal-r-p') + '|' + txt('sal-r-liq') + '|' + txt('sal-r-med');
  for (var j = 0; j < invalidos.length; j++) {
    set('sal-salario', invalidos[j]); d.getElementById('sal-calcular').click();
    await new Promise(function (r3) { setTimeout(r3, 30); });
    n++;
    if (txt('sal-r-p') + '|' + txt('sal-r-liq') + '|' + txt('sal-r-med') !== antes) erros.push('invalido "' + invalidos[j] + '" mudou os resultados');
  }
  f.remove();
  return { testes: n, erros: erros.length, exemplos: erros.slice(0, 10) };
}
