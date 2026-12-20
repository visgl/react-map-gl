import {useImperativeHandle, useRef, type Ref} from 'react';

type Constructor<T> = new (options: never) => T;
type Options<C extends Constructor<unknown>> =
  ConstructorParameters<C> extends [] ? object : NonNullable<ConstructorParameters<C>[0]>;

export type NativeProps<C extends Constructor<unknown>, Placement> = Omit<
  Options<C>,
  keyof Placement | 'type' | 'ref' | 'onUpdate'
> &
  Placement & {
    /** Construct the native object once per mount. Change the key to reset it. */
    type: C;
    /** Access the native instance for imperative calls. */
    ref?: Ref<InstanceType<C>>;
    /** Apply changed constructor options to the existing instance. */
    onUpdate?: (instance: InstanceType<C>, options: Options<C>, previous: Options<C>) => void;
  };

type Mounted<T> = {
  type: new (options: object) => T;
  id?: string;
  instance: T;
  options: object;
};

export type NativeDescriptor<T> = {
  type: new (options: object) => T;
  options: object;
  onUpdate?: (instance: T, options: object, previous: object) => void;
  handle: React.RefObject<Mounted<T> | null>;
};

// Each React mount owns a slot. The renderer fills it during commit, before
// React attaches imperative handles and runs the parent's layout effects.
export function useNative<T>(
  type: new (options: object) => T,
  options: object,
  onUpdate: NativeDescriptor<T>['onUpdate'],
  ref: Ref<T>,
  id?: string
): NativeDescriptor<T> {
  const handle = useRef<Mounted<T>>(null);
  useImperativeHandle(ref, () => handle.current.instance, [type, id]);
  return {type, options, onUpdate, handle};
}

function optionsChanged(next: object, previous: object) {
  const keys = Object.keys(next);
  return (
    keys.length !== Object.keys(previous).length ||
    keys.some(key => !Object.hasOwn(previous, key) || !Object.is(next[key], previous[key]))
  );
}

export function resolveNative<T>(descriptor: NativeDescriptor<T>, id?: string) {
  const {type: Type, handle, onUpdate} = descriptor;
  const options = id === undefined ? descriptor.options : {...descriptor.options, id};
  const last = handle.current;
  let updated = false;
  if (!last || last.type !== Type || last.id !== id) {
    handle.current = {type: Type, id, instance: new Type(options), options};
  } else {
    if (onUpdate && optionsChanged(options, last.options)) {
      onUpdate(last.instance, options, last.options);
      updated = true;
    }
    last.options = options;
  }
  return {instance: handle.current.instance, updated};
}
