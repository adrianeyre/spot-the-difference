# Getting started

How to install and run Spot the Difference on **Windows**, **macOS** and **Linux**. To play, you don't need any of this: the game is live at **https://adrianeyre.github.io/spot-the-difference/**.

- [What you need](#what-you-need)
- [Windows](#windows)
- [macOS](#macos)
- [Linux](#linux)
- [Run the game](#run-the-game)
- [Run the tests](#run-the-tests)
- [Troubleshooting](#troubleshooting)

## What you need

| Tool | Version | Why |
| --- | --- | --- |
| [Git](https://git-scm.com/) | any recent | To clone the repository |
| [Node.js](https://nodejs.org/) | **26** (pinned in [`.nvmrc`](../../.nvmrc); `package.json` requires `>=26 <27`) | Runs the toolchain |
| [Corepack](https://github.com/nodejs/corepack) | latest | Installs the exact pnpm version pinned in `package.json` (`packageManager`) |
| [pnpm](https://pnpm.io/) | 12 (installed for you by Corepack) | Package manager and script runner |
| Chromium for Playwright | installed by a pnpm command | Only for the end-to-end tests |
| [Docker](https://www.docker.com/) | optional | Only to update the Linux screenshot baselines |

Node 25 and later no longer bundle Corepack, so every platform below installs it once with npm.

## Windows

Use **PowerShell** (Windows Terminal is fine). These steps work on Windows 10 and 11.

1. **Install Git.** Use [Git for Windows](https://git-scm.com/download/win) or `winget install --id Git.Git -e`. It also gives you Git Bash, which the optional asset scripts need (see [Troubleshooting](#troubleshooting)).
2. **Install Node 26 with a version manager.** Pick one of these:
   - [fnm](https://github.com/Schniz/fnm) (recommended):

     ```powershell
     winget install Schniz.fnm
     # Add fnm to your PowerShell profile so it switches versions per folder:
     Add-Content $PROFILE 'fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression'
     # Open a new terminal, then:
     fnm install 26
     fnm use 26
     ```

   - [nvm-windows](https://github.com/coreybutler/nvm-windows): install it, then in an **Administrator** PowerShell run:

     ```powershell
     nvm install 26
     nvm use 26
     ```

3. **Install Corepack and turn it on.** With nvm-windows, Node lives under `Program Files`, so use an **Administrator** PowerShell:

   ```powershell
   npm install --global --force corepack@latest
   corepack enable
   ```

4. **Clone and install.**

   ```powershell
   git clone https://github.com/adrianeyre/spot-the-difference.git
   cd spot-the-difference
   pnpm install
   pnpm exec playwright install chromium   # once, for the end-to-end tests
   ```

**Line endings.** [`.gitattributes`](../../.gitattributes) makes every text file check out with LF line endings, even with Git's Windows default `core.autocrlf=true`. That keeps `pnpm lint` (Prettier) and the generator snapshots identical to CI. If you cloned before `.gitattributes` existed, run `git rm --cached -r . && git reset --hard` once to re-checkout.

## macOS

Works on Apple silicon and Intel.

1. **Install Git.** It comes with the Xcode Command Line Tools (`xcode-select --install`), or use `brew install git`.
2. **Install Node 26** with [nvm](https://github.com/nvm-sh/nvm):

   ```sh
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
   # open a new terminal, then, inside the repository:
   nvm install   # reads .nvmrc
   nvm use
   ```

   With [Homebrew](https://brew.sh/) instead: `brew install node@26`, then follow brew's note to add it to your `PATH`. [fnm](https://github.com/Schniz/fnm) also works: `brew install fnm`, then `fnm install 26`.

3. **Install Corepack and turn it on.**

   ```sh
   npm install --global --force corepack@latest
   corepack enable
   ```

4. **Clone and install.**

   ```sh
   git clone https://github.com/adrianeyre/spot-the-difference.git
   cd spot-the-difference
   pnpm install
   pnpm exec playwright install chromium   # once, for the end-to-end tests
   ```

## Linux

Tested on Ubuntu and Debian. Other distributions work the same way.

1. **Install Git** with your package manager, for example `sudo apt install git`.
2. **Install Node 26** with [nvm](https://github.com/nvm-sh/nvm). Distribution Node packages are often too old.

   ```sh
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
   # open a new terminal, then, inside the repository:
   nvm install   # reads .nvmrc
   nvm use
   ```

3. **Install Corepack and turn it on.** Under nvm this needs no `sudo`:

   ```sh
   npm install --global --force corepack@latest
   corepack enable
   ```

4. **Clone and install.**

   ```sh
   git clone https://github.com/adrianeyre/spot-the-difference.git
   cd spot-the-difference
   pnpm install
   pnpm exec playwright install --with-deps chromium   # once; --with-deps adds the system libraries
   ```

## Run the game

These commands are the same on every platform:

```sh
pnpm dev        # dev server with hot reload
```

Open **http://localhost:5173/spot-the-difference/**. The `/spot-the-difference/` part matters: the app is built for that GitHub Pages base path.

To try the production build:

```sh
pnpm build      # type-check, then build to dist/
pnpm preview    # serve dist/ at http://localhost:4173/spot-the-difference/
```

## Run the tests

```sh
pnpm lint            # ESLint and Prettier
pnpm typecheck       # TypeScript (strict)
pnpm test            # unit tests (Vitest), including snapshots of all 200 levels
pnpm build && pnpm e2e   # end-to-end tests (Playwright) against the production build
```

See [Development](development.md) for every script, the project layout and the screenshot tests.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `pnpm: command not found`, or the wrong pnpm version | Run `corepack enable` again in the shell you use. On Windows with nvm-windows, use an Administrator PowerShell. Check with `pnpm --version` (it should print 12.x). |
| `Unsupported engine` / `engines.node` error | You're not on Node 26. Run `node --version`, then `nvm use`, `fnm use 26` or `nvm use 26`. |
| `corepack: command not found` | Node 25+ doesn't bundle it: `npm install --global --force corepack@latest`. |
| The page is blank at `http://localhost:5173/` | Add the base path: `http://localhost:5173/spot-the-difference/`. |
| `pnpm e2e` says port 4173 is in use | Another `pnpm preview` is running. Stop it, or let the tests reuse it (they do outside CI). |
| `pnpm lint` reports every file on Windows | The files were checked out with CRLF. See [Line endings](#windows) above. |
| `pnpm assets:scenery` or `pnpm assets:avatar` fails with `unzip` not found | Those optional scripts call `unzip`. On Windows, run them from Git Bash; on Linux, install it (`sudo apt install unzip`). You only need them when changing the 3D assets. |
| Visual tests are skipped locally | That's expected: `@visual` baselines are Linux-only. See [Development → Screenshot tests](development.md#screenshot-tests). |
| The journey map is slow or blank | It needs WebGL. Turn on hardware acceleration in your browser. The [Level list](playing.md#journey-map-and-level-list) offers the same choices without 3D. |
