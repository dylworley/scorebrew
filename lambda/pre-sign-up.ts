import type { PreSignUpTriggerHandler } from 'aws-lambda';
import { CognitoIdentityProviderClient, ListUsersCommand } from '@aws-sdk/client-cognito-identity-provider';
import { isOffensive, VALID_USERNAME } from './username-rules';

const cognito = new CognitoIdentityProviderClient({});

async function isTaken(userPoolId: string, attribute: 'email' | 'preferred_username', value: string) {
    // Quotes would otherwise end the filter early
    const Filter = `${attribute} = "${value.replace(/[\\"]/g, '\\$&')}"`;
    let PaginationToken: string | undefined;
    do {
        const page = await cognito.send(new ListUsersCommand({ UserPoolId: userPoolId, Filter, PaginationToken }));
        // A sign up that was never confirmed doesn't hold on to anything
        if (page.Users?.some((user) => user.UserStatus !== 'UNCONFIRMED')) return true;
        PaginationToken = page.PaginationToken;
    } while (PaginationToken);
    return false;
}

// Runs before Cognito creates an account. Throwing stops the sign up,
// and the website turns the word in capitals into a message
export const handler: PreSignUpTriggerHandler = async (event) => {
    const { email } = event.request.userAttributes;
    // The username isn't a Cognito attribute yet, so the website sends it alongside
    const username = event.request.clientMetadata?.username;

    if (username !== undefined && (!VALID_USERNAME.test(username) || isOffensive(username))) {
        throw new Error('USERNAME_NOT_ALLOWED');
    }

    const [emailTaken, usernameTaken] = await Promise.all([
        email ? isTaken(event.userPoolId, 'email', email) : false,
        username ? isTaken(event.userPoolId, 'preferred_username', username) : false,
    ]);
    if (emailTaken) throw new Error('EMAIL_TAKEN');
    if (usernameTaken) throw new Error('USERNAME_TAKEN');

    return event;
};
