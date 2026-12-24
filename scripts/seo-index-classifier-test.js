#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('seo-admin-tools.js', 'utf8');
const start = source.indexOf('  function classify(reason,name){');
assert.notEqual(start, -1, 'classify(reason,name) must exist in seo-admin-tools.js');
const end = source.indexOf('\n  }', start);
assert.notEqual(end, -1, 'classify function must have a closing brace');
const classifySource = source.slice(start, end + 4).trim();
const classify = vm.runInNewContext('(' + classifySource + ')');
const cases = [
  ['Submitted and indexed', '', 'Indexed'],
  ['Indexed', '', 'Indexed'],
  ['Crawled - currently not indexed', '', 'Crawled - currently not indexed'],
  ['Discovered - currently not indexed', '', 'Discovered - currently not indexed'],
  ['Not found (404)', '', 'Not found (404)'],
  ['Page with redirect', '', 'Page with redirect'],
  ["Excluded by 'noindex' tag", '', 'Excluded by noindex'],
  ['Alternate page with proper canonical tag', '', 'Other excluded reason'],
  ['Validation pending', '', 'Validation pending'],
  ['', 'Page indexing - Not found (404).csv', 'Not found (404)'],
  ['', 'Crawled - currently not indexed.csv', 'Crawled - currently not indexed'],
  ['Reason not supplied', 'unknown-export.csv', 'Needs review']
];
for (const [reason, name, expected] of cases) {
  assert.equal(classify(reason, name), expected, 'classification for: ' + reason + ' / ' + name);
}
console.log('PASS: ' + cases.length + ' Google indexing status classification cases.');
