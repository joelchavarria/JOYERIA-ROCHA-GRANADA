import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderFailureMessage } from './requestErrors.ts';

test('rate limits honor bounded retry delays without reflecting arbitrary server text', () => {
  assert.match(orderFailureMessage(429, '12'), /12 segundos/);
  for (const value of ['<script>', '-1', '9999999999', null]) {
    assert.match(orderFailureMessage(429, value), /unos minutos/);
    assert.doesNotMatch(orderFailureMessage(429, value), /<script>|9999999999/);
  }
});

test('uncertain failures preserve retries; rejected stock does not claim successful registration', () => {
  assert.match(orderFailureMessage(503), /misma referencia/);
  assert.match(orderFailureMessage(), /si la solicitud quedó guardada/);
  assert.match(orderFailureMessage(409), /disponibilidad/);
  assert.match(orderFailureMessage(400), /no aceptó/);
  assert.match(orderFailureMessage(403), /conservamos/);
});
