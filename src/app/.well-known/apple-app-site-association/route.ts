import { NextResponse } from "next/server";

// Tells iOS which links to this site belong to the Pair Learner iPhone app ("universal links").
// iOS fetches this file from https://pairlearner.app/.well-known/apple-app-site-association when the app is
// installed. From then on, tapping a matching link on that iPhone opens the app instead of the browser.
// Everywhere else (Android, desktop, an iPhone without the app) the link opens this site as before.
//
// Only links that sign someone in go to the app: a Magic Link ("magiclink" or "email", depending on the email
// template) and the confirmation of a new account ("signup"). The app then does what /auth/confirm does here:
// verifyOtp with the token_hash. Password resets ("recovery") and email changes stay on the site.
//
// "8GL7JQPUP6" is the Apple developer team, "app.pairlearner.ios" the app's bundle id.
// It must be served as JSON, without a redirect. Its name doesn't say that it is, so vercel.json does.
const association = {
  applinks: {
    details: [
      {
        appIDs: ["8GL7JQPUP6.app.pairlearner.ios"],
        components: [
          { "/": "/auth/confirm", "?": { type: "magiclink" } },
          { "/": "/auth/confirm", "?": { type: "email" } },
          { "/": "/auth/confirm", "?": { type: "signup" } },
        ],
      },
    ],
  },
};

// The answer never changes, so it is built once and served as a static file.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(association);
}
