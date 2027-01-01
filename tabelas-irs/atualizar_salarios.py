#!/usr/bin/env python3
"""Mantém data/salarios.json, os dados da página /salario-medio-portugal, atualizado sem intervenção.

Fontes oficiais:
1. INE, Remuneração bruta mensal média por trabalhador (Declaração Mensal de Remunerações da Segurança
   Social e Caixa Geral de Aposentações): indicadores 0011131 (trimestral, por componente, setor
   institucional e dimensão da empresa) e 0011136 (anual, por componente, setor institucional e atividade).
2. INE / MTSSS, Quadros de Pessoal (ganho médio mensal dos trabalhadores por conta de outrem a tempo
   completo): indicadores 0012656 (concelho), 0012653 (habilitações), 0012655 (profissão) e 0014412
   (sexo e idade).
3. DGCP/MTSSS, séries cronológicas dos Quadros de Pessoal (ficheiro Excel): mediana, decis, escalões de
   ganho, distritos e mediana por habilitações, do Continente.
4. Eurostat: salário mínimo mensal (earn_mw_cur) e salário médio anual a tempo completo (nama_10_fte).
5. INE, taxa de variação média anual do IPC (a partir do repositório lf-ipc-data, que a lê do BPstat).

Os dados dos Quadros de Pessoal vêm de duas publicações com datas diferentes: o INE atualiza os concelhos
por volta de março e a DGCP publica a série com a mediana e os decis em maio. Para a página nunca
misturar anos, as duas leituras usam o ano mais recente que já existe nas duas fontes.

Se uma leitura falhar ou os valores não passarem as verificações, ficam os dados anteriores e o
workflow termina com erro e abre um aviso (issue) no repositório.

Dependência: openpyxl (pip install openpyxl), para ler o Excel da DGCP.
"""
import io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import date

RAIZ = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(RAIZ, "data", "salarios.json")
UA = {"User-Agent": "Mozilla/5.0 (compatible; LF-salarios/1.0; +https://www.literaciafinanceira.pt)"}
INE = "https://www.ine.pt/ine/json_indicador/"
DGCP = "https://www.dgcp.mtsss.gov.pt/documents/10182/10928/"
DGCP_PRIMEIRO_ANO = 2024  # edição seriesqp_2014_2024.xlsx, a primeira usada por esta página
DGCP_ESPERA_DIAS = 150  # a DGCP costuma publicar a série menos de dois meses depois de o INE atualizar os concelhos
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
IPC = "https://raw.githubusercontent.com/franklinsilvapt-arch/lf-ipc-data/main/data/ipc-anual.json"
UE27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT",
        "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"]
TRIMESTRES = {"Março": "1.º trimestre", "Junho": "2.º trimestre", "Setembro": "3.º trimestre", "Dezembro": "4.º trimestre"}


def get(url, tentativas=6, espera=20):
    """GET com novas tentativas: a API do INE responde 429 quando recebe pedidos seguidos."""
    erro = None
    for i in range(tentativas):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            erro = e
            if e.code not in (429, 500, 502, 503, 504):
                raise
        except (urllib.error.URLError, TimeoutError) as e:
            erro = e
        time.sleep(espera * (i + 1))
    raise RuntimeError("Sem resposta de %s: %s" % (url, erro))


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def inteiro(v):
    x = num(v)
    return None if x is None else int(round(x))


# ---------- INE ----------
def ine_meta(cod):
    m = json.loads(get(INE + "pindicaMeta.jsp?varcd=%s&lang=PT" % cod))[0]
    periodos = []
    for grupo in m["Dimensoes"]["Categoria_Dim"]:
        for itens in grupo.values():
            c = itens[0]
            if str(c["dim_num"]) == "1":
                periodos.append((str(c["categ_ord"]), c["categ_cod"], c["categ_dsg"]))
    periodos.sort()
    time.sleep(3)
    return {"periodos": [(p[1], p[2]) for p in periodos], "atualizado": m.get("DataUltimaAtualizacao"), "nome": m.get("IndicadorNome")}


