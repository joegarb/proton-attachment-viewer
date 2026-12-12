# Store listings

## Both stores

**Name:** Attachment Viewer for Proton Mail

**Summary:** Previews attachments Proton Mail can't natively preview, including emails (.eml, .msg) and web pages (.html), right inside Proton.

**Description:**

```
Click an email (.eml or .msg) or web page (.html) attachment in Proton Mail and it opens in a viewer over the page, instead of downloading or showing as code. The viewer matches your Proton theme.

For emails it shows:
• The headers and the formatted message
• The plain-text part, all headers and the source
• SPF, DKIM and DMARC results recorded by each server the email passed through
• Its attachments, with previews for images and text, and Open for emails inside emails

For web pages it shows the page as it would look in a browser, and its source. If the page redirects, it shows where to instead of going there.

Private and safe:
• Nothing is sent or stored, and the extension makes no network requests. There's no analytics or tracking.
• It runs only on mail.proton.me and asks for no other permissions.
• Emails and web pages can't run code, and their forms can't send anything. Their remote content (images, stylesheets, fonts) stays blocked until you allow it.

Everything else downloads as normal: Proton's download icon, Export on a message, and the download button in the viewer.

Open source: https://github.com/joegarb/proton-attachment-viewer
Buy me a coffee: https://buymeacoffee.com/joegarb

Unofficial: not affiliated with or endorsed by Proton AG. Proton and Proton Mail are trademarks of Proton AG.
```

**Support:** https://github.com/joegarb/proton-attachment-viewer/issues

**Privacy policy:** https://github.com/joegarb/proton-attachment-viewer/blob/main/PRIVACY.md

## Chrome Web Store

**Category:** Communication

**Single purpose:** Shows email (.eml, .msg) and web page (.html) attachments in Proton Mail in a viewer, instead of downloading them.

**Host permission justification:** The extension's scripts run on Proton Mail to notice when you click the name of an attachment it can show, take the file Proton is about to save, and show it in a viewer on the page. It runs on no other site.

## Firefox Add-ons

**Category:** Social & Communication

**Contributions URL:** https://buymeacoffee.com/joegarb

**Notes to reviewer:**

```
Build: Node 24 and npm 11, on macOS or Linux. From the source zip, run:
  npm ci
  npm run zip:firefox
The add-on is .output/proton-attachment-viewer-<version>-firefox.zip. WXT generates the manifest and bundles and minifies the code with Vite.

How it works: download-hook.js runs in the page's own context (world: MAIN) on mail.proton.me. It wraps URL.createObjectURL, URL.revokeObjectURL, HTMLAnchorElement.prototype.click and EventTarget.prototype.dispatchEvent to see the blob: downloads Proton makes. When the user has just clicked the name of an .eml, .msg or .html attachment, the file Proton is about to save goes to the viewer instead. Proton previews .html itself, so for those the click on the name is stopped and sent to the attachment's own download icon. Every other download goes ahead unchanged. proton.js shows the viewer, and the background script reads the email, because in Firefox the email libraries fail inside a content script (Blob and TextEncoder come from the page).

The Node polyfills in the bundle (buffer, stream, events, string_decoder) are there for the .msg libraries.

To test: in Proton Mail, send yourself an email with tests/fixtures/forwarded.eml from the source zip attached, then click the attachment's name. For web pages, do the same with store/screenshots/council-tax-bill.html.
```
