# Security policy

## Supported versions

Security fixes go into the latest release. Older versions are not patched.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Include the version, the browser, the steps or a minimal page that shows the problem, and what an attacker could do with it.

You should get a first reply within 7 days. Once the problem is confirmed, we prepare a fix and a release, and credit you in the release notes unless you prefer otherwise.

## Scope

Layout Grid Viewer Lite is a development tool that runs inside the page it is loaded on. It has no server component. It reads and writes only `localStorage` keys starting with `lgv` on that site, and its panel loads web fonts from Google Fonts.

Relevant reports include, for example, script injection through grid labels or options, or the viewer reading data it does not need. Load the script only on development or staging pages; running it on a production site is not a supported setup.