def ine_dados(cod, **dims):
    q = "".join("&%s=%s" % (k, urllib.parse.quote(str(v), safe=",")) for k, v in dims.items())
    d = json.loads(get(INE + "pindica.jsp?op=2&lang=PT&varcd=%s%s" % (cod, q)))[0]
    if not d.get("Dados"):
        raise RuntimeError("Indicador %s sem dados (%s)" % (cod, dims))
    periodo = list(d["Dados"].keys())[0]
    time.sleep(3)
    return periodo, d["Dados"][periodo]


def componentes(linhas, setor, extra=None):
    """Total, regular e base de um setor institucional (T, 1 público, 2 privado)."""
    out = {}
    for nome, cod in (("total", "T"), ("regular", "1"), ("base", "11")):
        for r in linhas:
            if r.get("dim_3") == cod and r.get("dim_4") == setor and (extra is None or r.get("dim_5") == extra):
                out[nome] = inteiro(r.get("valor"))
    return out


def ler_trimestre(ano_quadros):
    meta = ine_meta("0011131")
    cod, rotulo = meta["periodos"][-1]
    _, linhas = ine_dados("0011131", Dim1=cod)
    mes, ano = rotulo.split(" de ")
    t = {"periodo": rotulo, "trimestre": "%s de %s" % (TRIMESTRES.get(mes, mes), ano), "ano": int(ano),
         "ine_atualizado": meta["atualizado"]}
    t.update(componentes(linhas, "T", "T"))
    t["publico"] = componentes(linhas, "1", "T")
    t["privado"] = componentes(linhas, "2", "T")
    dim = {}
    for r in linhas:
        if r.get("dim_3") == "T" and r.get("dim_4") == "T" and r.get("dim_5") != "T" and num(r.get("valor")):
            dim[int(r["dim_5"])] = [r["dim_5_t"], inteiro(r["valor"])]
    t["dimensao"] = [dim[k] for k in sorted(dim)]
    # Mesmo trimestre do ano anterior, para a variação homóloga
    ant = [p for p in meta["periodos"] if p[1] == "%s de %d" % (mes, int(ano) - 1)]
    if ant:
        _, l0 = ine_dados("0011131", Dim1=ant[0][0], Dim5="T")
        a = componentes(l0, "T", "T")
        t["homologo"] = a
        for k in ("total", "regular", "base"):
            if a.get(k):
                t["var_" + k] = round((t[k] / a[k] - 1) * 100, 1)
    # Mesmo trimestre do ano dos Quadros de Pessoal: quanto subiram os salários desde os dados da distribuição
    ref = [p for p in meta["periodos"] if p[1] == "%s de %d" % (mes, ano_quadros)]
    if ref and ano_quadros < int(ano):
        _, l1 = ine_dados("0011131", Dim1=ref[0][0], Dim5="T")
        r = componentes(l1, "T", "T")
        r["trimestre"] = "%s de %d" % (TRIMESTRES.get(mes, mes), ano_quadros)
        t["ref_quadros"] = r
    assert 1000 < t["base"] < t["regular"] < t["total"] < 5000, t
    assert len(t["dimensao"]) >= 6, t["dimensao"]
    return t


def ler_anual():
    meta = ine_meta("0011136")
    serie = {}
    for cod, rotulo in meta["periodos"]:
        _, linhas = ine_dados("0011136", Dim1=cod, Dim3="T,1,11", Dim5="TOT")
        s = componentes(linhas, "T")
        s["publico"] = componentes(linhas, "1").get("total")
        s["privado"] = componentes(linhas, "2").get("total")
        serie[rotulo] = s
    ano = meta["periodos"][-1][1]
    _, linhas = ine_dados("0011136", Dim1=meta["periodos"][-1][0], Dim3="T")
    setores = {}
    for r in linhas:
        c = r.get("dim_5")
        if c and c != "TOT" and num(r.get("valor")):
            setores.setdefault(c, {"cod": c, "nome": r.get("dim_5_t")})[{"T": "total", "1": "publico", "2": "privado"}[r["dim_4"]]] = inteiro(r["valor"])
    lista = sorted([s for s in setores.values() if s.get("total")], key=lambda s: -s["total"])
    assert len(serie) >= 12 and len(lista) >= 18, (len(serie), len(lista))
    assert 1000 < serie[ano]["total"] < 5000
    return {"ano": int(ano), "ine_atualizado": meta["atualizado"], "serie": serie, "setores": lista}


