# Web pages (`.html`, `.htm`)

Proton shows an HTML attachment as its source code. The HTML viewer shows the page itself, filling the viewer, with its source on a second tab.

Above the page:

- A note that scripts don't run, and that web pages sent as attachments are often used to fake sign-in pages.
- When the page would redirect (`<meta http-equiv="refresh">`), where to. Some systems send a page that only redirects to the real file, and the viewer shows you the address instead of going there.
- When the page has remote content (images, stylesheets, fonts), a **Load remote content** button, as for emails.

## Opening one

Proton previews HTML itself, so clicking the name of an HTML file doesn't download it, and the extension never sees the file. Instead, the extension catches that click before Proton does and clicks the file's download icon, and opens the viewer with that download. The download icon itself still downloads. If the extension can't find the download icon, it leaves the click to Proton, and Proton's own preview opens.

## Why show the page at all

Gmail and Proton both show HTML attachments as source code, most likely because they're a common way to send fake sign-in pages, and showing the page inside the mail app would lend it the app's trust. Shown here, the page can't do any more than an HTML email in Proton can: see below. The alternative most people take, downloading the file and opening it in a browser, lets its scripts run and its forms send what you type. The note above the page is there for the rest of the risk: a convincing page that links to a real phishing site.

## What a page can't do

The page is shown like an email body: in a sandboxed frame, with a content security policy (CSP) and with some of its HTML removed by `buildSrcdoc` in `viewers/html-frame.ts`. So it can't:

- **Run scripts**, including `javascript:` links and handlers like `onclick`. The frame has no `allow-scripts`, and loading remote content doesn't change that.
- **Reach Proton's page.** Without `allow-same-origin`, the frame is its own anonymous site, with no access to Proton's page, storage or cookies. It can't draw outside its own box.
- **Submit forms.** You can type in a form, but the frame has no `allow-forms`.
- **Navigate away** from the page, or Proton's tab. Meta refresh and `<base>` are removed, links open in a new tab, and the frame has no `allow-top-navigation`.
- **Download files**, embed other pages or plugins, or play video or audio. The sandbox blocks downloads, and the CSP blocks the rest, even after you load remote content: that only allows images, stylesheets and fonts.
- **Load anything before you allow it.** The CSP blocks every request, including link pre-loading and `ping`, until you click **Load remote content**.
- **Tell remote servers where it's shown.** The page gets a no-referrer policy, and its own referrer settings are removed, so loading remote content doesn't send the address of Proton's page.

The **Load remote content** button only appears when the viewer finds remote content in the page. It looks in the usual places, but the CSP is what blocks remote content, and it blocks all of it: if the viewer misses something, the page just shows without it and without the button.

There's no size limit. A very large file might make the tab slow while it opens.

## Less protected than Proton's own email view

As for emails (see [Emails](email.md)): remote content loads straight from its servers rather than through Proton's image proxy, links open without Proton's link confirmation, and Proton's phishing checks cover the email you received, not the files attached to it.
