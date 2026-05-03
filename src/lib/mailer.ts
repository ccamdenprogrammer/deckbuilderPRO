// Outbound email abstraction.
//
// Default impl: prints the email to the server log so dev/CI flows work
// without an SMTP / API setup. The password-reset flow surfaces the link via
// the log so a developer can paste it into the browser.
//
// To plug in a real provider (Resend, SES, Postmark) in production, set the
// MAILER env to the provider name and add the corresponding case below. The
// call sites only know the `mailer.send(...)` interface.

import { log } from "@/lib/log";

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

class ConsoleMailer implements Mailer {
  async send(email: Email): Promise<void> {
    log.info("mail.send", {
      provider: "console",
      to: email.to,
      subject: email.subject,
      // body is logged verbatim so devs can grab reset links from the terminal.
      body: email.text
    });
  }
}

export const mailer: Mailer = new ConsoleMailer();
