import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import {root} from './photo-review.mjs';
import {reviewCatalog,saveReviewState,submitReviewBatch} from './photo-review-server.mjs';

// A clean checkout has neither the private review manifest nor any submissions.
const directory = fs.mkdtempSync(path.join(tmpdir(), 'photo-review-'));
test.after(() => fs.rmSync(directory, { recursive: true, force: true }));

function asset(name) {
  const file = path.join(directory, name);
  fs.writeFileSync(file, name);
  return { file: path.relative(root, file), hash: createHash('sha256').update(name).digest('hex') };
}

function item(index) {
  const id = `IMG-${String(index + 1).padStart(2, '0')}`;
  const original = asset(`${id}-original`);
  return {
    id, original: original.file, originalHash: original.hash,
    versions: [
      { version: 1, status: 'rejected', fidelity: true },
      { version: 2, status: 'pending', fidelity: true, ...asset(`${id}-candidate`) },
      { version: 3, status: 'qa-rejected', fidelity: false },
    ],
  };
}

const manifest = { items: Array.from({ length: 29 }, (_, index) => item(index)) };
const catalog=reviewCatalog(manifest);
const choice=(id,decision='pending')=>{const item=catalog.find(item=>item.id===id);return {id,version:item.version,hash:item.hash,decision,feedback:''};};
test('viewer uses full original PNG routes and the latest eligible version',()=>{
  assert.equal(catalog.length,29);const roof=catalog.find(item=>item.id==='IMG-24');
  assert.equal(roof.version,2);assert.equal(roof.before,'/assets/IMG-24/2/before');assert.equal(roof.after,'/assets/IMG-24/2/after');
});
test('images waiting for regeneration do not break the remaining review catalog',()=>{
  const waiting=structuredClone(manifest);waiting.items[0].versions.forEach(version=>version.status='rejected');
  assert.equal(reviewCatalog(waiting).length,28);
});
test('draft selection validates exact versions without changing candidate publication status',()=>{
  const initial=JSON.stringify(manifest);const state=saveReviewState({schemaVersion:1,selectedId:'IMG-24',decisions:[choice('IMG-24','approve')]},manifest);
  assert.equal(state.decisions[0].decision,'approve');assert.equal(JSON.stringify(manifest),initial);
  assert.throws(()=>saveReviewState({schemaVersion:1,decisions:[{...choice('IMG-24'),version:1}]},manifest));
});
test('explicit submission writes an exact, deduplicated batch and leaves public assets untouched',()=>{
  const directory=fs.mkdtempSync(path.join(tmpdir(),'ss-photo-inbox-'));
  try{
    const initial=JSON.stringify(manifest);const payload={schemaVersion:1,decisions:[choice('IMG-24','redo'),choice('IMG-01')]};
    const receipt=submitReviewBatch(payload,{manifest,directory});const repeated=submitReviewBatch(payload,{manifest,directory});
    assert.equal(receipt.id,repeated.id);assert.equal(receipt.status,'submitted');
    const saved=JSON.parse(fs.readFileSync(path.join(directory,receipt.id+'.json'),'utf8'));
    assert.deepEqual(saved,{schemaVersion:1,decisions:[choice('IMG-24','redo')]});assert.equal(JSON.stringify(manifest),initial);
    assert.throws(()=>submitReviewBatch({schemaVersion:1,decisions:[choice('IMG-01')]},{manifest,directory}));
    assert.throws(()=>submitReviewBatch({schemaVersion:1,decisions:[{...choice('IMG-24','approve'),hash:'wrong'}]},{manifest,directory}));
  }finally{for(const file of fs.readdirSync(directory))fs.unlinkSync(path.join(directory,file));fs.rmdirSync(directory);}
});
