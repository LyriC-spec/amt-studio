const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { validateRack } = require('../electron/rack.cjs');

describe('validateRack', () => {
  const ids = new Set(['a', 'b']);

  test('valid: empty, max height, adjacent', () => {
    assert.deepEqual(validateRack({height: 1, slots: []}, ids), {height: 1, slots: []});
    const adj = {height: 48, slots: [{id:'a', unit:1, size:1}, {id:'b', unit:2, size:1}]};
    assert.deepEqual(validateRack(adj, ids), adj);
  });

  test('invalid height', () => {
    assert.throws(() => validateRack({height: 0, slots: []}, ids));
    assert.throws(() => validateRack({height: 49, slots: []}, ids));
    assert.throws(() => validateRack({height: 1.5, slots: []}, ids));
  });

  test('overlapping and nesting', () => {
    // Partial overlap
    assert.throws(() => validateRack({height: 10, slots: [{id:'a', unit:1, size:2}, {id:'b', unit:2, size:2}]}, ids));
    // Nested slot
    assert.throws(() => validateRack({height: 10, slots: [{id:'a', unit:1, size:5}, {id:'b', unit:2, size:1}]}, ids));
  });

  test('invalid ids', () => {
    // Foreign ID
    assert.throws(() => validateRack({height: 10, slots: [{id:'x', unit:1, size:1}]}, ids));
    // Duplicate ID
    assert.throws(() => validateRack({height: 10, slots: [{id:'a', unit:1, size:1}, {id:'a', unit:3, size:1}]}, ids));
  });

  test('invalid slot dimensions', () => {
    assert.throws(() => validateRack({height: 10, slots: [{id:'a', unit:1, size:0}]}, ids));
    assert.throws(() => validateRack({height: 10, slots: [{id:'a', unit:1, size:9}]}, ids));
    assert.throws(() => validateRack({height: 10, slots: [{id:'a', unit:0, size:1}]}, ids));
  });

  test('top boundary, integer fields and untrusted extra properties', () => {
    const slot = {id:'a',unit:41,size:8};
    assert.deepEqual(validateRack({height:48,slots:[{...slot,password:'ignored'}]},ids).slots,[slot]);
    for(const bad of [{unit:42},{unit:3.5},{size:'1'},{size:1.2},{unit:null}]){
      assert.throws(()=>validateRack({height:48,slots:[{...slot,...bad}]},ids));
    }
  });

  test('wrong types', () => {
    assert.throws(() => validateRack({height: 10, slots: null}, ids));
    assert.throws(() => validateRack(null, ids));
  });
});
