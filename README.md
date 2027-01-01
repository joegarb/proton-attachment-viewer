# Attachment Viewer for Proton Mail

_Unofficial: not affiliated with or endorsed by Proton AG._

A Chrome and Firefox extension that previews attachment file types [Proton Mail](https://mail.proton.me) can't natively preview, including emails (`.eml`, `.msg`) and web pages (`.html`), seamlessly inside Proton. Click one, and instead of downloading or showing as source code, it opens in a viewer over the page, styled with your Proton theme.

It handles:

- **`.eml`**: emails attached to other emails, such as a forwarded message. See [Emails](docs/email.md).
- **`.msg`**: Outlook's email format. See [Emails](docs/email.md).
- **`.html`, `.htm`**: web pages, which Proton shows as source code. See [Web pages](docs/html.md).

To see which types Proton previews itself, look at `isPreviewAvailable` in Proton's [preview.ts](https://github.com/ProtonMail/WebClients/blob/main/packages/shared/lib/helpers/preview.ts) and the type checks it uses in [mimetype.ts](https://github.com/ProtonMail/WebClients/blob/main/packages/shared/lib/helpers/mimetype.ts). Mail uses the same list, minus SVG (`canPreviewAttachment` in [attachment.ts](https://github.com/ProtonMail/WebClients/blob/main/packages/mail-message/src/helpers/attachment/attachment.ts)).

## Privacy and safety

See also the [privacy policy](PRIVACY.md).

- **No network requests.** The extension never contacts any server, Proton's or anyone else's. There's no analytics or tracking.
- **Nothing is sent or stored.** Files are read inside the extension and dropped when you close the viewer.
- **Access to `mail.proton.me` only.** It asks for no other permissions, and can't see your other tabs or browsing.
- **No use of your Proton login or Proton's API.** It only reads an attachment when you click its name, after Proton has decrypted it as it would for a download.
- **Emails and web pages can't run code.** They're shown in a locked-down frame, and their remote content (images, stylesheets, fonts) stays blocked until you allow it. That's the one time anything loads from the internet, and it's the email or page loading it, not the extension. See [Emails](docs/email.md) and [Web pages](docs/html.md).

## In Proton

Clicking an attachment's name in Proton, or the file-type icon before it, opens the viewer, and Proton's tooltip for it says "Preview" rather than "Download". When an attachment's name and type don't say what it is, as when an email or web page is sent without its extension, the extension looks at its content after you click its name: an email or web page opens in the viewer, and anything else downloads as normal. Attachments sent without an extension may arrive with `.bin` added to their name. For names ending in `.bin` or with no extension, the tooltip says "Download or preview". For types Proton previews itself, such as HTML, the extension sends the click to the file's download icon instead (see [Web pages](docs/html.md)). Everything else downloads as normal: Proton's download icon, Export on a message, and the download button in the viewer.

### If Proton changes its app

The extension relies on how Proton's web app shows and saves attachments, which Proton can change at any time. If that happens, it should fail safely: attachments just download as they would without the extension. When it can't find the attachments' name buttons, it also logs a warning in the browser console saying which setting in `config.ts` to update. If it stops working for you, please open an issue.

## How it works

Proton decrypts an attachment in the page and saves it through a `blob:` URL. A content script in the page's own JavaScript context watches for that, and when the file is a type listed in `config.ts`, it stops the download and passes the bytes to a second content script, which opens the viewer. The viewer has the extension's background script read the file, because in Firefox the email libraries don't work in a script inside the page.

## Adding a file type

1. Add an entry to `FILE_TYPES` in `config.ts`.
2. If an existing viewer fits (for another email format, add a reader to `viewers/email/readers.ts`), you're done. Otherwise add a viewer under `viewers/<name>/` that implements `Viewer` from `viewers/types.ts`, and register it in `viewers/index.ts`.
3. Describe it in `docs/<name>.md`, and link that from the list at the top of this README.

Proton-specific settings (the site, how to find an attachment's name button, and the "Preview" labels) are also in `config.ts`.

## Install

- **Chrome:** install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/ndmipfmhedooenklhcjdhjpjhjkkdblf).
- **Firefox:** install it from [Firefox Add-ons](https://addons.mozilla.org/addon/proton-attachment-viewer/).

Or build it from source:

```sh
npm install
npm run build           # Chrome: .output/chrome-mv3
npm run build:firefox   # Firefox: .output/firefox-mv3
```

- **Chrome:** go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick `.output/chrome-mv3`.
- **Firefox:** go to `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `.output/firefox-mv3/manifest.json`. Firefox removes it when it restarts.

## Development

```sh
npm run dev            # Chrome, reloads on change
npm run dev:firefox    # Firefox
npm test
npm run test:extension # the built extension in Chromium, on a copy of Proton's attachment list
npm run compile        # type check
npm run lint:firefox   # Firefox's add-on checks, after build:firefox
```

Tests named `*.browser.test.ts` run in headless Firefox and Chrome, for things jsdom gets wrong. `npm run test:extension` builds the Chrome extension and loads it in Chromium on a copy of Proton's attachment list, to check which clicks open the viewer and which download. Before running either, run `npx playwright install firefox chromium`.

The extension's text is in `locales/en.yml`, and it shows in the browser's language when there's a file for it. To add a language, copy that file to `locales/<code>.yml`, translate the messages and set `locale` to the language's code. Proton's attachment labels only change when Proton is in the same language.

The test emails in `tests/fixtures` are made up. `tests/fixtures/make-msg.mjs` builds the `.msg` one.

`store/` holds the icon source, the store listing text and screenshots. To redo the screenshots, take three in Proton with the dark theme, at 2x: the attachment tooltip in a 1280x800 window, then an email's Message tab and `council-tax-bill.html` sent as an attachment, both in Firefox's Responsive Design Mode at 1000x800. Then run `node store/screenshots/make.mjs <one> <two> <three>`, with `-` for any to keep. It needs Firefox.

## Releasing

1. In a PR, run `npm version 0.4.0 --no-git-tag-version` (with the new version) to bump `package.json` and `package-lock.json`, and merge it.
2. Publish a GitHub release tagged with that version, such as `v0.4.0`. Its description becomes the Firefox release notes, which Firefox shows as plain text, so write it in sentences rather than Markdown, and don't use GitHub's "Generate release notes".

The [Release workflow](.github/workflows/release.yml) then builds the zips, submits them to both stores for review and attaches them to the release. The notes to the Firefox reviewer come from `store/firefox-reviewer-notes.txt`. Listing text and screenshots aren't sent: change those in each store by hand.

### One-time setup

Add these as repository secrets (Settings → Secrets and variables → Actions):

- **Firefox:** on the Developer Hub's [Manage API Keys](https://addons.mozilla.org/developers/addon/api/key/) page, generate credentials. Save the JWT issuer as `FIREFOX_JWT_ISSUER` and the JWT secret as `FIREFOX_JWT_SECRET`.
- **Chrome** ([Google's guide](https://developer.chrome.com/docs/webstore/service-accounts)):
  1. In the Google Cloud console, create a project and enable the **Chrome Web Store API**.
  2. Create a service account (it needs no roles), then create a JSON key for it.
  3. In the Chrome Web Store Developer Dashboard, go to **Settings** and add the service account's email under **Service account**.
  4. Save the key's `client_email` as `CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL`, its `private_key` as `CHROME_SERVICE_ACCOUNT_PRIVATE_KEY`, and your publisher ID (the ID after `devconsole/` in the dashboard's address) as `CHROME_PUBLISHER_ID`.

To check them, run the Release workflow by hand from the Actions tab: it signs in to both stores without submitting anything.

## Support the project

If it's useful to you, you can [buy me a coffee](https://buymeacoffee.com/joegarb).

## Trademarks

Proton and Proton Mail are trademarks of Proton AG. This project is independent and isn't affiliated with or endorsed by Proton AG.
