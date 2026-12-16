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

The `.pages.yml` configuration is ready for the hosted Pages CMS. The unlisted `/cmd` hub links to the management tools. Sign in at [app.pagescms.org](https://app.pagescms.org) with GitHub, connect the `cdimascio/ravello` repository, then open **Upcoming shows → Add a show**. The form includes date, venue, city, region, time, ticket link, and cancellation status. Saving commits the show to the repository; GitHub Actions can publish it after deployment is connected. The **Artist profile and links** form edits the bio, Spotify, YouTube, contact,.

### Admin and content storage

Pages CMS is the admin tool; GitHub is the content store. Shows are individual JSON files in `content/shows/`, and profile details are in `content/site.json`. A save creates a Git commit, which triggers the `main` deployment workflow. The build also creates a read-only `api/shows.json` feed for the calendar. The separate mailing-list service uses Cognito, API Gateway, Lambda and DynamoDB. Show information is public by design. Pages CMS image uploads are configured to store files under `public/uploads/` in the repository; only upload photos and artwork you have permission to publish.

If you later need non-technical event collaborators, draft approvals, or private show data, we can add a protected admin and API. For the current single-owner workflow, Pages CMS plus Git version history is simpler and cheaper.

The supplied YouTube video is already configured. Spotify can be added by entering an artist, album, or playlist URL in the profile editor.

## Mailing list

Fans subscribe using the form on the artist homepage. API Gateway invokes a Lambda that validates consent and stores the email, signup timestamp, source and an unsubscribe token in a private DynamoDB table. Signup uses single opt-in. The API has stage throttling and a honeypot. No confirmation or newsletter emails are sent automatically.

Visit https://ravello.rocks/cmd for the management hub. Open **Manage subscribers** and sign in with the Cognito administrator account. You can add consenting contacts, remove them, and export a CSV with individual unsubscribe links. Include each recipient’s own link when sending through your email provider. Keep exports private. Pages CMS edits public site content; subscriber data stays in AWS.

The initial administrator username is `ravello`. Its password is stored in the local macOS Keychain under `ravello-mailing-admin`. Retrieve it locally with:

```sh
security find-generic-password -a ravello -s ravello-mailing-admin -w
```

Do not paste the password into chat or commit it. Additional administrators can be created in the Cognito user pool with self-signup disabled. The stack outputs the pool ID.

## AWS deployment

The `infra/` directory defines private S3 and CloudFront hosting for both the artist website and tuner, ACM TLS, Route 53 records, and GitHub OIDC deploy roles. See [`infra/README.md`](infra/README.md) for setup. The artist website and tuner use separate buckets and deploy workflows, with one shared CloudFront distribution routing `/tuner` to the tuner.

## Design status

The layout uses a dark, intimate mood and the supplied performance photos. The home hero now includes the abstract glass texture used on the current ravello.rocks home page, darkened and warmed to sit with the site’s charcoal and copper palette. The texture is an Unsplash image; Unsplash’s standard license permits copying and modifying it for commercial use.

## Management hub

The unlisted `/cmd` page links to Pages CMS and the protected subscriber manager. It is marked noindex and disallowed in robots.txt. The hub itself is public; Cognito protects subscriber records.