def ano_quadros_ine():
    """Ano mais recente dos Quadros de Pessoal no INE e data em que o indicador foi atualizado."""
    meta = ine_meta("0012656")
    return int(meta["periodos"][-1][1]), meta["atualizado"]


def ler_quadros_ine(ano=None):
    """Lê os Quadros de Pessoal no INE. Com `ano`, lê esse ano em vez do mais recente."""
    meta = ine_meta("0012656")
    cod, rotulo_ano = meta["periodos"][-1]
    if ano is not None:
        do_ano = [p for p in meta["periodos"] if str(p[1]).strip() == str(ano)]
        if not do_ano:
            raise RuntimeError("O INE não tem os Quadros de Pessoal de %s" % ano)
        cod, rotulo_ano = do_ano[0]
    ano = rotulo_ano
    _, geo = ine_dados("0012656", Dim1=cod)
    concelhos, pt, cont = [], None, None
    for r in geo:
        v = num(r.get("valor"))
        if r["geocod"] == "PT":
            pt = v
        elif r["geocod"] == "1":
            cont = v
        elif len(r["geocod"]) == 7 and v:
            concelhos.append([r["geodsg"], v])
    concelhos.sort(key=lambda c: (-c[1], c[0]))
    assert len(concelhos) == 308, len(concelhos)
    assert pt and 800 < pt < 5000

    def por(codigo, **dims):
        _, linhas = ine_dados(codigo, Dim1=cod, **dims)
        return linhas

    habil = [[r["dim_3_t"], num(r["valor"])] for r in sorted(por("0012653", Dim2="PT"), key=lambda r: int(r["dim_3"]) if r["dim_3"].isdigit() else 0) if r["dim_3"] != "T" and num(r.get("valor"))]
    prof = [[r["dim_3_t"], num(r["valor"])] for r in sorted(por("0012655", Dim2="PT"), key=lambda r: int(r["dim_3"]) if r["dim_3"].isdigit() else 0) if r["dim_3"] != "T" and num(r.get("valor"))]
    idade, sexo = {}, {}
    for r in por("0014412", Dim2="PT"):
        v = num(r.get("valor"))
        chave = {"T": "hm", "1": "h", "2": "m"}[r["dim_3"]]
        if r["dim_4"] == "T":
            sexo[chave] = v
        elif r["dim_4"] not in ("0", "1") and v:  # sem "Desconhecido" nem "Menos de 18 anos" (muito poucos trabalhadores)
            idade.setdefault(int(r["dim_4"]), {"grupo": r["dim_4_t"].replace(" - ", "-")})[chave] = v
    idade = [idade[k] for k in sorted(idade)]
    assert len(habil) >= 8 and len(prof) == 9 and len(idade) == 6 and sexo.get("h") and sexo.get("m"), (len(habil), len(prof), len(idade))
    return {"ano": int(ano), "ine_atualizado": meta["atualizado"], "media_pt": pt, "media_continente": cont, "concelhos": concelhos,
            "habilitacoes": habil, "profissoes": prof, "idade": idade, "sexo": sexo}


# ---------- DGCP/MTSSS: séries cronológicas dos Quadros de Pessoal ----------
def abrir_dgcp(ano_max):
    """Abre a edição mais recente da série, até ao ano `ano_max`.

    O nome do ficheiro segue o padrão seriesqp_AAAA_AAAA.xlsx e cada edição cobre onze anos
    (2013_2023, 2014_2024, 2015_2025...). Por segurança tenta também séries um ano mais longas ou mais curtas."""
    import openpyxl
    candidatos = []
    for fim in range(ano_max, DGCP_PRIMEIRO_ANO - 1, -1):
        for inicio in (fim - 10, fim - 11, fim - 9):
            candidatos.append("seriesqp_%d_%d.xlsx" % (inicio, fim))
    for nome in candidatos:
        try:
            bruto = get(DGCP + nome, tentativas=2, espera=5)
            if bruto[:2] != b"PK":
                continue
            return nome, openpyxl.load_workbook(io.BytesIO(bruto), read_only=True, data_only=True)
        except Exception as e:  # a edição desse ano ainda não existe
            print("DGCP: %s não disponível (%s)" % (nome, e))
    raise RuntimeError("Ficheiro da DGCP não encontrado")


