# Publishing hughduffie.com

The current site is hosted by SuperHi at `www`. The bare domain is a Namecheap redirect to it. Email runs on
Google. The domain stays registered at Namecheap. Only its nameservers change.

## 1. Three things only Hugh can do

1. **Klaviyo.** Create one master list and put its List ID in `src/data/site.ts` (`klaviyo.listId`). Then build
   one flow: trigger on the `Submitted Loom intake` metric, action "Notification" to your own address with
   `brand`, `loom_link` and `revenue`. The metric appears after the first submission, so send a test Loom from
   the workers.dev address first.
2. **Cloudflare.** Create a free account and an API token (My Profile > API Tokens > Create custom token):
   Account: Workers Scripts Edit, Account Settings Read. Zone, all zones: Zone Edit, DNS Edit, Workers Routes
   Edit, Single Redirect Edit.
3. **Namecheap.** Turn off DNSSEC, and wait a day before touching nameservers. If they change while DNSSEC is
   on, the site and email can stop working for many people. When step 2 below prints two nameservers, set them under Domain List > Manage > Nameservers >
   Custom DNS. First compare Advanced DNS with the list in `scripts/golive.mjs`, and add anything missing there.

## 2. Prepare (changes nothing for visitors)

`pnpm golive prepare` creates the Cloudflare zone, copies today's DNS in and prints the nameservers. Done on
24 December 2026.

Cloudflare builds the site from GitHub. In the dashboard: Workers & Pages > Create application > GitHub >
`hughduffie/Duffie`, with:

| Setting | Value |
|---|---|
| Project name | `hughduffie-com` (must match `wrangler.jsonc`) |
| Production branch | `claude/ecstatic-ramanujan-o638cm`, until it is merged |
| Path / root directory | `apps/site` |
| Build command | `pnpm build` |
| Deploy command | `npx wrangler deploy` |

It appears at https://hughduffie-com.hd-site.workers.dev, and every later push publishes itself.

## 3. Go live

`pnpm golive live` runs the launch check, confirms the mail records are in place, then switches the domain and
redirects `www` to it. It refuses if anything is not ready. Commit `wrangler.jsonc` afterwards.

## 4. Check

- `https://hughduffie.com` loads and `https://www.hughduffie.com` redirects to it.
- Open a guide, join the notes list and send a test Loom. Confirm each reaches Klaviyo.
- Send and receive an email.

Keep SuperHi for a week, then cancel it. `pnpm golive rollback` puts the old site back.

## Updating the live site

Push to the production branch and Cloudflare publishes it. The design spec is the Figma file. See `design/README.md`.

## Reference: Klaviyo segments and flows

Use your own HD Growth Advisory account, not a client account. No private API key is needed anywhere.

1. Create **one master list** (for example "HD Growth Advisory"). Copy its List ID (list > Settings) into
   `src/data/site.ts` as `klaviyo.listId`. The Public API key is already set.
2. Choose single or double opt-in on that list. It applies to every sign-up. Guides open on the site as soon as the
   form is sent, so they do not depend on Klaviyo.
3. Build segments on the events the site sends:

   | Segment | Definition |
   |---|---|
   | Guide requesters | Has `Requested resource` at least once |
   | One guide | Has `Requested resource` at least once where `resource` equals the slug |
   | Values exercise | Has `Requested values report` at least once |
   | Loom leads | Has `Submitted Loom intake` at least once |
   | Notes | Is in the master list (everyone who has given marketing consent) |

   Profiles also carry `signup_source` (`notes`, `guide:<slug>` or `values-exercise`), `last_resource`
   and `role`, if you want to segment on those.
4. Build the flows on the same events:

   | Event | Sent when | Use it to |
   |---|---|---|
   | `Requested resource` | Someone opens a guide. Property `resource` is the slug, `url` is the guide. | Optional: email them the link. |
   | `Requested values report` | Someone joins the notes list from their values report. | Optional. Their top five, notes and themes are on the event and the profile. |
   | `Submitted Loom intake` | The Get in touch form is sent. | **Needed:** notify you, with `brand`, `loom_link` and `revenue`. |

   The slugs are `brand-guidelines-in-figma`, `creative-strategy-for-founders` and `creator-marketing`.
5. Who joins the master list: guide readers who tick the optional consent box (nothing is sent for the rest), notes sign-ups, and values
   report requesters who tick the notes box. Loom senders and values report requesters who leave the
   box unticked are not subscribed. They only receive the email they asked for.
