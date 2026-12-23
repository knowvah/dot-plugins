import type { CreateFisheye, FisheyeView } from '../../src/data/focus.js';

/** Nodes this many places from the focus, in their order in the file, stay as they are. */
export const KEPT = 2;
const PER_DOT = 4;

/**
 * Stands in for dot-engine's fisheye, with the same promises: nodes near the focus stay, and the rest merge into
 * dots that are the same for every focus. Here "near" is by index, and everything is on one line.
 */
export const fakeFisheye: CreateFisheye = ({ positions, edges }) => {
  const nodeCount = positions.length / 2;
  return {
    focus(node, { width }): FisheyeView {
      const itemOf = new Uint32Array(nodeCount);
      const [ids, counts, representatives] = [[], [], []] as [number[], number[], number[]];
      const add = (id: number, members: number[]) => {
        for (const member of members) itemOf[member] = ids.length;
        ids.push(id);
        counts.push(members.length);
        representatives.push(members[0]!);
      };
      for (let first = 0; first < nodeCount; first += PER_DOT) {
        const members = Array.from({ length: Math.min(PER_DOT, nodeCount - first) }, (_, i) => first + i);
        const isNear = members.some((member) => Math.abs(member - node) <= KEPT);
        if (isNear) for (const member of members) add(member, [member]);
        else add(nodeCount + first / PER_DOT, members);
      }
      const pairs = new Set<string>();
      for (let i = 0; i < edges.length; i += 2) {
        const [a, b] = [itemOf[edges[i]!]!, itemOf[edges[i + 1]!]!];
        if (a !== b) pairs.add(`${Math.min(a, b)},${Math.max(a, b)}`);
      }
      return {
        ids: Uint32Array.from(ids), counts: Uint32Array.from(counts), representatives: Uint32Array.from(representatives), itemOf,
        positions: Float32Array.from(ids.flatMap((_, i) => [(i * width) / Math.max(1, ids.length - 1), 0])),
        edges: Uint32Array.from([...pairs].flatMap((pair) => pair.split(',').map(Number))),
      };
    },
  };
};