def folha(wb, nome):
    ws = [w for w in wb.worksheets if w.title.strip() == nome][0]
    return [[c for c in linha] for linha in ws.iter_rows(values_only=True)]


def ultima_coluna(linhas):
    """Devolve (índice da coluna do ano mais recente, ano)."""
    for l in linhas:
        anos = [(i, int(float(v))) for i, v in enumerate(l) if re.fullmatch(r"20\d\d(\.0)?", str(v).strip())]
        if len(anos) >= 5:
            return max(anos, key=lambda a: a[1])
    raise RuntimeError("Linha dos anos não encontrada")


def rotulo(l):
    return str(l[0]).strip() if l and l[0] is not None else ""


def ler_dgcp(ano_max):
    nome, wb = abrir_dgcp(ano_max)
    q33 = folha(wb, "q33")
    col, ano = ultima_coluna(q33)
    out = {"ano": ano, "ficheiro": nome, "url": DGCP + nome}
    bloco, decis, medias = None, [], []
    for l in q33:
        r = rotulo(l)
        v = num(l[col]) if len(l) > col else None
        if r.startswith("Trabalhadores por conta de outrem"):
            out["trabalhadores"] = inteiro(v)
        elif r.startswith("Ganho mensal mediano"):
            out["mediana"] = round(v, 2)
        elif r.startswith("Ganho mensal - decis"):
            bloco = decis
        elif r.startswith("Ganho mensal - média por decil"):
            bloco = medias
        elif r.startswith("Limiar de baixos"):
            bloco = None
        elif bloco is not None and "decil" in r and v:
            bloco.append(round(v, 2))
    assert len(decis) == 9 and len(medias) == 10 and decis == sorted(decis), (decis, medias)
    assert abs(decis[4] - out["mediana"]) < 0.5, (decis[4], out["mediana"])
    out["decis"], out["media_por_decil"] = decis, medias

    # Escalões de ganho: percentagem acumulada de trabalhadores até cada limite
    q32 = folha(wb, "q32")
    col2, ano2 = ultima_coluna(q32)
    assert ano2 == ano
    contagens, nota = [], ""
    for l in q32:
        r = rotulo(l)
        if r == "percentagem":
            break
        if r.startswith("Nota"):
            nota = r
        v = num(l[col2]) if len(l) > col2 else None
        if v and r and r != "Total" and not r.isdigit() and len(contagens) < 8 and ("RMMG" in r or "€" in r or "Euros" in r):
            contagens.append((re.sub(r"\s+", " ", r), int(v)))
    for l in q32:
        if rotulo(l).startswith("Nota"):
            nota = rotulo(l)
    esperado = ["< RMMG", "= RMMG", ">RMMG e <= 999,99 €", "1 000,00 - 1 499,99 €", "1 500,00 - 2 499,99 €", "2 500,00 - 3 749,99 €",
                "3 750,00 - 4 999,99 €", "5 000,00 e + Euros"]
    assert [c[0] for c in contagens] == esperado, [c[0] for c in contagens]
    total = sum(c[1] for c in contagens)
    assert abs(total - out["trabalhadores"]) <= 1, (total, out["trabalhadores"])
    m = re.search(r"%d\s*=\s*([\d ]+,\d\d)\s*euros" % ano, nota)
    rmmg = float(m.group(1).replace(" ", "").replace(",", "."))
    limites, acum, soma = [rmmg, 1000, 1500, 2500, 3750, 5000], [], 0
    out["abaixo_rmmg"] = round(contagens[0][1] / total * 100, 4)
    soma = contagens[0][1] + contagens[1][1]
    acum.append(round(soma / total * 100, 4))
    for c in contagens[2:7]:
        soma += c[1]
        acum.append(round(soma / total * 100, 4))
    out["rmmg"], out["escaloes"] = rmmg, [[limites[i], acum[i]] for i in range(6)]
    assert acum == sorted(acum) and 90 < acum[-1] < 100, acum

    q36 = folha(wb, "q36")
    col3, _ = ultima_coluna(q36)
    distritos, dentro = [], False
    for l in q36:
        r = rotulo(l)
        if r == "Total":
            dentro = True
            out["media_continente"] = round(num(l[col3]), 2)
        elif r.startswith("Fonte"):
            dentro = False
        elif dentro and r and num(l[col3]):
            distritos.append([r, round(num(l[col3]), 2)])
    distritos.sort(key=lambda d: -d[1])
    assert len(distritos) == 18, distritos
    out["distritos"] = distritos

    # Ganho médio e mediano por nível de habilitações (blocos de cinco linhas: base média, base mediana, ganho médio, ganho mediano, trabalhadores)
    q41 = folha(wb, "q41")
    col4, _ = ultima_coluna(q41)
    linhas = [l for l in q41 if len(l) > col4 and num(l[col4]) is not None]
    habil = []
    for i, l in enumerate(linhas):
        r = rotulo(l)
        if r and not r.isdigit() and r != "Total" and not r.startswith("Ignorado") and i + 4 < len(linhas):
            habil.append([re.sub(r"\s*\(\d\)\s*$", "", r), round(num(linhas[i + 2][col4]), 2), round(num(linhas[i + 3][col4]), 2), inteiro(linhas[i + 4][col4])])
    assert len(habil) == 4 and all(h[2] < h[1] for h in habil), habil
    out["habilitacoes_mediana"] = habil
    return out


