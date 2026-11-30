import { describe, expect, it } from 'vitest';
import type { ConceptNode } from '../src/lib/graph';
import { cssVarName, initialPositions, labelBox, levelGridLayout, nodeBorder, nodeSize, searchNodes } from '../src/components/graph/graph-style';

function node(id: string, level: 1 | 2 | 3 | 4 | 5, track: string, title = id, titleEn = id): ConceptNode {
  return { id, title, titleEn, aliases: [], level, tracks: [track], summary: '', status: 'planned' };
}

const nodes: ConceptNode[] = [
  node('hartree-fock', 2, 'electronic-structure', '하트리–폭 방법', 'Hartree-Fock method'),
  node('unrestricted-hartree-fock', 2, 'electronic-structure', '비제한 하트리–폭', 'Unrestricted HF'),
  node('mctdh', 5, 'electronic-structure', '다배치 시간 의존 하트리 방법', 'MCTDH'),
  node('vector-space', 1, 'math', '벡터 공간', 'Vector space'),
];

describe('graph-style', () => {
  it('sizes and borders grow with level', () => {
    for (let l = 1; l < 5; l++) {
      expect(nodeSize(l + 1)).toBeGreaterThan(nodeSize(l));
      expect(nodeBorder(l + 1)).toBeGreaterThan(nodeBorder(l));
    }
  });

  it('extracts css variable names', () => {
    expect(cssVarName('var(--track-math)')).toBe('--track-math');
    expect(cssVarName('#fff')).toBeUndefined();
  });

  it('search ranks title prefix first, then substring, then level', () => {
    expect(searchNodes(nodes, '하트리').map((n) => n.id)).toEqual(['hartree-fock', 'unrestricted-hartree-fock', 'mctdh']);
    expect(searchNodes(nodes, 'vector')[0]?.id).toBe('vector-space');
    expect(searchNodes(nodes, '   ')).toEqual([]);
  });

  it('initial positions cover every node', () => {
    const pos = initialPositions(nodes, ['math', 'electronic-structure']);
    expect(pos.size).toBe(nodes.length);
  });

  it('level grid puts higher levels to the right and never overlaps nodes', () => {
    const g = levelGridLayout(nodes, ['math', 'electronic-structure']);
    expect(g.positions.get('mctdh')!.x).toBeGreaterThan(g.positions.get('hartree-fock')!.x);
    const seen = new Set([...g.positions.values()].map((p) => `${p.x},${p.y}`));
    expect(seen.size).toBe(nodes.length);
  });

  it('label box grows with text', () => {
    expect(labelBox('가나다라마바사아자차카타파하', 12).h).toBeGreaterThan(labelBox('가', 12).h);
  });
});
