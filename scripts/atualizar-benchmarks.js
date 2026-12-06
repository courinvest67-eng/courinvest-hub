#!/usr/bin/env node
/* v583 — Gera benchmarks.json com as séries diárias usadas no "Benchmark da sua carteira".
   Fontes públicas (só dados de mercado, nada de cliente):
     • Ibovespa e IFIX ..... B3 (sistemaswebb3-listados.b3.com.br, fechamento diário oficial)
     • S&P 500 e Nasdaq-100  Yahoo Finance (^GSPC e ^NDX, fechamento diário, em dólar)
     • CDI ................. Banco Central, SGS série 12 (taxa diária) → índice acumulado
     • Dólar ............... Banco Central, SGS série 1 (PTAX venda)
   Uso: node scripts/atualizar-benchmarks.js [saida.json] [anterior.json]
   Se uma fonte falhar, a série anterior é mantida (o Hub deixa a célula em branco se ela ficar velha). */
"use strict";
var fs = require("fs");

var ANOS = 3;
var UA = { "User-Agent": "Mozilla/5.0 (Courinvest Hub benchmarks)", "Accept": "application/json" };

function iso(d) { return d.toISOString().slice(0, 10); }
function pausa(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function getJson(url, tentativas) {
  tentativas = tentativas || 3;
  var ult;
  for (var i = 0; i < tentativas; i++) {
    try {
      var r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error("HTTP " + r.status + " " + url);
      return await r.json();
    } catch (e) { ult = e; await pausa(1500 * (i + 1)); }
  }
  throw ult;
}
function numBr(s) {
  if (s == null) return NaN;
  return parseFloat(String(s).replace(/\./g, "").replace(",", "."));
}

async function b3Indice(indice) {
  var hoje = new Date();
  var pts = [];
  for (var y = hoje.getUTCFullYear() - ANOS + 1; y <= hoje.getUTCFullYear(); y++) {
    var p = Buffer.from(JSON.stringify({ index: indice, language: "pt-br", year: String(y) })).toString("base64");
    var j = await getJson("https://sistemaswebb3-listados.b3.com.br/indexStatisticsProxy/IndexCall/GetPortfolioDay/" + p);
    (j.results || []).forEach(function (row) {
      for (var m = 1; m <= 12; m++) {
        var v = numBr(row["rateValue" + m]);
        if (!isFinite(v) || v <= 0) continue;
        var d = y + "-" + String(m).padStart(2, "0") + "-" + String(row.day).padStart(2, "0");
        pts.push([d, Math.round(v * 100) / 100]);
      }
    });
  }
  pts.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  if (pts.length < 200) throw new Error("B3 " + indice + ": poucos pontos (" + pts.length + ")");
  return pts;
}

async function yahoo(simbolo) {
  var j = await getJson("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(simbolo) + "?range=" + ANOS + "y&interval=1d");
  var r = j && j.chart && j.chart.result && j.chart.result[0];
  if (!r) throw new Error("Yahoo " + simbolo + ": sem resultado");
  var off = (r.meta && r.meta.gmtoffset) || 0;
  var c = r.indicators.quote[0].close;
  var pts = [], visto = {};
  (r.timestamp || []).forEach(function (t, i) {
    var v = c[i];
    if (v == null || !isFinite(v)) return;
    var d = iso(new Date((t + off) * 1000));
    if (visto[d] != null) pts[visto[d]][1] = Math.round(v * 100) / 100;
    else { visto[d] = pts.length; pts.push([d, Math.round(v * 100) / 100]); }
  });
  if (pts.length < 200) throw new Error("Yahoo " + simbolo + ": poucos pontos");
  return pts;
}

function bcbData(d) { return String(d.getUTCDate()).padStart(2, "0") + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + d.getUTCFullYear(); }
async function bcb(serie) {
  var hoje = new Date();
  var ini = new Date(Date.UTC(hoje.getUTCFullYear() - ANOS + 1, 0, 1));
  var j = await getJson("https://api.bcb.gov.br/dados/serie/bcdata.sgs." + serie + "/dados?formato=json&dataInicial=" + bcbData(ini) + "&dataFinal=" + bcbData(hoje));
  var pts = [];
  (j || []).forEach(function (x) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(x.data);
    var v = parseFloat(String(x.valor).replace(",", "."));
    if (m && isFinite(v)) pts.push([m[3] + "-" + m[2] + "-" + m[1], v]);
  });
  if (pts.length < 200) throw new Error("BCB " + serie + ": poucos pontos");
  return pts;
}
async function cdiIndice() {
  var taxas = await bcb(12);
  var v = 1, pts = [];
  taxas.forEach(function (p) { v = v * (1 + p[1] / 100); pts.push([p[0], Math.round(v * 1e8) / 1e8]); });
  return pts;
}

async function main() {
  var saida = process.argv[2] || "benchmarks.json";
  var anterior = null;
  try { anterior = JSON.parse(fs.readFileSync(process.argv[3] || saida, "utf8")); } catch (e) {}
  var defs = {
    ibov: { rotulo: "Ibovespa", moeda: "BRL", fonte: "B3", f: function () { return b3Indice("IBOV"); } },
    ifix: { rotulo: "IFIX", moeda: "BRL", fonte: "B3", f: function () { return b3Indice("IFIX"); } },
    sp500: { rotulo: "S&P 500", moeda: "USD", fonte: "Yahoo Finance (^GSPC)", f: function () { return yahoo("^GSPC"); } },
    nasdaq: { rotulo: "Nasdaq-100", moeda: "USD", fonte: "Yahoo Finance (^NDX)", f: function () { return yahoo("^NDX"); } },
    usdbrl: { rotulo: "Dólar PTAX venda", moeda: "BRL", fonte: "Banco Central (SGS 1)", f: function () { return bcb(1); } },
    cdi: { rotulo: "CDI (índice acumulado)", moeda: "BRL", fonte: "Banco Central (SGS 12)", f: cdiIndice }
  };
  var out = { versao: 1, geradoEm: new Date().toISOString(), series: {} };
  var ok = 0, erros = [];
  for (var k of Object.keys(defs)) {
    var def = defs[k];
    try {
      var d = await def.f();
      out.series[k] = { rotulo: def.rotulo, moeda: def.moeda, fonte: def.fonte, d: d };
      ok++;
      console.log(k, d.length, "pontos até", d[d.length - 1][0]);
    } catch (e) {
      erros.push(k + ": " + e.message);
      if (anterior && anterior.series && anterior.series[k]) out.series[k] = anterior.series[k];
      console.error("FALHOU", k, e.message);
    }
  }
  /* CDI acumulado precisa continuar a mesma escala: se veio de novo, recomeça do 1 em ANOS anos (ok, só razões importam). */
  if (!ok) { console.error("Nenhuma fonte respondeu"); process.exit(1); }
  if (erros.length) out.avisos = erros;
  fs.writeFileSync(saida, JSON.stringify(out));
  console.log("gravado", saida, fs.statSync(saida).size, "bytes");
}
main().catch(function (e) { console.error(e); process.exit(1); });
