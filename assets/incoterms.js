/* Incoterms 2020 explorer & clause writer — pure logic. No DOM, no network.
   Loaded as a browser global (window.Incoterms) and as a CommonJS module for node --test.

   The shipment is modelled as five stops on one route:
     0 seller's premises -> 1 export terminal / alongside ship -> 2 on board at port of shipment
     -> 3 port / terminal of destination -> 4 named place of destination.
   Each rule says where RISK passes (riskStop) and where the seller's COST obligation ends (costStop);
   the eleven cost lines below are assigned to seller (S) or buyer (B) per rule.
   Money is integer minor units (cents / paise / centavos); rates are integer parts-per-million. */
(function (root) {
  "use strict";

  var S = "S", B = "B";

  var STOPS = [
    "Seller's premises",
    "Export terminal / alongside ship",
    "On board at port of shipment",
    "Port / terminal of destination",
    "Named place of destination"
  ];

  var RULES = [
    { code: "EXW", name: "Ex Works", group: "E", seaOnly: false, place: "place of delivery (usually the seller's premises)" },
    { code: "FCA", name: "Free Carrier", group: "F", seaOnly: false, place: "place of delivery" },
    { code: "CPT", name: "Carriage Paid To", group: "C", seaOnly: false, place: "place of destination" },
    { code: "CIP", name: "Carriage and Insurance Paid To", group: "C", seaOnly: false, place: "place of destination" },
    { code: "DAP", name: "Delivered at Place", group: "D", seaOnly: false, place: "place of destination" },
    { code: "DPU", name: "Delivered at Place Unloaded", group: "D", seaOnly: false, place: "place of destination" },
    { code: "DDP", name: "Delivered Duty Paid", group: "D", seaOnly: false, place: "place of destination" },
    { code: "FAS", name: "Free Alongside Ship", group: "F", seaOnly: true, place: "port of shipment" },
    { code: "FOB", name: "Free On Board", group: "F", seaOnly: true, place: "port of shipment" },
    { code: "CFR", name: "Cost and Freight", group: "C", seaOnly: true, place: "port of destination" },
    { code: "CIF", name: "Cost Insurance and Freight", group: "C", seaOnly: true, place: "port of destination" }
  ];
  var BY = {};
  RULES.forEach(function (r) { BY[r.code] = r; });

  /* Cost lines in route order. `stop` is where the line happens, for the animation captions. */
  var LINES = [
    { key: "loadOrigin", label: "Loading at seller's premises", stop: 0 },
    { key: "preCarriage", label: "Pre-carriage to export terminal / port", stop: 1 },
    { key: "exportClearance", label: "Export customs clearance & documents", stop: 1 },
    { key: "originThc", label: "Origin terminal handling (to alongside ship)", stop: 1 },
    { key: "loadVessel", label: "Loading on board the vessel", stop: 2 },
    { key: "freight", label: "Main carriage (ocean / air / road freight)", stop: 3 },
    { key: "insurance", label: "Cargo insurance for the main carriage", stop: 3 },
    { key: "destThc", label: "Destination terminal handling / unloading at port", stop: 3 },
    { key: "importClearance", label: "Import clearance, duties & import taxes", stop: 3 },
    { key: "onCarriage", label: "On-carriage to named place of destination", stop: 4 },
    { key: "unloadDest", label: "Unloading at named place of destination", stop: 4 }
  ];

  function rule(code) {
    var r = BY[String(code || "").toUpperCase()];
    if (!r) throw new Error("Unknown Incoterms 2020 rule: " + code);
    return r;
  }

  /* FCA / CPT / CIP hand over at the seller's premises or at another place (a terminal, ICD, CFS). */
  function atPremises(opts) { return !!(opts && opts.handover === "premises"); }

  function riskStop(code, opts) {
    var c = rule(code).code;
    if (c === "EXW") return 0;
    if (c === "FCA" || c === "CPT" || c === "CIP") return atPremises(opts) ? 0 : 1;
    if (c === "FAS") return 1;
    if (c === "FOB" || c === "CFR" || c === "CIF") return 2;
    return 4; // DAP, DPU, DDP
  }

  function costStop(code, opts) {
    var c = rule(code).code;
    if (c === "EXW") return 0;
    if (c === "FCA") return atPremises(opts) ? 0 : 1;
    if (c === "FAS") return 1;
    if (c === "FOB") return 2;
    if (c === "CFR" || c === "CIF") return 3;
    return 4; // CPT, CIP, DAP, DPU, DDP
  }

  /* Exact point of delivery, in words (risk passes here). */
  function deliveryText(code, opts) {
    switch (rule(code).code) {
      case "EXW": return "Goods placed at the buyer's disposal at the named place, not loaded on any collecting vehicle.";
      case "FCA": return atPremises(opts)
        ? "Goods loaded on the means of transport provided by the buyer at the seller's premises."
        : "Goods on the seller's means of transport, ready for unloading, at the disposal of the buyer's carrier at the named place.";
      case "CPT": case "CIP": return atPremises(opts)
        ? "Goods handed over to the seller's (first) carrier at the seller's premises — even though the seller pays carriage onward."
        : "Goods handed over to the seller's (first) carrier at the agreed terminal — even though the seller pays carriage onward.";
      case "FAS": return "Goods placed alongside the vessel nominated by the buyer at the named port of shipment.";
      case "FOB": return "Goods placed on board the vessel nominated by the buyer at the named port of shipment.";
      case "CFR": case "CIF": return "Goods placed on board the vessel at the port of shipment — even though the seller pays freight to the destination port.";
      case "DAP": case "DDP": return "Goods at the buyer's disposal on the arriving means of transport, ready for unloading, at the named place of destination.";
      default: return "Goods unloaded from the arriving means of transport and placed at the buyer's disposal at the named place of destination."; // DPU
    }
  }

  /* Who pays a cost line under a rule. Returns { party: "S"|"B", optional: bool, conditional: bool }.
     optional = no Incoterms obligation (insurance outside CIF/CIP; shown against the risk-bearer).
     conditional = follows the seller's contract of carriage (opts.destIncluded). */
  function payer(code, key, opts) {
    var c = rule(code).code, g = BY[c].group, inc = !!(opts && opts.destIncluded);
    function res(p, extra) { return { party: p, optional: !!(extra && extra.o), conditional: !!(extra && extra.c) }; }
    switch (key) {
      case "loadOrigin": case "exportClearance": return res(c === "EXW" ? B : S);
      case "preCarriage": return res(c === "EXW" || (c === "FCA" && atPremises(opts)) ? B : S);
      case "originThc": return res(c === "EXW" || c === "FCA" ? B : S);
      case "loadVessel": return res(c === "EXW" || c === "FCA" || c === "FAS" ? B : S);
      case "freight": return res(g === "E" || g === "F" ? B : S);
      case "insurance":
        if (c === "CIF" || c === "CIP") return res(S);
        return res(g === "D" ? S : B, { o: true });
      case "destThc":
        if (g === "E" || g === "F") return res(B);
        if (g === "C") return res(inc ? S : B, { c: true });
        return res(S);
      case "importClearance": return res(c === "DDP" ? S : B);
      case "onCarriage": return res(c === "CPT" || c === "CIP" || g === "D" ? S : B);
      case "unloadDest":
        if (c === "DPU") return res(S);
        if (c === "CPT" || c === "CIP" || c === "DAP" || c === "DDP") return res(inc ? S : B, { c: true });
        return res(B);
      default: throw new Error("Unknown cost line: " + key);
    }
  }

  /* "125.5" -> 12550 at scale 2. Exact (string-based). NaN when not a plain non-negative decimal
     with at most `scale` fraction digits. Commas ignored. */
  function parseDecimal(str, scale) {
    var s = String(str == null ? "" : str).trim().replace(/,/g, "");
    var m = /^(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || (m[1] === "" && !m[2])) return NaN;
    var frac = m[2] || "";
    if (frac.length > scale) return NaN;
    while (frac.length < scale) frac += "0";
    var v = parseInt((m[1] || "0") + frac, 10);
    return Number.isSafeInteger(v) ? v : NaN;
  }

  var PPM = 1000000;
  var MAX_RATE_PPM = 100000; // 10 % premium rate cap keeps the gross-up divisor well away from zero

  /* Price that carries its own insurance premium: insured value = coverage% x price, so
     price = base / (1 - rate x coverage). Exact integer maths with BigInt, rounded half-up. */
  function grossUpForInsurance(base, ratePpm, coveragePct) {
    if (!(ratePpm > 0)) return base;
    var den = BigInt(PPM) * 100n - BigInt(ratePpm) * BigInt(coveragePct);
    var num = BigInt(base) * BigInt(PPM) * 100n;
    return Number((num * 2n + den) / (den * 2n));
  }

  function premiumOn(value, ratePpm, coveragePct) {
    var num = BigInt(value) * BigInt(ratePpm) * BigInt(coveragePct);
    var den = BigInt(PPM) * 100n;
    return Number((num * 2n + den) / (den * 2n));
  }

  /* costs: { exw, loadOrigin, ..., unloadDest } in minor units; insuranceRatePpm; coveragePct.
     Returns the seller's quoted price under the rule and the buyer's costs on top. */
  function quote(code, costs, opts) {
    var r = rule(code);
    var cs = costs || {};
    var ratePpm = cs.insuranceRatePpm || 0;
    var cov = cs.coveragePct == null ? 110 : cs.coveragePct;
    if (!Number.isSafeInteger(cs.exw) || cs.exw < 0) throw new Error("Ex-works price must be a non-negative integer in minor units");
    if (!Number.isSafeInteger(ratePpm) || ratePpm < 0 || ratePpm > MAX_RATE_PPM) throw new Error("Insurance rate must be between 0 and 10 %");
    if (!Number.isSafeInteger(cov) || cov < 0 || cov > 200) throw new Error("Insurance cover must be between 0 and 200 %");

    var lines = [], seller = cs.exw, buyer = 0, insLine = null;
    LINES.forEach(function (ln) {
      var p = payer(r.code, ln.key, opts);
      var row = { key: ln.key, label: ln.label, party: p.party, optional: p.optional, conditional: p.conditional, amount: 0 };
      lines.push(row);
      if (ln.key === "insurance") { insLine = row; return; }
      var amt = cs[ln.key] == null ? 0 : cs[ln.key];
      if (!Number.isSafeInteger(amt) || amt < 0) throw new Error(ln.label + ": amount must be a non-negative integer in minor units");
      row.amount = amt;
      if (p.party === S) seller += amt; else buyer += amt;
    });

    var price = seller;
    if (insLine.party === S) {
      price = grossUpForInsurance(seller, ratePpm, cov);
      insLine.amount = price - seller;
    } else {
      insLine.amount = premiumOn(seller, ratePpm, cov);
      buyer += insLine.amount;
    }
    return {
      code: r.code, name: r.name, applicable: !(r.seaOnly && opts && opts.mode && opts.mode !== "sea"),
      lines: lines, price: price, premium: insLine.amount, buyerExtra: buyer, landed: price + buyer,
      riskStop: riskStop(r.code, opts), costStop: costStop(r.code, opts)
    };
  }

  function quoteAll(costs, opts) {
    return RULES.map(function (r) { return quote(r.code, costs, opts); });
  }

  /* Checks a planned use of a rule. Each item: { level: "error"|"warn"|"info", text }. */
  function warnings(input) {
    var i = input || {}, r = rule(i.code), out = [];
    function add(level, text) { out.push({ level: level, text: text }); }
    if (!String(i.namedPlace || "").trim()) add("error", "Name the " + r.place + " — an Incoterms rule without a precise named place is incomplete and invites disputes.");
    if (r.seaOnly && i.mode && i.mode !== "sea") add("error", r.code + " is for sea and inland waterway transport only. For " + i.mode + " use " + ({ FAS: "FCA", FOB: "FCA", CFR: "CPT", CIF: "CIP" })[r.code] + ".");
    else if (r.seaOnly && i.containerised) add("warn", "Containers are normally handed to the carrier at a terminal, before they go on board. Under " + r.code + " you keep the risk while the box sits in the terminal outside your control — " + ({ FAS: "FCA", FOB: "FCA", CFR: "CPT", CIF: "CIP" })[r.code] + " fits container shipments better.");
    if (r.code === "EXW") add("warn", "Under EXW the buyer must load the goods and carry out export clearance. A foreign buyer often cannot file your export declaration; FCA at your premises keeps loading and export clearance with you.");
    if (r.code === "DDP") add("warn", "Under DDP you clear the goods for import and pay import duties and taxes (including import VAT / GST) in the buyer's country. Confirm you can act as importer there before quoting.");
    if (r.code === "DPU") add("info", "DPU is the only rule where the seller must unload at destination. Make sure you can arrange unloading at the named place.");
    if (r.group === "C") add("info", r.code + " has two critical points: risk passes to the buyer at shipment, but you pay carriage to the destination. Damage in transit is the buyer's risk.");
    if (r.code === "CIF") add("info", "CIF: you must insure at minimum Institute Cargo Clauses (C) cover for at least 110% of the contract price, unless agreed otherwise.");
    if (r.code === "CIP") add("info", "CIP: Incoterms 2020 raised the minimum to Institute Cargo Clauses (A) (all risks, subject to exclusions) for at least 110% of the contract price, unless agreed otherwise.");
    if ((r.code === "CIF" || r.code === "CIP") && i.coveragePct != null && i.coveragePct < 110) add("warn", "Cover below 110% of the contract price departs from the Incoterms 2020 minimum — state it expressly in the contract.");
    if (r.code === "FCA" && (i.mode === "sea" || !i.mode)) add("info", "Selling on a letter of credit that calls for an on-board bill of lading? FCA in Incoterms 2020 lets the parties agree that the buyer instructs its carrier to issue one to you.");
    return out;
  }

  var CLAUSES = { A: "Institute Cargo Clauses (A)", B: "Institute Cargo Clauses (B)", C: "Institute Cargo Clauses (C)" };

  /* Paste-ready delivery clause for a proforma / sales contract. Paraphrases the rule's
     allocation; it does not reproduce ICC text. */
  function buildClause(input) {
    var i = input || {}, r = rule(i.code), c = r.code;
    var place = String(i.namedPlace || "").trim() || "[NAMED PLACE]";
    var ship = String(i.shipmentPlace || "").trim();
    var cov = i.coveragePct == null ? 110 : i.coveragePct;
    var cl = CLAUSES[i.insuranceClauses] || CLAUSES[c === "CIP" ? "A" : "C"];
    var cur = String(i.currency || "").trim() || "the contract currency";
    var inc = !!i.destIncluded;
    var p = [];

    p.push("Delivery term: " + c + " " + place + ", Incoterms® 2020.");
    if (String(i.shipmentDate || "").trim()) p.push("Delivery date / period: " + String(i.shipmentDate).trim() + ".");

    switch (c) {
      case "EXW":
        p.push("The Seller shall place the goods, packed and marked for export, at the Buyer's disposal at " + place + ", not loaded on any collecting vehicle. Risk of loss of or damage to the goods passes to the Buyer at that moment.");
        p.push("The Buyer shall load the goods, carry out export and import clearance, and bear all costs from delivery, including carriage and insurance. The Seller shall, at the Buyer's request, risk and cost, provide the information and assistance the Buyer needs for export clearance.");
        break;
      case "FCA":
        p.push(atPremises(i)
          ? "The Seller shall deliver the goods, cleared for export, by loading them onto the means of transport provided by the Buyer at " + place + "."
          : "The Seller shall deliver the goods, cleared for export, by placing them at the disposal of the carrier nominated by the Buyer at " + place + ", on the Seller's means of transport ready for unloading.");
        p.push("Risk passes to the Buyer on delivery. The Buyer shall contract and pay for carriage from the named place, and bear import clearance, duties and taxes.");
        if (i.onBoardBL) p.push("The Buyer shall instruct its carrier to issue to the Seller, at the Buyer's cost and risk, a transport document stating that the goods have been loaded on board.");
        break;
      case "CPT": case "CIP":
        p.push("The Seller shall contract and pay for carriage of the goods to " + place + ", cleared for export. The Seller delivers, and risk passes to the Buyer, when the goods are handed over to the first carrier" + (ship ? " at " + ship : "") + ".");
        if (c === "CIP") p.push("The Seller shall obtain cargo insurance complying with " + cl + " or similar clauses, for at least " + cov + "% of the contract price in " + cur + ", covering the goods from the point of delivery to at least " + place + ", and give the Buyer the policy or certificate.");
        p.push(inc ? "Unloading costs at the place of destination are included in the Seller's contract of carriage and are for the Seller's account."
                   : "Unloading at the place of destination, import clearance, duties and taxes are for the Buyer's account.");
        if (inc) p.push("Import clearance, duties and taxes are for the Buyer's account.");
        break;
      case "FAS": case "FOB":
        p.push("The Seller shall deliver the goods, cleared for export, " + (c === "FAS" ? "alongside" : "on board") + " the vessel nominated by the Buyer at " + place + ". Risk passes to the Buyer when the goods are " + (c === "FAS" ? "alongside the vessel" : "on board") + ".");
        p.push("The Buyer shall contract and pay for ocean freight from " + place + (c === "FAS" ? ", pay for loading on board," : "") + " and bear import clearance, duties and taxes. The Buyer shall give the Seller sufficient notice of the vessel name, loading point and delivery date.");
        break;
      case "CFR": case "CIF":
        p.push("The Seller shall contract and pay for carriage of the goods by sea to " + place + ", cleared for export. The Seller delivers, and risk passes to the Buyer, when the goods are on board the vessel" + (ship ? " at " + ship : " at the port of shipment") + ".");
        if (c === "CIF") p.push("The Seller shall obtain marine cargo insurance complying with " + cl + " or similar clauses, for at least " + cov + "% of the contract price in " + cur + ", covering the goods from the point of delivery to at least " + place + ", and give the Buyer the policy or certificate.");
        p.push((inc ? "Unloading and terminal handling charges at " + place + " are included in the Seller's freight and are for the Seller's account."
                    : "Unloading and terminal handling charges at " + place + " are for the Buyer's account unless included in the Seller's contract of carriage.")
          + " Import clearance, duties and taxes are for the Buyer's account.");
        break;
      case "DAP": case "DDP":
        p.push("The Seller shall deliver the goods at the Buyer's disposal on the arriving means of transport, ready for unloading, at " + place + ", and bears all risks and costs of carriage to that place. Risk passes to the Buyer on delivery.");
        p.push(inc ? "Unloading at the named place is included in the Seller's contract of carriage and is for the Seller's account." : "The Buyer shall unload the goods at its own cost.");
        p.push(c === "DDP"
          ? "The Seller shall clear the goods for export and import, and pay all import duties and taxes (including import VAT / GST) in the country of destination."
          : "The Seller shall clear the goods for export. The Buyer shall clear the goods for import and pay import duties and taxes.");
        break;
      default: // DPU
        p.push("The Seller shall deliver the goods unloaded from the arriving means of transport and placed at the Buyer's disposal at " + place + ", and bears all risks and costs of carriage and unloading up to that point. Risk passes to the Buyer on delivery.");
        p.push("The Seller shall clear the goods for export. The Buyer shall clear the goods for import and pay import duties and taxes.");
    }
    p.push("Incoterms® 2020 allocate delivery, risk and costs only; transfer of title, payment and remedies for breach are governed by the other terms of this contract.");
    return p.join("\n");
  }

  var api = {
    S: S, B: B, STOPS: STOPS, RULES: RULES, LINES: LINES, MAX_RATE_PPM: MAX_RATE_PPM,
    rule: rule, riskStop: riskStop, costStop: costStop, deliveryText: deliveryText, payer: payer,
    parseDecimal: parseDecimal, grossUpForInsurance: grossUpForInsurance, premiumOn: premiumOn,
    quote: quote, quoteAll: quoteAll, warnings: warnings, buildClause: buildClause
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Incoterms = api;
})(typeof self !== "undefined" ? self : this);
