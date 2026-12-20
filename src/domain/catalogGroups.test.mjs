import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupCatalogProducts } from './catalogGroups.ts';

test('one card per parent product preserves representative order and exact variants', () => {
 const gold = { id: 'gold-7', productId: 'ring', color: 'Dorado', size: '7' };
 const necklace = { id: 'necklace-1', productId: 'necklace' };
 const silver = { id: 'silver-8', productId: 'ring', color: 'Plateado', size: '8' };
 const groups = groupCatalogProducts([gold, necklace, silver]);
 assert.deepEqual([...groups.keys()], ['ring', 'necklace']);
 assert.deepEqual(groups.get('ring'), [gold, silver]);
 assert.equal(groups.get('ring')[0].id, 'gold-7');
});

test('filtered cards retain access to unfiltered variant group for details', () => {
 const gold = { id: 'gold', productId: 'ring' };
 const silver = { id: 'silver', productId: 'ring' };
 const all = groupCatalogProducts([gold, silver]);
 const matching = groupCatalogProducts([silver]);
 assert.equal(matching.get('ring')[0], silver);
 assert.deepEqual(all.get(matching.get('ring')[0].productId), [gold, silver]);
});

test('inquiry and legacy products remain distinct with no synthetic variants', () => {
 const inquiry = { id: 'inquiry', inquiryOnly: true };
 const legacy = { id: 'legacy' };
 assert.deepEqual([...groupCatalogProducts([inquiry, legacy]).values()], [[inquiry], [legacy]]);
 assert.equal(groupCatalogProducts([]).size, 0);
});
