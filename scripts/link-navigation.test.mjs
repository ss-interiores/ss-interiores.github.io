import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldHandleInAppLinkClick } from '../src/app/shared/link-navigation.ts';

function clickEvent(overrides = {}) {
  return {
    defaultPrevented: false,
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...overrides,
  };
}

test('accepts unmodified primary click and keyboard Enter activation', () => {
  assert.equal(shouldHandleInAppLinkClick(clickEvent()), true);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ detail: 0 })), true);
});

test('preserves native link behavior for modifiers, middle click, and prevented events', () => {
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ ctrlKey: true })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ metaKey: true })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ shiftKey: true })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ altKey: true })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ button: 1 })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ button: 2 })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ defaultPrevented: true })), false);
  assert.equal(shouldHandleInAppLinkClick(clickEvent({ ctrlKey: true, shiftKey: true })), false);
});
