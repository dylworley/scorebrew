import { describe, expect, it } from 'vitest';
import { linkCodeFrom } from '../lambda/link-message';

describe('linkCodeFrom', () => {
    it('reads the code, ignoring case and outer spaces', () => {
        expect(linkCodeFrom('LINK K7MQ2XRT')).toBe('K7MQ2XRT');
        expect(linkCodeFrom(' link k7mq2xrt ')).toBe('K7MQ2XRT');
    });

    it.each(['', 'LINK', 'LINK K7MQ2XR', 'LINK K7MQ2XRTT', 'LINKK7MQ2XRT', 'LINK K7MQ2XR0', 'please LINK K7MQ2XRT'])(
        'ignores "%s"',
        (text) => expect(linkCodeFrom(text)).toBeUndefined(),
    );

    it('copes with no text at all', () => {
        expect(linkCodeFrom(undefined)).toBeUndefined();
    });
});
