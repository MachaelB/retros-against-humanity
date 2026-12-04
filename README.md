[![Website https://machaelb.github.io/retros-against-humanity](https://img.shields.io/website-up-down-green-red/https/machaelb.github.io/retros-against-humanity)](https://machaelb.github.io/retros-against-humanity)

# Retros Against Humanity

Say goodbye to boring Agile retrospectives and hello to "**[Retros Against Humanity](https://machaelb.github.io/retros-against-humanity/)**"!

Based on the hilarious game Cards Against Humanity, this innovative meeting format uses fill-in-the-blank prompts to encourage your team to think outside the box. You'll explore what worked, what didn't, and what you can do better moving forward - all while having a blast!

So, grab some post-its and get ready for a fun and engaging retrospective like never before.



## Encrypted decks

The card decks are stored **encrypted** in `src/decks/*.enc.json` (AES-256-GCM, key derived from a password with PBKDF2, 600,000 rounds), because this repo is public. The site asks for the password once per browser tab and decrypts in the browser. Without it you can still play with your own cards.

```bash
# plaintext decks live in private/ (gitignored, never committed)
RETRO_PASSWORD='your long passphrase' node scripts/crypt.mjs encrypt private/gcp.json src/decks/gcp.enc.json
RETRO_PASSWORD='your long passphrase' node scripts/crypt.mjs decrypt src/decks/gcp.enc.json private/gcp.json
```

Each deck can have its own password: the site opens every deck that matches a password entered in this tab.
