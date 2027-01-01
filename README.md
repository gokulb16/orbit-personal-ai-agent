# Orbit Personal Agent — browser PWA

Orbit is a static, installable personal assistant. It has no Python server,
no ChatGPT integration, and no paid AI requirement. Its web application
code runs in the browser and calls the existing local Ollama installation
and approved service APIs directly.

## Install

1. Open the deployed GitHub Pages site in Edge or Chrome.
2. Click **Install app** in the sidebar, or use the browser's Apps / Install
   this site as an app menu.
3. Pin Orbit to your taskbar. Its shell is cached for offline use.

## Connect your Google account

Create a Google Cloud project, enable Gmail API, Google Calendar API and Google Tasks API,
configure OAuth consent, and add your Google account as a test user if
applicable. In Data Access configure these scopes:

- https://www.googleapis.com/auth/gmail.readonly
- https://www.googleapis.com/auth/gmail.send
- https://www.googleapis.com/auth/calendar.events
- https://www.googleapis.com/auth/tasks

Create an OAuth client of type **Web application** (not Desktop app).
Add the app's exact origin from Orbit's Connections page as an Authorized
JavaScript origin. Copy only the client ID (never the client secret) to
Orbit's Google connection, Save client ID, then Start Google sign-in.

Access tokens remain in memory and expire. Authorize again after reopening
or token expiry. Browser-only authorization does not need a client secret
or refresh-token backend. Google consent and account policy still apply.

## Google Tasks and timed reminders

Open **Reminders** to create date-based Google Tasks reminders, browse task
lists, view open/completed reminders, mark them complete or reopen them.
The default list is used unless a list is selected. Existing Orbit users
need to enable Google Tasks API, add the Tasks scope, and authorize again
with their existing Web OAuth client ID.

The Tasks API only accepts a scheduled date (not an exact alert time).
For an exact time, choose **Set timed reminder** to create a five-minute,
non-blocking Google Calendar event with a popup reminder at its start.
Google Calendar handles delivery; notification settings and device
connectivity determine whether you see the alert. Orbit has no background
notification server. All actions require review and approval.

## Local AI (Ollama)

Use your existing local Ollama installation. In Windows, quit Ollama, open
"Edit environment variables for your account", and add the exact deployed
site origin to the OLLAMA_ORIGINS variable (append to an existing comma
separated list if necessary). Start Ollama, then detect and select a local
model in Orbit. Allow the browser's loopback network permission if shown.
Do not expose Ollama's port to the internet or use a wildcard. The
github.io origin is shared by all project pages under the same account,
so allow it only if you trust all of those pages.

## WhatsApp and other integrations

Personal WhatsApp is ready to use: enter an international number and
prepare a draft. Open the result in WhatsApp and press Send yourself.
Optional Business API sending requires your business phone number ID,
access token, Graph version and allowed conversation, and is subject to
Meta's restrictions and charges. Some APIs may reject browser CORS.
Custom services must provide browser-accessible HTTPS endpoints that
permit requests from this origin. Business and connector tokens and
settings are session-only.

## Privacy and limitations

Public hosting contains app code and icons only. The Google client ID
(a public identifier) and chosen local model are remembered in browser
storage. OAuth/business/connector tokens, action results, conversation,
connector settings and activity stay in session memory. Approved API
requests go directly to their respective providers. Ollama requests go
only to 127.0.0.1:11434. No application server stores or proxies them.
The assistant proposes actions; the user reviews each one before it runs.
No automatic sending, personal WhatsApp chat reading, or unattended
background agent is provided.

GitHub Pages controls static hosting; keep the repository and Pages
deployment available. Local AI needs Ollama and the computer running.
Gmail, Calendar, Tasks, WhatsApp and external APIs require internet.

## Verification

Run `node browser-api.test.cjs` for mock integration checks. Real Google,
Ollama and Meta authorization must be tested with the user's account,
browser and local services. No actual credentials belong in this repo.
