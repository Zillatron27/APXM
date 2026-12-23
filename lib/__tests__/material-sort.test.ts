import { describe, expect, it } from 'vitest';
import { compareByCategory } from '../material-sort';

const sorted = (...tickers: string[]) => tickers.sort(compareByCategory);

describe('compareByCategory', () => {
  it('groups by category A–Z, then by ticker', () => {
    // alloys, elements, metals, ores
    expect(sorted('FEO', 'FE', 'C', 'AL', 'BRO', 'ALO')).toEqual(['BRO', 'C', 'AL', 'FE', 'ALO', 'FEO']);
  });

  it('uses the set order for consumables and fuels, unlisted tickers after it', () => {
    expect(sorted('PWO', 'EXO', 'COF', 'RAT', 'DW')).toEqual(['DW', 'RAT', 'EXO', 'COF', 'PWO']);
    expect(sorted('VF', 'FF', 'SF')).toEqual(['SF', 'FF', 'VF']);
  });

  it('puts materials with no known category last', () => {
    expect(sorted('ZZZ', 'AAAA', 'FE')).toEqual(['FE', 'AAAA', 'ZZZ']);
  });
});
