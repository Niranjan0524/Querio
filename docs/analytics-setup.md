# Product analytics

Querio sends a small allowlist of product events to PostHog after the visitor explicitly allows analytics. The SDK does not initialize before consent, and autocapture and session recording are disabled. SQL text and query results are never included in Querio's event properties.

Anonymous visitors are grouped by PostHog's browser ID stored in that browser. It can recognize repeat visits from the same browser, including visits on later days. It cannot reliably identify one person across different browsers or devices. If a visitor signs in, the SDK associates activity with the account's internal numeric ID prefixed with `querio-user-`; email and display name are not sent.

## Configuration

1. Create a PostHog project and copy its **project token** and project ID.
2. In `frontend/.env.local`, set:

   ```dotenv
   NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=your_project_token
   NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
   ```

   For EU Cloud, use `https://eu.i.posthog.com` as the frontend host.
3. Create a PostHog personal API key with project query access. Put it only in the backend environment (for local development, `backend/.env`):

   ```dotenv
   POSTHOG_HOST=https://us.posthog.com
   POSTHOG_PROJECT_ID=your_numeric_project_id
   POSTHOG_PERSONAL_API_KEY=your_private_api_key
   ```

   For EU Cloud, set `POSTHOG_HOST=https://eu.posthog.com`. Never put the personal API key in a `NEXT_PUBLIC_*` variable or commit a real key.
4. In PostHog project settings, disable client IP storage and disable GeoIP enrichment if location analytics are not needed. The application itself does not use IP addresses as visitor identifiers.
5. Restart both frontend and API services. The admin analytics view is linked from the navigation only for administrator accounts and is available at `/admin/analytics`.

## Events and reporting

Querio records `page_view`, `question_opened`, `query_run`, `answer_checked`, `question_solved`, and `question_left`. Properties are limited to route paths, question IDs, topic labels, result booleans, whether the query is from the sample workspace, and active seconds. Timing pauses while the tab is hidden. Time-on-question is an estimate; the admin report's solve-time total includes successful solves only.

The admin overview requests a 30-day summary from the Go API. The API checks the existing server-side admin session and role before querying PostHog. It also reads the all-time registered account count from MySQL. Analytics events remain in PostHog; Querio does not create a duplicate event table in MySQL.
