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

For web pages it shows the page itself, without running its scripts, and its source. If the page redirects, it shows where to instead of going there.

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

**Host permission justification:** The extension's scripts run on Proton Mail to notice when you click an attachment it can show, take the file Proton is about to save, and show it in a viewer on the page. It runs on no other site.

## Firefox Add-ons

**Category:** Social & Communication

**Contributions URL:** https://buymeacoffee.com/joegarb

**Notes to reviewer:** in `firefox-reviewer-notes.txt`.
