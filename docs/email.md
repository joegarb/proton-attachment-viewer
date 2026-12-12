# Emails (`.eml`, `.msg`)

The email viewer shows:

- The headers (From, To, Cc, Reply-To when it differs from From, and the date in your local time) and the HTML body. Scripts never run, and remote content (images, stylesheets, fonts) stays blocked until you click **Load remote content**.
- The plain-text part, all headers and the source.
- SPF, DKIM and DMARC results from each server the email passed through, earliest first, with the less obvious values explained.
- Its attachments. Images and text files can be previewed, attached emails and web pages open in the viewer, and any attachment can be saved.

For `.msg` files, the original internet headers (and so Reply-To and the authentication results) are only there for received mail, not for drafts or sent items. When Outlook stored the body only as RTF, the viewer recovers the HTML wrapped inside it, or falls back to plain text.

## Less protected than Proton's own email view

Proton applies its own protections when it shows an email. Attachments opened here don't get them:

- **Remote content loads directly.** Once you click **Load remote content**, images, stylesheets and fonts come straight from the sender's servers, so they see your IP address and that you opened the email. Proton instead loads remote images through its own proxy, which hides your IP address.
- **Links open directly.** Clicking a link in the email opens it in a new tab with no confirmation, and any tracking redirect in it still runs. Proton's link confirmation and its tracking protection don't apply.
- **No checks on the attached email itself.** Proton's spam and phishing warnings, and its sender verification, cover the email you received, not emails attached to it. The **Authentication** tab shows the SPF, DKIM and DMARC results recorded in the attached email's own headers, but nothing checks them again, and whoever made the file could have written them.

## Can an attached email reach my inbox?

No, whether or not you load remote content. Reaching your inbox would mean running code in Proton's page, or reading it:

- **No code from the email runs.** The email is shown in a sandboxed frame without `allow-scripts`, and nothing in the email can turn scripts back on. Remote content is only images, stylesheets and fonts, none of which run code.
- **The frame can't see Proton's page.** Without `allow-same-origin`, the browser treats the frame as its own anonymous site: it can't read Proton's page, storage or cookies. Remote stylesheets only style the email inside the frame.
- **Nothing from the email goes into Proton's page as HTML.** The viewer adds the email's headers, attachment names and other text as plain text. Only the frame gets the HTML, after `buildSrcdoc` in `viewers/html-frame.ts` removes anything that could send it to another page or make requests on its own.
- **The file readers don't run anything from the file.** They turn bytes into text and data. A malformed file can make them fail, nothing more.

This is how Proton shows every email you receive, too: untrusted HTML in a frame inside its page. What loading remote content does cost is privacy, as described above.
