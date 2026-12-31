/** Keyboard activation also emits a primary click with button 0. */
export function shouldHandleInAppLinkClick(event: MouseEvent): boolean {
  const modified = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
  return event.button === 0 && !event.defaultPrevented && !modified;
}
