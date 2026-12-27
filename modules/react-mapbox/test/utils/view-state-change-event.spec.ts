import {expectTypeOf, test} from 'vitest';
import type {ViewStateChangeEvent} from '../../src/types/events';

test('view state changes can carry the original input event', () => {
  expectTypeOf<ViewStateChangeEvent['originalEvent']>().toEqualTypeOf<
    MouseEvent | TouchEvent | WheelEvent | undefined
  >();
});
