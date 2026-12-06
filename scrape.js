// Fetches today's 24K and 22K gold rates and the silver rate (per gram)
// from natarajjewellery.com and appends them to gold-prices.csv
// Run locally with: node scrape.js

import * as cheerio from "cheerio";
import fs from "fs";

const URL = "https://natarajjewellery.com/";
const FILE = "gold-prices.csv";
const HEADER = "date,gold_24k,gold_22k,silver\n";

// The site shows each rate in a box like:
// <div class="gold-box" data-price="13450" data-gram="1">
// <h4>24 Carat Gold</h4> ...
// Silver uses the same box with <h4>Silver</h4>.
// The number is in the HTML; the "₹ 13,450 /1g" text is filled in by JavaScript.
export function parseRates(html) {
  const $ = cheerio.load(html);
  const rates = {};
  $(".gold-box").each((_, el) => {
    const label = $(el).find("h4").text().trim().toLowerCase();
    const price = ($(el).attr("data-price") || "").replace(/[^\d.]/g, "");
    if (label.startsWith("24 carat")) rates.gold_24k = price;
    if (label.startsWith("22 carat")) rates.gold_22k = price;
    if (label.startsWith("silver")) rates.silver = price;
  });
  return rates;
}

// Older files only had gold columns: switch to the new header and
// give old rows an empty silver value so every row has 4 columns.
function upgradeCsv(csv) {
  const lines = csv.split("\n");
  if (lines[0] === HEADER.trim()) return csv;
  const upgraded = lines.map((line, i) => {
    if (i === 0) return HEADER.trim();
    if (line && line.split(",").length === 3) return `${line},`;
    return line;
  });
  return upgraded.join("\n");
}

async function main() {
  const res = await fetch(URL, {
    headers: { "User-Agent": "Mozilla/5.0 (gold-tracker; daily, 1 request)" },
  });
  if (!res.ok) throw new Error(`Site returned HTTP ${res.status}`);

  const { gold_24k, gold_22k, silver } = parseRates(await res.text());
  if (!gold_24k || !gold_22k || !silver) {
    throw new Error(
      `Rates not found (24K="${gold_24k}", 22K="${gold_22k}", silver="${silver}"). The site layout may have changed.`
    );
  }

  // Today's date in India time, e.g. 2026-12-05
  const date = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, HEADER);
  let csv = fs.readFileSync(FILE, "utf8");
  const upgraded = upgradeCsv(csv);
  if (upgraded !== csv) {
    fs.writeFileSync(FILE, upgraded);
    csv = upgraded;
  }

  if (csv.includes(`\n${date},`)) {
    console.log(`Already have rates for ${date}, skipping.`);
    return;
  }

  if (!csv.endsWith("\n")) fs.appendFileSync(FILE, "\n");
  fs.appendFileSync(FILE, `${date},${gold_24k},${gold_22k},${silver}\n`);
  console.log(`Saved ${date}: 24K ₹${gold_24k}/g, 22K ₹${gold_22k}/g, silver ₹${silver}/g`);
}

// Only run when executed directly (not when imported for testing)
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1); // makes the GitHub Action show as failed so you notice
  });
}
