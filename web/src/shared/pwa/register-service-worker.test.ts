import { describe, expect, it } from 'vitest';
import { shouldReloadForControllerChange, showsUpdateNotice } from './register-service-worker';

describe('service worker controller changes', () => {
  it('does not reload when the first installed worker claims an uncontrolled page', () => {
    expect(shouldReloadForControllerChange(false, false)).toBe(false);
  });

  it('reloads only an existing controlled page with no dirty form', () => {
    expect(shouldReloadForControllerChange(true, false)).toBe(true);
    expect(shouldReloadForControllerChange(true, true)).toBe(false);
  });
});

describe('update notice placement', () => {
  it.each(['/', '/login', '/register', '/features', '/invite/ABCD-1234', '/privacy', '/terms', '/offline', '/application', null])(
    'stays hidden on the public page %s', (pathname) => {
      expect(showsUpdateNotice(pathname)).toBe(false);
    });
  it.each(['/app', '/app/tasks', '/app/spaces/00000000-0000-4000-8000-000000000001'])('shows in the signed-in app at %s', (pathname) => {
    expect(showsUpdateNotice(pathname)).toBe(true);
  });
});
