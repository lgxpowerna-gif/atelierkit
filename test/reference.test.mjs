import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const H = require("../js/holes.js");
const P = require("../js/plain.js");
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

function grab(name) {
  const m = html.match(new RegExp("const " + name + "=([\\s\\S]*?);\\n"));
  assert.ok(m, name);
  return Function("return " + m[1])();
}

const LETTERS = grab("LETTERS");
const NUMBERS = grab("NUMBERS");
const UNC = grab("UNC");
const UNF = grab("UNF");
const MET = grab("MET");
const NPT = grab("NPT");
const BSPP = grab("BSPP");
const ORINGS = grab("ORINGS");
const ENDS = grab("ENDS");

function bad(text) {
  return /NaN|undefined|\$null|\bnull\b/.test(String(text));
}

test("every unified and metric tap drill is a finite shop number", () => {
  for (const [name, major, tpi] of UNC.concat(UNF)) {
    const d = H.tapDrillDiameter(major, 1 / tpi, 75);
    assert.equal(Number.isFinite(d), true, name);
    assert.ok(d > 0 && d < major, name + " " + d);
    const bit = P.nearestBit(d, LETTERS, NUMBERS);
    const job = P.describeTap({ lang: "fr", family: "UNC", name, shop: bit, inches: d });
    assert.equal(bad(job.bit) || bad(job.action), false, name);
    assert.match(job.action, /Taraudage/);
  }
  for (const [name, major, pitch] of MET) {
    const d = H.tapDrillDiameter(major, pitch, 75);
    assert.equal(Number.isFinite(d), true, name);
    assert.ok(d > 0 && d < major, name);
    const shop = (Math.round(d * 10) / 10).toFixed(1) + " mm";
    assert.equal(bad(shop), false, shop);
    const job = P.describeTap({ lang: "fr", family: "MET", name, shop, inches: d / 25.4 });
    assert.equal(bad(job.action), false, name);
    assert.match(job.action, new RegExp(shop.replace(".", "\\.")));
  }
});

test("published pipe drills stay finite and are not clearance holes", () => {
  for (const [name, shop, inches] of NPT.concat(BSPP)) {
    assert.equal(Number.isFinite(inches), true, name);
    assert.equal(bad(shop), false, name);
    assert.ok(inches > 0, name);
    assert.equal(H.lookupClearance("IN", name, "normal"), null, name);
  }
  const npt = P.describeTap({ lang: "fr", family: "NPT", name: "1/4-18", shop: "7/16", inches: 0.4375 });
  assert.match(npt.action, /Pas de trou de passage/);
  assert.equal(bad(npt.action), false);
});

test("every clearance row is larger than nominal and prints a drill", () => {
  for (const row of H.CLEAR_IN.concat(H.CLEAR_MM)) {
    for (const fit of ["close", "normal", "loose"]) {
      const hit = H.lookupClearance(row.key.startsWith("M") ? "MM" : "IN", row.key, fit);
      assert.ok(hit, row.key + " " + fit);
      assert.equal(Number.isFinite(hit.min), true, row.key);
      assert.ok(hit.min > row.nominal, row.key + " " + fit);
      assert.equal(typeof hit.drill, "string");
      assert.ok(hit.drill.length > 0, row.key);
      assert.equal(bad(hit.drill), false, hit.drill);
      const job = P.describeClearance(hit, "fr");
      assert.ok(job);
      assert.equal(bad(job.bit) || bad(job.action), false, row.key);
      assert.match(job.action, /Ne pas tarauder/);
    }
  }
});

test("AS568 rows and fitting ends never produce a blank diameter", () => {
  const dashes = new Set();
  for (const [dash, id, cs] of ORINGS) {
    assert.equal(dashes.has(dash), false, dash);
    dashes.add(dash);
    assert.equal(Number.isFinite(id) && id > 0, true, dash);
    assert.equal(Number.isFinite(cs) && cs > 0, true, dash);
    const od = id + 2 * cs;
    assert.equal(Number.isFinite(od) && od > id, true, dash);
  }
  const ring = ORINGS.find((o) => o[0] === "214");
  assert.equal((ring[1] + 2 * ring[2]).toFixed(3), "1.262");
  for (const end of ENDS) {
    assert.equal(Number.isFinite(end.od) && end.od > 0, true, end.fam + end.dash);
    assert.equal(Number.isFinite(end.tpi) && end.tpi > 0, true, end.thread);
    assert.ok(end.thread && end.fam && end.dash, end.thread);
  }
});

test("shop sentences do not contain null, NaN or undefined", () => {
  const samples = [
    P.describeTap({ lang: "fr", family: "UNC", name: "1/4-20", shop: "#7", inches: 0.201 }),
    P.describeClearance(H.lookupClearance("IN", "1/4", "normal"), "fr"),
    P.describeDrill({ lang: "fr", name: "5/32", inches: 5 / 32, bitInches: 5 / 32 }),
    P.describeFitting({ lang: "fr", sex: "M", fam: "JIC", dash: "-6", thread: "9/16-18", close: true, many: false, distanceMm: "0.1" }),
    P.describeAsked({ lang: "fr", dash: "-8", tube: "1/2 po", note: "Tube 1/2 ≠ NPT 1/2" }),
    P.emptyHint("bad-measure", "fr"),
    P.emptyHint("oring", "en")
  ];
  for (const sample of samples) {
    const text = typeof sample === "string" ? sample : sample.bit + " " + sample.action;
    assert.equal(bad(text), false, text);
    assert.ok(String(text).trim().length > 8, text);
  }
});
