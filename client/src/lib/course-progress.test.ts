import { describe, expect, it } from 'vitest';
import { parseProgress, progressPercent } from './course-progress';
describe('course progress persisted in a browser', () => {
  it('rejects corrupt or unsafe stored data', () => {
    expect(parseProgress('invalid')).toEqual({});
    expect(parseProgress('[]')).toEqual({});
    expect(parseProgress('{"__proto__":{"position":1,"completed":true},"01":{"position":-1,"completed":false},"02":{"position":20,"completed":"yes"}}')).toEqual({});
  });
  it('clamps display percentages without treating seeking as completion', () => {
    expect(progressPercent({ position: 9999, completed: false }, 100)).toBe(99);
    expect(progressPercent({ position: 25, completed: false }, 100)).toBe(25);
    expect(progressPercent({ position: 0, completed: true }, 100)).toBe(100);
    expect(progressPercent(undefined, 0)).toBe(0);
  });
});
