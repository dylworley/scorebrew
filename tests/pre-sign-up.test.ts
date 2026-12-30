import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler } from '../lambda/pre-sign-up';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/client-cognito-identity-provider', () => ({
    CognitoIdentityProviderClient: class { send = send; },
    ListUsersCommand: class { constructor(public input: any) {} },
}));

const event = (username: string | undefined = 'new_player', email = 'new@example.com') => ({
    userPoolId: 'pool-1',
    request: { userAttributes: { email, name: 'New Player' }, clientMetadata: username ? { username } : undefined },
}) as any;

const run = (input: any) => handler(input, {} as any, () => {});

// pretend these filters match an existing account
function existing(matches: Record<string, string>) {
    send.mockImplementation(async ({ input }) => {
        const status = matches[input.Filter];
        return { Users: status ? [{ UserStatus: status }] : [] };
    });
}

beforeEach(() => {
    send.mockReset();
    existing({});
});

describe('pre sign up', () => {
    it('lets a new email and username through', async () => {
        const input = event();

        expect(await run(input)).toBe(input);
        expect(send.mock.calls.map(([command]) => command.input.Filter)).toEqual([
            'email = "new@example.com"',
            'preferred_username = "new_player"',
        ]);
    });

    it('refuses an email that has an account', async () => {
        existing({ 'email = "new@example.com"': 'CONFIRMED' });

        await expect(run(event())).rejects.toThrow('EMAIL_TAKEN');
    });

    it('refuses a username that is taken', async () => {
        existing({ 'preferred_username = "new_player"': 'CONFIRMED' });

        await expect(run(event())).rejects.toThrow('USERNAME_TAKEN');
    });

    it('ignores a sign up that was never confirmed', async () => {
        existing({ 'email = "new@example.com"': 'UNCONFIRMED' });

        await expect(run(event())).resolves.toBeDefined();
    });

    it('looks past the first page', async () => {
        send.mockImplementation(async ({ input }) => {
            if (!input.Filter.startsWith('email')) return { Users: [] };
            return input.PaginationToken ? { Users: [{ UserStatus: 'CONFIRMED' }] } : { Users: [], PaginationToken: 'next' };
        });

        await expect(run(event())).rejects.toThrow('EMAIL_TAKEN');
    });

    it.each(['ab', 'a b', 'x" or "', 'f_u_c_k'])('refuses the username %s without searching', async (name) => {
        await expect(run(event(name))).rejects.toThrow('USERNAME_NOT_ALLOWED');
        expect(send).not.toHaveBeenCalled();
    });

    it('escapes quotes in the email so they cannot change the search', async () => {
        await run(event(undefined, 'a"b@example.com'));

        expect(send.mock.calls[0][0].input.Filter).toBe('email = "a\\"b@example.com"');
    });
});
