import { describe, expect, test } from 'vitest';
import * as path from 'path';
import * as fs from 'fs';

import { getParser } from '../ConditionParser';

const dataDir = path.join(__dirname, '..', 'data');

// Skill data names these conditions `..._opponent_count_...`. They were once registered without
// "opponent", so every skill using one crashed when it was built.
describe('conditions on rushed opponents', () => {
	for (const region of ['jp', 'global']) {
		test(`every one used by ${region} skills is registered`, () => {
			const json = fs.readFileSync(path.join(dataDir, region, 'skill_data.json'), 'utf8');
			const conditions = new Set(json.match(/(?:running_style_)?temptation_opponent_count_[a-z]+/g));
			expect(conditions.size).toBeGreaterThan(0);
			const {parse, tokenize} = getParser();
			conditions.forEach(c => expect(() => parse(tokenize(`${c}>=1`))).not.toThrow());
		});
	}
});
