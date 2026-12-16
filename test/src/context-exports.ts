import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';
import {expect, test} from 'vitest';

// Run outside Vite's source aliases so these assertions exercise the published entries.
test('context entries stay lightweight and share instances across module formats', () => {
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `
    import assert from 'node:assert/strict';
    import {createRequire} from 'node:module';
    import {sep} from 'node:path';
    const require = createRequire(import.meta.url);
    const React = require('react');
    const createContext = React.createContext;
    const created = [];
    React.createContext = (...args) => {
      const context = createContext(...args);
      created.push(context);
      return context;
    };
    const contexts = [];
    for (const flavor of ['mapbox', 'maplibre']) {
      const internal = '@vis.gl/react-' + flavor + '/context';
      const entry = 'react-map-gl/' + flavor + '/context';
      const context = (await import(entry)).MapContext;
      assert.equal(context, require(entry).MapContext);
      assert.equal(context, (await import(internal)).MapContext);
      assert.equal(context, require(internal).MapContext);
      contexts.push(context);
    }
    assert.notEqual(contexts[0], contexts[1]);
    for (const filename of Object.keys(require.cache)) {
      assert.ok(!/mapbox-gl|maplibre-gl|style-spec/.test(filename), filename);
      const path = filename.split(sep).join('/');
      if (path.includes('/modules/')) {
        assert.ok(path.endsWith('/context/index.js') || path.endsWith('/context.js'), filename);
      }
    }
    // Loading each actual Map entry must not inline another copy of its context.
    for (const flavor of ['mapbox', 'maplibre']) {
      require('@vis.gl/react-' + flavor);
      await import('@vis.gl/react-' + flavor);
      require('react-map-gl/' + flavor);
      await import('react-map-gl/' + flavor);
    }
    const mapContexts = created.filter(context => /MapContext$/.test(context.displayName || ''));
    assert.deepEqual(mapContexts, contexts);
  `
    ],
    {cwd: process.cwd(), stdio: 'pipe'}
  );
});

test('published context types retain MapRef methods and nullable provider values', () => {
  const cache = join(process.cwd(), 'node_modules/.cache');
  mkdirSync(cache, {recursive: true});
  const directory = mkdtempSync(join(cache, 'context-types-'));
  try {
    const filename = join(directory, 'consumer.mts');
    writeFileSync(
      filename,
      ['mapbox', 'maplibre']
        .map(
          (flavor, index) => `
      import {MapContext as Context${index}, type MapContextValue as Value${index}} from 'react-map-gl/${flavor}/context';
      import {useContext as read${index}} from 'react';
      const value${index}: Value${index} | null = read${index}(Context${index});
      // @ts-expect-error A consumer outside Map receives null.
      value${index}.map.getMap();
      if (value${index}) {
        value${index}.map.getMap();
        // @ts-expect-error MapRef must retain its actual method types.
        value${index}.map.notAMapMethod();
      }
    `
        )
        .join('\n')
    );
    const program = ts.createProgram([filename], {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      strict: true,
      noEmit: true,
      // Existing MapLibre declarations omit extensions required by NodeNext.
      skipLibCheck: true,
      types: []
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    expect(
      diagnostics.map(
        diagnostic =>
          `${diagnostic.file?.fileName}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`
      )
    ).toEqual([]);
  } finally {
    rmSync(directory, {recursive: true, force: true});
  }
});
