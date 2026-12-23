// The main-world typing sequence behind Send Ship's destination field.

import { describe, it, expect } from 'vitest';
import { driveType } from '../input-bridge';
import { installInputBridge } from '../input-bridge-main';

installInputBridge();

describe('driveType', () => {
  it('suppresses the on-screen keyboard before the field takes focus', async () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    const modeAtFocus: (string | null)[] = [];
    input.addEventListener('focus', () => modeAtFocus.push(input.getAttribute('inputmode')));

    await expect(driveType(input, 'AB')).resolves.toBe(true);

    expect(modeAtFocus).toEqual(['none']);
    expect(input.value).toBe('AB');
  });
});
