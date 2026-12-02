import { stackScreenOptions } from '@/lib/navigation-options';

describe('stack navigation options', () => {
  it('hides the iOS back title (icon-only back button)', () => {
    expect(stackScreenOptions.headerBackButtonDisplayMode).toBe('minimal');
  });
});
