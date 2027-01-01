import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { welcomeEmail, welcomeText } from './emails';

const ses = new SESv2Client({});

export async function sendWelcome(to: string, name: string) {
    const siteUrl = process.env.SITE_URL!;
    await ses.send(new SendEmailCommand({
        FromEmailAddress: process.env.MAIL_FROM,
        Destination: { ToAddresses: [to] },
        Content: {
            Simple: {
                Subject: { Data: 'Welcome to Scorebrew: your first score in three steps', Charset: 'UTF-8' },
                Body: {
                    Html: { Data: welcomeEmail(name, siteUrl), Charset: 'UTF-8' },
                    Text: { Data: welcomeText(name, siteUrl), Charset: 'UTF-8' },
                },
            },
        },
        // Cognito only waits 5 seconds for us, so give up before it does
    }), { abortSignal: AbortSignal.timeout(2500) });
}
