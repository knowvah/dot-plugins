import { describe, it, expect } from 'vitest';
import raw from '../data/messages.json';
import { message, MESSAGE_IDS, type MessageId } from './messages.js';

describe('MESSAGE_IDS', () => {
  it('lists the ids of data/messages.json, in the file\'s order', () => {
    expect([...MESSAGE_IDS]).toEqual(Object.keys(raw));
  });
});

describe('message', () => {
  it('replaces {0} with the first argument', () => {
    expect(message('unknown-attribute', 'colour')).toBe('Unknown attribute "colour".');
  });

  it('replaces every placeholder with the argument of its number', () => {
    expect(message('misplaced-attribute', 'rankdir', 'a node', 'graph')).toBe(
      '"rankdir" does not apply to a node. It applies to: graph.',
    );
  });

  it('returns a text without placeholders unchanged', () => {
    expect(message('edge-operator.directed')).toBe('A digraph joins nodes with "->", not "--".');
  });

  it('keeps an argument that looks like a placeholder as it is', () => {
    expect(message('invalid-value', '{1}', 'shape')).toBe('"{1}" is not a value of shape.');
  });

  it('throws an error that names an id the file does not have', () => {
    expect(() => message('no-such-id' as MessageId)).toThrow('Unknown message id "no-such-id"');
  });

  it('throws when the text asks for an argument that was not given', () => {
    expect(() => message('unknown-attribute')).toThrow('Message "unknown-attribute" needs argument 0');
  });
});
