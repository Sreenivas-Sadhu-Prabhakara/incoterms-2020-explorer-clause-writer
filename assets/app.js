/* Incoterms 2020 explorer — DOM wiring. All logic lives in incoterms.js. No network. */
(function () {
  "use strict";
  var I = window.Incoterms;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var DEFAULTS = { loadOrigin: "50", preCarriage: "300", exportClearance: "150", originThc: "200", loadVessel: "100",
    freight: "1800", destThc: "250", importClearance: "2000", onCarriage: "400", unloadDest: "80" };
  var COST_KEYS = I.LINES.filter(function (l) { return l.key !== "insurance"; });
  var SHORT_STOP = ["seller's premises", "export terminal", "on board", "destination port", "named destination"];
  var PARTY = { S: "Seller", B: "Buyer" };

  var state = { code: "FOB" };

  function opts() {
    return { handover: $("handover").value, mode: $("mode").value, destIncluded: $("destIncluded").checked };
  }

  /* ---- rule picker ---- */
  var ruleBtns = [];
  I.RULES.forEach(function (r) {
    var b = el("button", null, r.code);
    b.type = "button";
    b.title = r.name;
    b.setAttribute("aria-label", r.code + " — " + r.name);
    b.addEventListener("click", function () { state.code = r.code; resetCargo(); render(); });
    document.querySelector('.rules[data-group="' + (r.seaOnly ? "sea" : "any") + '"]').appendChild(b);
    ruleBtns.push(b);
  });

  /* ---- route diagram ---- */
  var stopsEl = $("stops");
  I.STOPS.forEach(function (s, i) {
    var li = el("li", "stop");
    li.appendChild(el("span", "dot"));
    li.appendChild(el("span", "lbl", s));
    li.style.left = (i * 25) + "%";
    stopsEl.appendChild(li);
  });
  var cargo = $("cargo"), timer = null;

  function resetCargo() {
    if (timer) { clearTimeout(timer); timer = null; }
    cargo.style.left = "0%";
    cargo.className = "cargo";
    $("play").disabled = false;
  }

  function captionAt(i, q) {
    var risk = i < q.riskStop ? "risk stays with the seller" : (i === q.riskStop ? "risk passes to the buyer here" : "risk is the buyer's");
    var cost = i < q.costStop ? "seller still paying" : (i === q.costStop ? "seller's paid costs end here" : "buyer paying");
    return I.STOPS[i] + " — " + risk + "; " + cost + ".";
  }

  function play() {
    var q = current();
    resetCargo();
    $("play").disabled = true;
    var i = 0;
    (function step() {
      cargo.style.left = (i * 25) + "%";
      cargo.className = "cargo" + (i >= q.riskStop ? " buyer" : "");
      $("caption").textContent = captionAt(i, q);
      i++;
      if (i < I.STOPS.length) timer = setTimeout(step, 1100);
      else { timer = null; $("play").disabled = false; }
    })();
  }
  $("play").addEventListener("click", play);

  /* ---- cost inputs ---- */
  var costGrid = $("cost-inputs");
  COST_KEYS.forEach(function (l) {
    var f = el("div", "field");
    var lab = el("label", null, l.label);
    lab.htmlFor = "c-" + l.key;
    var wrap = el("div", "inp");
    var inp = el("input");
    inp.type = "text";
    inp.id = "c-" + l.key;
    inp.inputMode = "decimal";
    inp.value = DEFAULTS[l.key];
    wrap.appendChild(inp);
    f.appendChild(lab);
    f.appendChild(wrap);
    costGrid.appendChild(f);
  });

  function flag(n, bad) { if (bad) n.setAttribute("aria-invalid", "true"); else n.removeAttribute("aria-invalid"); }

  function readMoney(id, required) {
    var n = $(id), v = n.value.trim();
    var x = v === "" && !required ? 0 : I.parseDecimal(v, 2);
    flag(n, isNaN(x));
    if (isNaN(x)) throw new Error("Enter a plain amount with up to 2 decimals.");
    return x;
  }

  function readCosts() {
    var c = { exw: readMoney("exw", true) };
    COST_KEYS.forEach(function (l) { c[l.key] = readMoney("c-" + l.key, false); });
    var rate = $("insRate").value.trim() === "" ? 0 : I.parseDecimal($("insRate").value, 4);
    var cov = I.parseDecimal($("coverage").value, 0);
    flag($("insRate"), isNaN(rate) || rate > I.MAX_RATE_PPM);
    flag($("coverage"), isNaN(cov) || cov > 200);
    if (isNaN(rate) || rate > I.MAX_RATE_PPM) throw new Error("Insurance rate: a percentage from 0 to 10, up to 4 decimals.");
    if (isNaN(cov) || cov > 200) throw new Error("Insured value: a whole percentage from 0 to 200.");
    c.insuranceRatePpm = rate;
    c.coveragePct = cov;
    return c;
  }

  function fmt(minor) {
    var cur = $("currency").value;
    var loc = cur === "INR" ? "en-IN" : cur === "PHP" ? "en-PH" : "en";
    return new Intl.NumberFormat(loc, { style: "currency", currency: cur }).format(minor / 100);
  }

  var lastQuote = null;
  function current() {
    // Route captions need stops even when the price inputs are mid-edit.
    return lastQuote && lastQuote.code === state.code ? lastQuote
      : { riskStop: I.riskStop(state.code, opts()), costStop: I.costStop(state.code, opts()) };
  }

  /* ---- matrix ---- */
  function cellText(p) { return p.party + (p.optional ? " opt" : "") + (p.conditional ? " †" : ""); }

  function renderMatrix() {
    var o = opts(), t = $("matrix");
    t.textContent = "";
    var thead = el("thead"), hr = el("tr");
    hr.appendChild(el("th", null, "Cost / duty"));
    I.RULES.forEach(function (r) {
      var th = el("th", r.code === state.code ? "sel" : null, r.code);
      th.title = r.name;
      th.scope = "col";
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    t.appendChild(thead);
    var tb = el("tbody");
    var riskRow = el("tr", "riskrow");
    riskRow.appendChild(el("th", null, "Risk passes at"));
    I.RULES.forEach(function (r) {
      riskRow.appendChild(el("td", r.code === state.code ? "sel" : null, SHORT_STOP[I.riskStop(r.code, o)]));
    });
    tb.appendChild(riskRow);
    I.LINES.forEach(function (l) {
      var tr = el("tr");
      var th = el("th", null, l.label);
      th.scope = "row";
      tr.appendChild(th);
      I.RULES.forEach(function (r) {
        var p = I.payer(r.code, l.key, o);
        tr.appendChild(el("td", "p" + p.party.toLowerCase() + (p.optional ? " opt" : "") + (r.code === state.code ? " sel" : ""), cellText(p)));
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
  }

  /* ---- price ---- */
  function renderPrice() {
    var o = opts(), costs;
    try { costs = readCosts(); $("cost-err").textContent = ""; }
    catch (e) { $("cost-err").textContent = e.message; lastQuote = null; return; }
    var all = I.quoteAll(costs, o), q = null;
    all.forEach(function (x) { if (x.code === state.code) q = x; });
    lastQuote = q;

    $("price-k").textContent = "Quote " + q.code + " " + ($("place").value.trim() || "[named place]");
    $("price-main").textContent = fmt(q.price);
    $("price-sub").textContent = "Buyer pays " + fmt(q.buyerExtra) + " more · landed " + fmt(q.landed);

    var b = $("build");
    b.textContent = "";
    var tb = el("tbody");
    function row(label, amt, cls, who) {
      var tr = el("tr", cls);
      tr.appendChild(el("td", null, label));
      tr.appendChild(el("td", "who", who || ""));
      tr.appendChild(el("td", "num", amt));
      tb.appendChild(tr);
    }
    row("Ex-works price", fmt(costs.exw), null, "S");
    q.lines.forEach(function (l) {
      if (l.party !== "S" || (l.amount === 0 && l.key !== "insurance")) return;
      row(l.label + (l.optional ? " (advisable)" : ""), fmt(l.amount), null, "S");
    });
    row("Your " + q.code + " price", fmt(q.price), "total");
    q.lines.forEach(function (l) {
      if (l.party === "B" && l.amount > 0) row(l.label + (l.optional ? " (optional)" : ""), fmt(l.amount), "sub", "B");
    });
    row("Buyer's landed cost", fmt(q.landed), "total");
    b.appendChild(tb);

    var c = $("compare");
    c.textContent = "";
    var th = el("thead"), hr = el("tr");
    ["Rule", "You quote", "Buyer pays on top", "Landed cost", ""].forEach(function (h, i) {
      hr.appendChild(el("th", i > 0 && i < 4 ? "num" : null, h));
    });
    th.appendChild(hr);
    c.appendChild(th);
    var cb = el("tbody");
    all.forEach(function (x) {
      var tr = el("tr", x.code === state.code ? "sel" : null);
      tr.appendChild(el("td", null, x.code + " · " + x.name));
      tr.appendChild(el("td", "num", fmt(x.price)));
      tr.appendChild(el("td", "num", fmt(x.buyerExtra)));
      tr.appendChild(el("td", "num", fmt(x.landed)));
      tr.appendChild(el("td", "flag", x.applicable ? "" : "sea only"));
      cb.appendChild(tr);
    });
    c.appendChild(cb);
  }

  /* ---- clause ---- */
  function renderClause() {
    var r = I.rule(state.code), o = opts();
    var cov = I.parseDecimal($("coverage").value, 0);
    var input = {
      code: r.code, namedPlace: $("place").value, shipmentPlace: $("shipPlace").value, shipmentDate: $("date").value,
      handover: o.handover, destIncluded: o.destIncluded, onBoardBL: $("onBoardBL").checked,
      insuranceClauses: $("insClauses").value, coveragePct: isNaN(cov) ? 110 : cov, currency: $("currency").value,
      mode: o.mode, containerised: $("containerised").checked
    };
    $("place-label").textContent = "Named " + r.place;
    $("clause").value = I.buildClause(input);
    var ul = $("warns");
    ul.textContent = "";
    I.warnings(input).forEach(function (w) { ul.appendChild(el("li", w.level, w.text)); });
    $("copied").textContent = "";
  }

  /* Example place that fits the rule, until the user types their own. */
  function examplePlace(r, o) {
    if (r.code === "EXW" || (r.code === "FCA" && o.handover === "premises")) return "Seller's factory, Peenya Industrial Area, Bengaluru, India";
    if (r.group === "F") return "Nhava Sheva (JNPT), India";
    if (r.code === "CFR" || r.code === "CIF") return "Port of Manila, Philippines";
    return "Buyer's warehouse, Calamba, Laguna, Philippines";
  }
  $("place").addEventListener("input", function () { $("place").dataset.touched = "1"; });

  function render() {
    var r = I.rule(state.code), o = opts();
    if (!$("place").dataset.touched) $("place").value = examplePlace(r, o);
    ruleBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.textContent === r.code ? "true" : "false"); });
    $("rule-name").textContent = r.code + " — " + r.name + (r.seaOnly ? " (sea and inland waterway only)" : " (any mode)");
    var usesHandover = r.code === "FCA" || r.code === "CPT" || r.code === "CIP";
    $("handover-field").hidden = !usesHandover;
    $("clauses-field").hidden = !(r.code === "CIF" || r.code === "CIP");
    $("bl-field").hidden = r.code !== "FCA";

    var rs = I.riskStop(r.code, o), cs = I.costStop(r.code, o);
    $("cost-fill").style.width = (cs * 25) + "%";
    $("risk-fill").style.width = (rs * 25) + "%";
    $("cost-pin").style.left = (cs * 25) + "%";
    $("risk-pin").style.left = (rs * 25) + "%";
    $("risk-text").textContent = I.deliveryText(r.code, o);
    $("cost-text").textContent = I.STOPS[cs] + (r.group === "C" ? " — further than the risk point." : ".");
    if (!timer) $("caption").textContent = "Press play to follow the cargo from the seller to the buyer.";

    renderMatrix();
    renderPrice();
    renderClause();
  }

  ["mode", "handover", "destIncluded", "containerised", "currency"].forEach(function (id) {
    $(id).addEventListener("change", function () { resetCargo(); render(); });
  });
  document.querySelectorAll("#exw, #insRate, #coverage, #cost-inputs input, #place").forEach(function (n) {
    n.addEventListener("input", function () { renderPrice(); renderClause(); });
  });
  ["shipPlace", "date", "insClauses", "onBoardBL"].forEach(function (id) {
    $(id).addEventListener(id === "insClauses" || id === "onBoardBL" ? "change" : "input", renderClause);
  });

  $("copy").addEventListener("click", function () {
    var text = $("clause").value;
    function done(ok) { $("copied").textContent = ok ? "Copied." : "Select the text and copy it."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { $("clause").select(); done(false); });
    } else { $("clause").select(); done(false); }
  });
  $("print").addEventListener("click", function () { window.print(); });

  render();
})();
