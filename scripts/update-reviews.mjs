#!/usr/bin/env node
/**
 * Refreshes the Google review count and rating in the site's HTML.
 *
 * Deliberately rewrites the files rather than fetching in the browser: the
 * rating lives in JSON-LD structured data, and Google reads that most
 * reliably from the served HTML. A number injected by JavaScript after load
 * may or may not be picked up.
 *
 * Fails safe. If anything is missing, unreachable or implausible it leaves
 * the files untouched and exits 0, so a bad API response can never blank the
 * review count on a live site.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const KEY = process.env.GOOGLE_PLACES_API_KEY;
const PLACE_ID = process.env.THL_PLACE_ID;

if (!KEY || !PLACE_ID) {
  console.log('No API key or place id configured — nothing to do.');
  process.exit(0);
}

const res = await fetch(`https://places.googleapis.com/v1/places/${PLACE_ID}`, {
  headers: {
    'X-Goog-Api-Key': KEY,
    // Only the two fields we need: a wider mask costs more per call.
    'X-Goog-FieldMask': 'rating,userRatingCount',
  },
});

if (!res.ok) {
  console.log(`Places API returned ${res.status} — leaving the files alone.`);
  process.exit(0);
}

const data = await res.json();
const count = Number(data.userRatingCount);
const rating = Number(data.rating);

// Sanity gates. A plausible response only.
if (!Number.isInteger(count) || count < 1 || count > 100000) {
  console.log(`Implausible review count (${data.userRatingCount}) — leaving the files alone.`);
  process.exit(0);
}
if (!(rating >= 1 && rating <= 5)) {
  console.log(`Implausible rating (${data.rating}) — leaving the files alone.`);
  process.exit(0);
}

const shown = rating.toFixed(1);

// A real count only ever climbs. A sudden large drop means something is wrong
// at Google's end, not that reviews vanished, so refuse it.
const current = Number(
  (readFileSync('index.html', 'utf8').match(/"reviewCount":\s*"(\d+)"/) || [])[1] || 0
);
if (current && count < current - 5) {
  console.log(`Count fell ${current} -> ${count}; refusing to apply.`);
  process.exit(0);
}

const edits = [
  ['index.html', [
    [/("reviewCount":\s*")\d+(")/, `$1${count}$2`],
    [/("ratingValue":\s*")[\d.]+(")/, `$1${shown}$2`],
  ]],
  ['testimonials.html', [
    [/("reviewCount":")\d+(")/, `$1${count}$2`],
    [/("ratingValue":")[\d.]+(")/, `$1${shown}$2`],
    [/[\d.]+ ★ · \d+ Google reviews/, `${shown} ★ · ${count} Google reviews`],
    [/Read all \d+ reviews on Google/, `Read all ${count} reviews on Google`],
  ]],
];

let changed = false;
for (const [file, rules] of edits) {
  const before = readFileSync(file, 'utf8');
  let after = before;
  for (const [find, replace] of rules) after = after.replace(find, replace);
  if (after !== before) {
    writeFileSync(file, after);
    changed = true;
    console.log(`Updated ${file}`);
  }
}

console.log(changed ? `Now showing ${shown} stars from ${count} reviews.` : 'Already up to date.');