# ---------- Eurostat ----------
def eurostat(dataset, **filtros):
    q = "&".join("%s=%s" % (k, v) for k, v in filtros.items())
    j = json.loads(get(EUROSTAT + "%s?format=JSON&lang=EN&%s" % (dataset, q)))
    ids, tamanhos = j["id"], j["size"]
    geo, tempo = j["dimension"]["geo"]["category"]["index"], j["dimension"]["time"]["category"]["index"]
    ng, nt = tamanhos[ids.index("geo")], tamanhos[ids.index("time")]
    assert ids[-2:] == ["geo", "time"] and all(t == 1 for t in tamanhos[:-2]), (ids, tamanhos)
    out = {}
    for g, gi in geo.items():
        for t, ti in tempo.items():
            v = j["value"].get(str(gi * nt + ti))
            if v is not None:
                out.setdefault(t, {})[g] = v
    return out


def ler_eurostat():
    smn = eurostat("earn_mw_cur", currency="EUR", sinceTimePeriod="%d-S1" % (date.today().year - 1))
    periodo = sorted(p for p in smn if len([g for g in smn[p] if g in UE27]) >= 20)[-1]
    paises = sorted([[g, inteiro(v)] for g, v in smn[periodo].items() if g in UE27], key=lambda p: -p[1])
    assert any(p[0] == "PT" for p in paises) and 20 <= len(paises) <= 27, paises
    out = {"salario_minimo": {"periodo": periodo, "paises": paises}}
    try:
        fte = eurostat("nama_10_fte", unit="EUR", sinceTimePeriod=str(date.today().year - 4))
        ano = sorted(p for p in fte if "PT" in fte[p] and len([g for g in fte[p] if g in UE27]) >= 24)[-1]
        lista = sorted([[g, inteiro(v)] for g, v in fte[ano].items() if g in UE27], key=lambda p: -p[1])
        out["salario_anual"] = {"ano": int(ano), "ue27": inteiro(fte[ano].get("EU27_2020")), "paises": lista}
        assert 10000 < dict(lista)["PT"] < 80000
    except Exception as e:  # dado complementar: se falhar, a página fica sem esta tabela
        print("Eurostat nama_10_fte falhou: %s" % e)
    return out


