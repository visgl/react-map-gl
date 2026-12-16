# useMap

The `useMap` hook allows a custom component to reference the [Map](./map.md) that contains it.


```tsx
import {Map, useMap} from 'react-map-gl/maplibre';

function Root() {
  return (
    <Map ... >
      <NavigateButton />
    </Map>
  );
}

function NavigateButton() {
  const {current: map} = useMap();

  const onClick = () => {
    map.flyTo({center: [-122.4, 37.8]});
  };

  return <button onClick={onClick}>Go</button>;
}
```


When used with the [MapProvider](./map-provider.md), this hook can also reference maps that are rendered outside of the current component's direct render tree.


```tsx
import {MapProvider, Map, useMap} from 'react-map-gl/maplibre';

function Root() {
  return (
    <MapProvider>
      <Map id="myMapA" ... />
      <Map id="myMapB" ... />
      <NavigateButton />
    </MapProvider>
  );
}

function NavigateButton() {
  const {myMapA, myMapB} = useMap();

  const onClick = () => {
    myMapA.flyTo({center: [-122.4, 37.8]});
    myMapB.flyTo({center: [-74, 40.7]});
  };

  return <button onClick={onClick}>Go</button>;
}
```


See a full example [here](https://github.com/visgl/react-map-gl/tree/8.0-release/examples/get-started/hook).

## Signature

`useMap(): {current?: MapRef, [id: string]: MapRef}`

The hook returns an object that contains all mounted maps under the closest `MapProvider`. The keys are each map's [id](./map.md#id) and the values are the [MapRef](./types.md#mapref).

If the hook is used inside a decendent of a `Map` component, the returned object also contains a `current` field that references the containing map.

## Source

[use-map.tsx](https://github.com/visgl/react-map-gl/tree/8.0-release/modules/react-maplibre/src/components/use-map.tsx)

## MapContext

Libraries that only need the enclosing map can import `MapContext` from the lightweight context entry. It loads React without loading the map components or map library:

```tsx
import {useContext} from 'react';
import {MapContext} from 'react-map-gl/maplibre/context';
import type {MapContextValue} from 'react-map-gl/maplibre/context';

function CustomOverlay() {
  const context: MapContextValue | null = useContext(MapContext);
  // Pass context?.map to the overlay integration.
  return null;
}
```

The context value contains `map`, the enclosing [MapRef](./types.md#mapref), and `mapLib`, the library used to create it. It is `null` outside a mounted `Map`. The `Map` owns the provider; integrations should read the context rather than replace it.

Use the context entry that matches the enclosing map's flavor. Mapbox and MapLibre have separate contexts. ES module imports and CommonJS `require()` calls share the same instance for each flavor.

For application controls and access to maps registered with `MapProvider`, continue using `useMap`.
