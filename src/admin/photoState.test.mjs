import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialPhotoState, photoReducer } from './photoState.ts';

test('a delayed refresh cannot erase an upload completed while it was in flight', () => {
  let state = photoReducer(initialPhotoState, { type: 'remote', paths: ['old'] });
  // A remote read starts here, then the upload finishes before the read returns.
  state = photoReducer(state, { type: 'append', path: 'new' });
  state = photoReducer(state, { type: 'remote', paths: ['old'] });
  assert.deepEqual(state, { saved: ['old'], paths: ['old', 'new'], remoteConflict: null });
});

test('concurrent remote changes preserve the staged upload and require explicit acceptance', () => {
  let state = photoReducer(initialPhotoState, { type: 'remote', paths: ['old'] });
  state = photoReducer(state, { type: 'append', path: 'new' });
  state = photoReducer(state, { type: 'remote', paths: ['elsewhere'] });
  assert.deepEqual(state, { saved: ['old'], paths: ['old', 'new'], remoteConflict: ['elsewhere'] });
  // The acceptance path replaces with the *newly fetched* server response, not the cached conflict.
  state = photoReducer(state, { type: 'acceptRemote', paths: ['latest'] });
  assert.deepEqual(state, { saved: ['latest'], paths: ['latest'], remoteConflict: null });
});

test('a matching server save clears dirty state while preserving order', () => {
  let state = photoReducer(initialPhotoState, { type: 'remote', paths: ['one', 'two'] });
  state = photoReducer(state, { type: 'move', index: 1, offset: -1 });
  state = photoReducer(state, { type: 'remote', paths: ['two', 'one'] });
  assert.deepEqual(state, { saved: ['two', 'one'], paths: ['two', 'one'], remoteConflict: null });
});
