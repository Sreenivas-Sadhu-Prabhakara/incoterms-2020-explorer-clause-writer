# Incoterms 2020 explorer & clause writer

A free, single-page tool that shows **exactly where cost and risk pass from seller to buyer** under
each of the 11 Incoterms® 2020 rules, prices your quote under every rule from the same shipment
costs, and writes a **paste-ready delivery clause** for your proforma. Part of the **Open MSME**
family of free tools for micro and small businesses in **India and the Philippines**.

Live: <https://sreenivas-sadhu-prabhakara.github.io/incoterms-2020-explorer-clause-writer/>

## What it does

1. **Pick a rule** (EXW, FCA, CPT, CIP, DAP, DPU, DDP, FAS, FOB, CFR, CIF), the transport mode,
   whether the cargo is containerised, and — for FCA / CPT / CIP — whether you hand over at your
   premises or at a terminal / ICD / CFS.
2. **Animated hand-off.** The shipment runs over five stops (seller's premises → export terminal →
   on board → destination port → named destination). One bar shows how far *you pay*, another how
   far *you carry the risk*; press play to follow the cargo and see the hand-over. Under the four
   C rules the two bars visibly split.
3. **Responsibility matrix.** Eleven cost lines (loading, pre-carriage, export clearance, origin
   terminal handling, loading on board, main carriage, insurance, destination handling, import
   clearance and duties, on-carriage, unloading) × all 11 rules, with your rule highlighted.
4. **Price the quote.** Enter your ex-works price and the cost of each leg; the tool adds every
   cost the rule puts on you and shows your quote, what the buyer still pays on top, and the
   landed cost — for your rule and side by side for all eleven. For CIF / CIP (and D rules, where
   you carry the transit risk) the insurance premium is grossed up into the price:
   `price = costs ÷ (1 − rate × cover)`.
5. **Clause writer.** A delivery clause in plain words for the rule, named place, shipment place,
   delivery date, insurance clauses and cover, FCA on-board bill of lading option — plus warnings
   for common misuses (FOB/CIF for containers or air freight, EXW for export, DDP import duties,
   missing named place, cover below 110 %). Copy it or print it.

**Worked example** (all in USD): ex-works 10,000; loading 50; pre-carriage 300; export clearance
150; origin THC 200; loading on board 100; ocean freight 1,800; insurance 0.20 % on 110 % cover.
FOB = **10,800.00**; CFR = **12,600.00**; CIF = 12,600 ÷ (1 − 0.0022) = **12,627.78**
(premium 27.78). Quoting "CIF" at the FOB price would give away 1,827.78.

## Who it's for

Small exporters quoting overseas buyers, and the sales staff who draft proformas and sales
contracts — anyone who has quoted "CIF" or "FOB" and then paid freight or insurance they never
priced, or argued over who carries transit damage.

## Rules it implements

| Rule / source | What the tool uses it for |
|---|---|
| **Incoterms® 2020** (International Chamber of Commerce), the 11 rules | Delivery point (risk transfer), cost allocation, export / import clearance per rule |
| Incoterms 2020 split: 7 rules for any mode, 4 (FAS, FOB, CFR, CIF) for sea and inland waterway only | Errors when a sea-only rule is used for air / road / rail; container warning |
| CIF insurance minimum: Institute Cargo Clauses (C), at least 110 % of the contract price | Default cover and clause for CIF |
| CIP insurance minimum raised in 2020 to Institute Cargo Clauses (A), at least 110 % | Default cover and clause for CIP |
| FCA 2020 option: buyer instructs its carrier to issue an on-board bill of lading to the seller | Optional sentence in the FCA clause |
| DPU (replaced DAT of Incoterms 2010): the only rule where the seller unloads at destination | Unloading line, DPU clause |

GST export invoices (India) and BOC export declarations (Philippines) record the delivery term;
the tool does **not** fill those forms or compute their declared values — check current rules.

## Install and run

Static page — no build step, no dependencies, no network calls; nothing leaves your browser.

```sh
python3 -m http.server 8137    # then open http://localhost:8137/
```

You can also open `index.html` directly. Tests (Node 18+):

```sh
node --test
```

The logic is in `assets/incoterms.js` (pure functions, also loaded by the tests); the page wiring
is in `assets/app.js`.

## Scope and accuracy

- **Plain-words summary, not the ICC text.** Incoterms® is a registered trademark of the ICC; this
  tool is not affiliated with ICC. The clauses paraphrase each rule's allocation — read the official
  Incoterms® 2020 rules and check with your forwarder or bank before you sign.
- **Simplified route.** Five stops. For CPT / CIP and D rules the named place is treated as the
  final destination; if you name a port or terminal instead, later costs fall to the buyer.
- **Contract-of-carriage items (†).** Destination handling under C rules and unloading under
  CPT / CIP / DAP / DDP follow what the seller's freight contract includes; one checkbox sets this.
- **Insurance outside CIF / CIP** is not an Incoterms obligation; the tool shows it against the
  party carrying the transit risk and prices it into D-rule quotes as a precaution. The buyer's
  optional premium is estimated on the contract price.
- **Your numbers.** Freight, duties, premium rates and charges are your inputs; nothing is looked
  up and no exchange rates are applied. Money is kept in whole minor units (cents / paise /
  centavos); the insurance gross-up is exact integer arithmetic, rounded half-up.
- **Not covered:** transfer of title, payment terms, letters of credit, customs valuation, duty
  rates, export incentives, or what to enter on a GST invoice, Indian shipping bill or BOC export
  declaration.

MIT licensed.
