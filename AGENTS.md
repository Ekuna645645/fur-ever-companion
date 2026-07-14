<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Local setup

This repo authenticates to GitHub over SSH as the `Ekuna645645` account, using a
key dedicated to this project. The wiring lives in `.git/config` (repo-local, not
tracked), so it does not affect any other repo on the machine:

- `core.sshCommand` pins fetch/push to `~/.ssh/id_ed25519_ekuna645645`, with
  `IdentitiesOnly=yes` so ssh cannot fall back to another identity.
- `user.name` / `user.email` are set locally, so commits here are attributed to
  `Ekuna645645` rather than the machine's global git identity.

Because `.git/config` is not tracked, re-cloning this repo means re-applying
those settings.
