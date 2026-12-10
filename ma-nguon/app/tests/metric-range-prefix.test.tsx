import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MetricSummaryCard } from '../src/components/MetricSummaryCard';
import { metricScale } from '../src/config/metricVisuals';

test('a single observed EC value has exactly one measured-value prefix', () => {
  const html = renderToStaticMarkup(<MetricSummaryCard label="EC" metric="ec" value={0.2}
    unit="dS/m" scale={metricScale('ec', [0.2])} selected={false} onClick={() => {}}/>);
  const text = html.replace(/<[^>]+>/g, '');
  assert.equal((text.match(/Đã đo:/g) || []).length, 1);
  assert.match(text, /Đã đo: 0,2/);
});

test('zero remains visible and multi-value ranges keep their units and single prefix', () => {
  const render = (values: number[]) => renderToStaticMarkup(<MetricSummaryCard label="EC" metric="ec" value={values[0]}
    unit="dS/m" scale={metricScale('ec', values)} selected={false} onClick={() => {}}/>).replace(/<[^>]+>/g, '');
  assert.match(render([0]), /Đã đo: 0/);
  const range = render([0.1, 0.3]);
  assert.match(range, /Đã đo: 0,1–0,3 dS\/m/);
  assert.equal((range.match(/Đã đo:/g) || []).length, 1);
});
