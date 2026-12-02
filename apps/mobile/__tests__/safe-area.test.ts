import { sceneTopInset } from '@/lib/safe-area';

describe('sceneTopInset', () => {
  it('pads the notch when the header is hidden', () => {
    expect(sceneTopInset(false, 47)).toBe(47);
  });

  it('adds nothing when a header already handles the inset', () => {
    expect(sceneTopInset(true, 47)).toBe(0);
  });

  it('never returns a negative inset', () => {
    expect(sceneTopInset(false, -1)).toBe(0);
  });
});