def ler_ipc():
    d = json.loads(get(IPC))
    return {"fonte": d.get("fonte"), "dados": {a: v for a, v in d["dados"].items() if int(a) >= 2014}}


def main():
    anterior = {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            anterior = json.load(f)
    # Quadros de Pessoal: o ano mais recente que existe no INE e na DGCP ao mesmo tempo
    ano_ine, ine_data = ano_quadros_ine()
    distribuicao = ler_dgcp(ano_ine)
    ano = min(ano_ine, distribuicao["ano"])
    if distribuicao["ano"] != ano:
        raise RuntimeError("A DGCP devolveu %s e o INE só tem %s" % (distribuicao["ano"], ano_ine))
    quadros = ler_quadros_ine(ano)
    assert quadros["ano"] == distribuicao["ano"], (quadros["ano"], distribuicao["ano"])
    novo = {
        "trimestre": ler_trimestre(quadros["ano"]),
        "anual": ler_anual(),
        "quadros": quadros,
        "distribuicao": distribuicao,
        "europa": ler_eurostat(),
        "ipc": ler_ipc(),
    }
    # A média do Continente tem de bater certo entre o INE e a DGCP
    if quadros.get("media_continente"):
        assert abs(distribuicao["media_continente"] - quadros["media_continente"]) < 1, "Média do Continente diferente no INE e na DGCP"
    # A página só fica sem uma tabela quando o Eurostat falha: nesse caso mantém a tabela anterior
    if "salario_anual" not in novo["europa"] and anterior.get("europa", {}).get("salario_anual"):
        novo["europa"]["salario_anual"] = anterior["europa"]["salario_anual"]
    # Nunca andar para trás: um período mais antigo do que o já gravado é sinal de leitura errada
    if anterior:
        assert quadros["ano"] >= anterior["quadros"]["ano"], "Quadros de Pessoal mais antigos do que os gravados"
        assert novo["anual"]["ano"] >= anterior["anual"]["ano"], "Ano do INE mais antigo do que o gravado"
        assert (novo["trimestre"]["ano"], novo["trimestre"]["trimestre"]) >= (anterior["trimestre"]["ano"], anterior["trimestre"]["trimestre"]), "Trimestre mais antigo do que o gravado"
        assert novo["europa"]["salario_minimo"]["periodo"] >= anterior["europa"]["salario_minimo"]["periodo"], "Salário mínimo do Eurostat mais antigo do que o gravado"
    # Salto improvável face aos dados anteriores: mais vale falhar e ver à mão
    if anterior.get("trimestre", {}).get("regular"):
        assert abs(novo["trimestre"]["regular"] / anterior["trimestre"]["regular"] - 1) < 0.15, "Variação improvável na remuneração regular"
    if {k: v for k, v in anterior.items() if k != "verificado"} == novo:
        print("Sem alterações.")
    else:
        novo["verificado"] = date.today().isoformat()
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        with open(OUT, "w", encoding="utf-8") as f:
            json.dump(novo, f, ensure_ascii=False, separators=(",", ":"))
            f.write("\n")
        print("Gravado %s: %s, %s€ (regular %s€); Quadros de Pessoal %s; decis %s" % (
            OUT, novo["trimestre"]["trimestre"], novo["trimestre"]["total"], novo["trimestre"]["regular"], quadros["ano"], novo["distribuicao"]["ano"]))
    # O INE já tem um ano novo dos Quadros de Pessoal e a série da DGCP ainda não apareceu
    if ano_ine > quadros["ano"]:
        dias = (date.today() - date.fromisoformat(ine_data[:10])).days if re.fullmatch(r"\d{4}-\d\d-\d\d.*", str(ine_data)) else 0
        print("À espera da série da DGCP de %s (o INE já tem esse ano há %d dias). A página fica com %s." % (ano_ine, dias, quadros["ano"]))
        if dias > DGCP_ESPERA_DIAS:
            raise RuntimeError("A série da DGCP de %s não apareceu em %d dias: confirmar o nome do ficheiro em %s" % (ano_ine, dias, DGCP))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("ERRO: %s" % e, file=sys.stderr)
        raise
