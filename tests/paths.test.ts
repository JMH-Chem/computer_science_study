import { describe, expect, it } from 'vitest';
import { joinBase } from '../src/lib/paths';

describe('joinBase', () => {
  it('joins with and without leading slash', () => {
    expect(joinBase('/x', '/map/')).toBe('/x/map/');
    expect(joinBase('/x', 'map/')).toBe('/x/map/');
  });
  it('avoids duplicate slashes', () => {
    expect(joinBase('/x/', '/map/')).toBe('/x/map/');
    expect(joinBase('/x//', '/map/')).toBe('/x/map/');
  });
  it('handles root base', () => {
    expect(joinBase('/', '/map/')).toBe('/map/');
    expect(joinBase('', 'map/')).toBe('/map/');
    expect(joinBase('/', '/')).toBe('/');
  });
  it('maps the home path to the base with trailing slash', () => {
    expect(joinBase('/x', '/')).toBe('/x/');
    expect(joinBase('/x', '')).toBe('/x/');
  });
  it('keeps nested base paths', () => {
    expect(joinBase('/a/b', '/c/d/')).toBe('/a/b/c/d/');
  });
  it('leaves external URLs and anchors untouched', () => {
    expect(joinBase('/x', 'https://example.com/a')).toBe('https://example.com/a');
    expect(joinBase('/x', '//cdn.example.com/a')).toBe('//cdn.example.com/a');
    expect(joinBase('/x', 'mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(joinBase('/x', '#sec')).toBe('#sec');
  });
  it('preserves query and hash after a path', () => {
    expect(joinBase('/x', '/search/?q=a#r')).toBe('/x/search/?q=a#r');
  });
});
