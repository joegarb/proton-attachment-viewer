import { describe, expect, it } from 'vitest';
import { hasRemoteContent } from '@/viewers/html-frame';

describe('remote content in CSS, as the browser reads it', () => {
  it('sees through escapes', () => {
    expect(hasRemoteContent('<style>p { background: u\\72l(//cdn.example/x.png) }</style>')).toBe(true);
    expect(hasRemoteContent('<p style="background: u\\72l(//cdn.example/x.png)">x</p>')).toBe(true);
  });

  it('finds it in at-rules', () => {
    expect(hasRemoteContent('<style>@media screen { p { background: url(https://cdn.example/x.png) } }</style>')).toBe(true);
    expect(hasRemoteContent('<style>@import "https://cdn.example/x.css";</style>')).toBe(true);
    expect(hasRemoteContent('<style>@font-face { font-family: x; src: url(https://cdn.example/x.woff) }</style>')).toBe(true);
  });

  it('ignores comments and local images', () => {
    expect(hasRemoteContent('<style>/* url(https://cdn.example/x.png) */ p { color: red }</style>')).toBe(false);
    expect(hasRemoteContent('<style>p { background: url(cid:x) }</style><p style="color: red">x</p>')).toBe(false);
  });
});
