"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const I = require("../assets/incoterms.js");

// Worked example used in the README, all amounts in US cents.
const COSTS = Object.freeze({
  exw: 1000000, loadOrigin: 5000, preCarriage: 30000, exportClearance: 15000, originThc: 20000,
  loadVessel: 10000, freight: 180000, destThc: 25000, importClearance: 200000, onCarriage: 40000,
  unloadDest: 8000, insuranceRatePpm: 2000, coveragePct: 110 // 0.20 % premium rate on 110 % cover
});
const TERMINAL = { handover: "terminal", mode: "sea" };
const price = (code, opts) => I.quote(code, COSTS, opts || TERMINAL).price;
const who = (code, key, opts) => I.payer(code, key, opts || TERMINAL).party;

test("the eleven Incoterms 2020 rules: seven any-mode, four sea-only", () => {
  assert.equal(I.RULES.length, 11);
  assert.deepEqual(I.RULES.filter((r) => r.seaOnly).map((r) => r.code), ["FAS", "FOB", "CFR", "CIF"]);
  assert.deepEqual(I.RULES.filter((r) => !r.seaOnly).map((r) => r.code), ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP"]);
  assert.equal(I.rule("fob").name, "Free On Board");
  assert.throws(() => I.rule("DAT"), /Unknown/); // DAT was Incoterms 2010; renamed DPU in 2020
});

test("risk point vs cost point", () => {
  assert.equal(I.riskStop("EXW"), 0);
  assert.equal(I.riskStop("FCA", { handover: "premises" }), 0);
  assert.equal(I.riskStop("FCA", TERMINAL), 1);
  assert.equal(I.riskStop("FAS"), 1);
  for (const c of ["FOB", "CFR", "CIF"]) assert.equal(I.riskStop(c), 2, c);
  for (const c of ["DAP", "DPU", "DDP"]) assert.equal(I.riskStop(c), 4, c);
  // C rules: risk passes at shipment but the seller pays carriage further on.
  for (const c of ["CFR", "CIF", "CPT", "CIP"]) assert.ok(I.riskStop(c, TERMINAL) < I.costStop(c, TERMINAL), c);
  // E, F and D rules: one point for both.
  for (const c of ["EXW", "FCA", "FAS", "FOB", "DAP", "DPU", "DDP"]) assert.equal(I.riskStop(c, TERMINAL), I.costStop(c, TERMINAL), c);
});

test("responsibility matrix spot checks", () => {
  assert.equal(who("EXW", "loadOrigin"), "B");
  assert.equal(who("EXW", "exportClearance"), "B");
  assert.equal(who("FCA", "exportClearance"), "S");
  assert.equal(who("FCA", "preCarriage", { handover: "premises" }), "B");
  assert.equal(who("FCA", "preCarriage"), "S");
  assert.equal(who("FAS", "originThc"), "S");
  assert.equal(who("FAS", "loadVessel"), "B");
  assert.equal(who("FOB", "loadVessel"), "S");
  assert.equal(who("FOB", "freight"), "B");
  assert.equal(who("CFR", "freight"), "S");
  assert.equal(who("CIF", "insurance"), "S");
  assert.equal(I.payer("CFR", "insurance").optional, true);
  assert.equal(who("CFR", "insurance"), "B"); // buyer bears transit risk, so insures if anyone does
  assert.equal(who("DAP", "insurance"), "S");
  assert.equal(I.payer("DAP", "insurance").optional, true);
  assert.equal(who("CIF", "destThc"), "B");
  assert.equal(who("CIF", "destThc", { destIncluded: true }), "S");
  assert.equal(who("DAP", "destThc"), "S");
  assert.equal(who("DAP", "unloadDest"), "B");
  assert.equal(who("DPU", "unloadDest"), "S");
  assert.equal(who("DDP", "importClearance"), "S");
  assert.equal(who("DPU", "importClearance"), "B");
  assert.equal(who("CPT", "onCarriage"), "S");
  assert.equal(who("CFR", "onCarriage"), "B");
  for (const r of I.RULES) assert.equal(who(r.code, "importClearance"), r.code === "DDP" ? "S" : "B", r.code);
  assert.throws(() => I.payer("FOB", "nope"), /Unknown cost line/);
});

test("parseDecimal is exact and strict", () => {
  assert.equal(I.parseDecimal("1800", 2), 180000);
  assert.equal(I.parseDecimal("1,234.56", 2), 123456);
  assert.equal(I.parseDecimal(".5", 2), 50);
  assert.equal(I.parseDecimal("0.2", 4), 2000); // 0.2 % -> 2000 ppm
  assert.ok(Number.isNaN(I.parseDecimal("1.234", 2)));
  assert.ok(Number.isNaN(I.parseDecimal("-5", 2)));
  assert.ok(Number.isNaN(I.parseDecimal("", 2)));
  assert.ok(Number.isNaN(I.parseDecimal("1e3", 2)));
});

test("price build-up per rule (hand-checked)", () => {
  assert.equal(price("EXW"), 1000000);
  assert.equal(price("FCA", { handover: "premises" }), 1020000); // loading + export clearance
  assert.equal(price("FCA"), 1050000);
  assert.equal(price("FAS"), 1070000);
  assert.equal(price("FOB"), 1080000);
  assert.equal(price("CFR"), 1260000);
  // CIF = 1,260,000 / (1 - 0.002 x 1.10) = 1,262,778.11 -> 1,262,778; premium 2,778 = 0.22 % of 1,262,778
  assert.equal(price("CIF"), 1262778);
  assert.equal(I.quote("CIF", COSTS, TERMINAL).premium, 2778);
  assert.equal(price("CIF", { handover: "terminal", destIncluded: true }), I.grossUpForInsurance(1285000, 2000, 110));
  assert.equal(price("CPT"), 1300000); // + onCarriage, dest THC excluded (not in carriage contract)
  assert.equal(price("DAP"), I.grossUpForInsurance(1325000, 2000, 110)); // seller carries transit risk -> insures
  assert.equal(price("DPU"), I.grossUpForInsurance(1333000, 2000, 110));
  assert.equal(price("DDP"), I.grossUpForInsurance(1525000, 2000, 110));
});

test("landed cost to the buyer is the same total whoever pays, except insurance", () => {
  const noIns = Object.assign({}, COSTS, { insuranceRatePpm: 0 });
  const totals = I.quoteAll(noIns, TERMINAL).map((q) => q.landed);
  assert.ok(totals.every((t) => t === 1533000), totals.join(","));
  for (const q of I.quoteAll(noIns, TERMINAL)) {
    const sum = q.lines.reduce((a, l) => a + l.amount, 0);
    assert.equal(q.price + q.buyerExtra, noIns.exw + sum, q.code);
  }
});

test("insurance gross-up and premium rounding", () => {
  assert.equal(I.grossUpForInsurance(1000, 0, 110), 1000);
  assert.equal(I.premiumOn(1000000, 2000, 110), 2200);
  assert.equal(I.premiumOn(0, 2000, 110), 0);
  const p = I.grossUpForInsurance(99999999999, 50000, 110); // big amounts stay exact via BigInt
  assert.ok(Number.isSafeInteger(p) && p > 99999999999);
  assert.throws(() => I.quote("CIF", Object.assign({}, COSTS, { insuranceRatePpm: 200000 })), /between 0 and 10/);
  assert.throws(() => I.quote("FOB", Object.assign({}, COSTS, { freight: 1.5 })), /non-negative integer/);
  assert.throws(() => I.quote("FOB", Object.assign({}, COSTS, { exw: -1 })), /Ex-works/);
});

test("sea-only rules are flagged for other modes", () => {
  const air = I.quoteAll(COSTS, { handover: "terminal", mode: "air" });
  assert.deepEqual(air.filter((q) => !q.applicable).map((q) => q.code), ["FAS", "FOB", "CFR", "CIF"]);
  assert.ok(I.quoteAll(COSTS, TERMINAL).every((q) => q.applicable));
});

test("warnings", () => {
  const lv = (w) => w.map((x) => x.level);
  assert.ok(lv(I.warnings({ code: "FOB", namedPlace: "" })).includes("error"));
  const air = I.warnings({ code: "CIF", namedPlace: "Manila", mode: "air" });
  assert.ok(air.some((w) => w.level === "error" && /CIP/.test(w.text)));
  const box = I.warnings({ code: "FOB", namedPlace: "Nhava Sheva", mode: "sea", containerised: true });
  assert.ok(box.some((w) => w.level === "warn" && /FCA/.test(w.text)));
  assert.ok(I.warnings({ code: "EXW", namedPlace: "Pune" }).some((w) => /export clearance/.test(w.text)));
  assert.ok(I.warnings({ code: "DDP", namedPlace: "Cebu" }).some((w) => /importer/.test(w.text)));
  assert.ok(I.warnings({ code: "CIP", namedPlace: "Davao", coveragePct: 100 }).some((w) => w.level === "warn" && /110%/.test(w.text)));
  assert.equal(I.warnings({ code: "DAP", namedPlace: "Warehouse 4, Calamba" }).filter((w) => w.level !== "info").length, 0);
});

test("clause writer", () => {
  const fob = I.buildClause({ code: "FOB", namedPlace: "Nhava Sheva (JNPT), India" });
  assert.match(fob, /^Delivery term: FOB Nhava Sheva \(JNPT\), India, Incoterms® 2020\./);
  assert.match(fob, /on board the vessel nominated by the Buyer/);
  const cif = I.buildClause({ code: "CIF", namedPlace: "Port of Manila", shipmentPlace: "Chennai", currency: "USD" });
  assert.match(cif, /Institute Cargo Clauses \(C\)/);
  assert.match(cif, /at least 110% of the contract price in USD/);
  assert.match(cif, /on board the vessel at Chennai/);
  assert.match(I.buildClause({ code: "CIP", namedPlace: "Cebu" }), /Institute Cargo Clauses \(A\)/);
  assert.match(I.buildClause({ code: "CIP", namedPlace: "Cebu", insuranceClauses: "B", coveragePct: 120 }), /\(B\).*120%/);
  assert.match(I.buildClause({ code: "FCA", namedPlace: "ICD Tughlakabad", onBoardBL: true }), /loaded on board/);
  assert.match(I.buildClause({ code: "FCA", namedPlace: "Our works", handover: "premises" }), /loading them onto the means of transport provided by the Buyer/);
  assert.match(I.buildClause({ code: "DDP", namedPlace: "Makati" }), /import duties and taxes/);
  assert.match(I.buildClause({ code: "DPU", namedPlace: "Makati" }), /unloaded/);
  assert.match(I.buildClause({ code: "EXW", namedPlace: "" }), /EXW \[NAMED PLACE\]/);
  assert.match(I.buildClause({ code: "DAP", namedPlace: "X", shipmentDate: "by 30 Jan 2027" }), /Delivery date \/ period: by 30 Jan 2027\./);
  for (const r of I.RULES) {
    const t = I.buildClause({ code: r.code, namedPlace: "Somewhere" });
    assert.match(t, new RegExp("^Delivery term: " + r.code + " Somewhere, Incoterms® 2020"), r.code);
    assert.match(t, /title, payment/);
  }
});

test("delivery text exists for every rule", () => {
  for (const r of I.RULES) assert.ok(I.deliveryText(r.code, TERMINAL).length > 20, r.code);
  assert.match(I.deliveryText("DPU"), /unloaded/);
});
