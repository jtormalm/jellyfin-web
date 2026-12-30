import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { CONTINUE_WATCHING_FIELDS_CSV } from './homeFields';

describe('homeFields', () => {
    it('keeps index.html Continue Watching prefetch fields in sync with CONTINUE_WATCHING_FIELDS_CSV', () => {
        const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
        const match = /var cwFields = '([^']+)';/.exec(html);
        expect(match).not.toBeNull();
        expect(match?.[1]).toBe(CONTINUE_WATCHING_FIELDS_CSV);
    });
});
