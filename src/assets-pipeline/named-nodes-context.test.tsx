import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { NamedNodesContext, useNamedNode, useNamedNodes } from './named-nodes-context';
import type { NamedNodeMap } from './loaders/types';

describe('named-nodes-context hooks', () => {
  it('useNamedNode resolves the named node from the ancestral BlenderAsset', () => {
    const spire = new Group();
    spire.name = 'Spire';
    const nodes: NamedNodeMap = { Spire: spire };
    let found: unknown = 'unset';
    const Probe = () => {
      found = useNamedNode('Spire');
      return null;
    };
    renderToStaticMarkup(createElement(NamedNodesContext.Provider, { value: nodes }, createElement(Probe)));
    expect(found).toBe(spire);
  });

  it('useNamedNode returns null when the name does not exist', () => {
    let found: unknown = 'unset';
    const Probe = () => {
      found = useNamedNode('Nope');
      return null;
    };
    renderToStaticMarkup(createElement(NamedNodesContext.Provider, { value: {} }, createElement(Probe)));
    expect(found).toBeNull();
  });

  it('useNamedNodes returns the full node map', () => {
    const nodes: NamedNodeMap = { Base: new Group() };
    let captured: NamedNodeMap = {};
    const Probe = () => {
      captured = useNamedNodes();
      return null;
    };
    renderToStaticMarkup(createElement(NamedNodesContext.Provider, { value: nodes }, createElement(Probe)));
    expect(captured).toBe(nodes);
  });

  it('defaults to an empty map outside a BlenderAsset (no crash)', () => {
    let captured: NamedNodeMap | undefined;
    const Probe = () => {
      captured = useNamedNodes();
      return null;
    };
    renderToStaticMarkup(createElement(Probe));
    expect(captured).toEqual({});
  });
});
