# Updating the website from your resume

The whole site (name, summary, skills, education, experience, projects, links) is generated from your LaTeX resume.
The plain `main.tex` is **never** committed. Only an encrypted copy, `resume.enc`, lives in the repo.
"Leadership & Activities" is never published, and the phone number is never read.

Requirements on your PC: Node.js (https://nodejs.org). Hugo is only needed for the local preview.

## One-time setup
1. GitHub repo -> **Settings -> Pages -> Source: GitHub Actions**.
2. GitHub repo -> **Settings -> Secrets and variables -> Actions -> New repository secret**
   Name: `RESUME_PASSWORD`, value: the password you will type in `encrypt.bat`.
3. Use a long passphrase (12+ chars) and keep it in a password manager. The encrypted file is public,
   and if you lose the password you must simply encrypt a fresh `main.tex`.

## Every time the resume changes
1. Put the new `main.tex` in the project folder (same level as `encrypt.bat`).
2. Double-click **`encrypt.bat`**, enter the password twice.
   It verifies the encryption, creates/overwrites `resume.enc`, then **deletes `main.tex`**.
3. Publish: `git add resume.enc` -> `git commit -m "Update resume"` -> `git push`.
   GitHub Actions decrypts it with the secret, rebuilds and redeploys the site automatically.

## Other scripts
- **`preview.bat`** decrypts in memory and opens a local preview at http://localhost:1313/ (needs Hugo extended).
- **`decrypt.bat`** restores `main.tex` from `resume.enc` so you can edit it. Run `encrypt.bat` again afterwards.

## Notes
- The resume must use the "Jake's Resume" macros (`\resumeSubheading`, `\resumeProjectHeading`, `\resumeItem`, ...).
  Standard sections (Summary, Technical Skills, Education, Projects, Experience) map to their own site parts;
  any new section you add is shown automatically as an extra section.
- To hide more sections, edit `EXCLUDED_SECTIONS` in `tools/parse-tex.mjs`.
- `main.tex` / `*.tex` and the generated `data/resume.json` are git-ignored.
- The published website itself is public by nature: anything shown on it (including your email) is visible.
- If this repo is a fork or clone of the original theme, point `origin` at your own repository first.
