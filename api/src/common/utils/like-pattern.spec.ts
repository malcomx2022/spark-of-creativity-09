import { containsPattern } from './like-pattern';

describe('containsPattern', () => {
  it('échappe les jokers et la barre oblique inverse', () => {
    expect(containsPattern('Awa')).toBe('%Awa%');
    expect(containsPattern('50%_off\\x')).toBe('%50\\%\\_off\\\\x%');
  });
});
