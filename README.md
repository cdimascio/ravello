# Ravello

A custom, dark, photo-led site for Ravello, an independent indie alt-rock singer-songwriter. Built as a static React app so it can be hosted inexpensively on AWS without an always-running server.

## Local development

```sh
npm ci
npm run dev
```

Create a production build with `npm run build`. It also generates the public show feed at `dist/api/shows.json`.

## Shows and media

Show entries live in `content/shows/` as JSON files. The build gathers them into a static read-only JSON endpoint at `/api/shows.json`; the site uses the same entries for the Upcoming Shows list and month calendar.

The `.pages.yml` configuration is ready for the hosted Pages CMS. There is no `/admin` page on the public site. Sign in at [app.pagescms.org](https://app.pagescms.org) with GitHub, connect the `cdimascio/ravello` repository, then open **Upcoming shows → Add a show**. The form includes date, venue, city, region, time, ticket link, and cancellation status. Saving commits the show to the repository; GitHub Actions can publish it after deployment is connected. The **Artist profile and links** form edits the bio, Spotify, YouTube, contact, and public MailerLite embed details.

### Admin and content storage

Pages CMS is the admin tool; GitHub is the content store. Shows are individual JSON files in `content/shows/`, and profile details are in `content/site.json`. A save creates a Git commit, which triggers the `main` deployment workflow. The build also creates a read-only `api/shows.json` feed for the calendar. This keeps the site easy to edit and avoids a separate login system, API, Lambda, or DynamoDB table. Show information is public by design. Pages CMS image uploads are configured to store files under `public/uploads/` in the repository; only upload photos and artwork you have permission to publish.

If you later need non-technical event collaborators, draft approvals, or private show data, we can add a protected admin and API. For the current single-owner workflow, Pages CMS plus Git version history is simpler and cheaper.

The supplied YouTube video is already configured. Spotify can be added by entering an artist, album, or playlist URL in the profile editor.

## Mailing list

The site has a styled mailing-list section and a MailerLite embedded-form integration. The form appears when the account ID and embedded form ID are entered in **Artist profile and links** in Pages CMS. To prepare it, create a MailerLite group and embedded signup form, enable double opt-in and a consent notice, then copy the account ID and short form ID from MailerLite’s embed code into those profile fields. These are public embed identifiers; no private API key or subscriber data is stored in this website.

Use Pages CMS to edit the site and shows. Use the [MailerLite dashboard](https://dashboard.mailerlite.com/) to manage the list; choose **Subscribers → Add subscribers → Add single subscriber** to add someone who has agreed to receive updates. This separate dashboard is the mailing-list admin, because subscriber records should not be kept in the site’s public Git repository. MailerLite’s free plan currently supports up to 250 active subscribers and 2,500 emails per month; check its current limits before relying on them.

See [MailerLite’s embedded-form setup](https://www.mailerlite.com/help/how-to-add-a-form-to-your-website) and [subscriber import and manual-add steps](https://www.mailerlite.com/help/how-to-import-subscribers).

## AWS deployment

The `infra/` directory defines private S3 and CloudFront hosting for both the artist website and tuner, ACM TLS, Route 53 records, and GitHub OIDC deploy roles. See [`infra/README.md`](infra/README.md) for setup. The artist website and tuner use separate buckets and deploy workflows, with one shared CloudFront distribution routing `/tuner` to the tuner.

## Design status

The layout uses a dark, intimate mood and the supplied performance photos. The home hero now includes the abstract glass texture used on the current ravello.rocks home page, darkened and warmed to sit with the site’s charcoal and copper palette. The texture is an Unsplash image; Unsplash’s standard license permits copying and modifying it for commercial use.

## Management hub

Visit https://ravello.rocks/cmd for links to Pages CMS and MailerLite. The hub is unlisted and marked noindex, and robots.txt disallows crawling it. It contains no subscriber data or credentials. Provider sign-in protects the linked dashboards.

Configure the MailerLite account and form IDs in **Artist profile and links** to enable the embedded signup. Optionally add the hosted signup URL as a fallback. Manage individual subscribers and add consenting contacts in MailerLite. Pages CMS manages public form settings only; never commit subscriber emails to this public repository.
