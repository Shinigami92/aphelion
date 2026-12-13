/** Which row the body browser expands to reveal a selected body. */

import { describe, expect, it } from 'vitest';
import { familyKey, revealKey } from '../src/ui/panels/browser-order.ts';
import { body, system } from './system-fixture.ts';

describe('revealKey', () => {
  it('expands the planet of a moon or a Lagrange point', () => {
    expect(revealKey(body('moon:Ganymede'))).toBe('jupiter');
    expect(revealKey(body('lagrange:earth:L2'))).toBe('earth');
  });

  it("expands a minor planet's family, not the Sun it hangs off", () => {
    const vesta = body('sb:Vesta');
    expect(vesta.parent).toBe(system.sun);
    expect(revealKey(vesta)).toBe(familyKey(vesta.subtitle));
  });

  it('has nothing to expand for the Sun', () => {
    expect(revealKey(system.sun)).toBeNull();
  });
});
