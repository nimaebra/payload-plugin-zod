# Contributing

Thanks for helping. For anything bigger than a small fix, please open an issue first so we can agree on the approach.

## Setup

You need [Node.js](https://nodejs.org) 24.22.3 or later and [pnpm](https://pnpm.io) 11.

```bash
git clone https://github.com/nimaebra/payload-plugin-zod.git
cd payload-plugin-zod
pnpm install
pnpm generate:types
```

The last command writes `dev/payload-types.ts` and `dev/payload-zod.ts` from the demo config in `dev`. Both are committed, so a pull request shows how a change affects the output.

## Where things are

| Path             | What it holds                                             |
| ---------------- | --------------------------------------------------------- |
| `src/index.ts`   | The plugin: adds the command and the type generation hook |
| `src/parse`      | Reads the Payload config and turns it into the model      |
| `src/model.ts`   | Describes the schemas without mentioning Zod              |
| `src/emit`       | Writes the model as Zod code                              |
| `src/cli`        | The command, once for Payload 3 and once for 4            |
| `dev`            | Demo config, its generated files, and the tests           |
| `scripts/v4.mjs` | Runs a script on Payload 4                                |

Payload's rules belong in `parse`, and anything about Zod belongs in `emit`. That way another validation library only needs its own `emit`.

## Checks

| Command              | What it does                                          |
| -------------------- | ----------------------------------------------------- |
| `pnpm check`         | Formatting, lint, types and tests                     |
| `pnpm test`          | Tests only                                            |
| `pnpm test:coverage` | The same, with a coverage report                      |
| `pnpm check:package` | Builds the package and checks what would be published |

### Which test to change

| File                   | What it tests                                                               |
| ---------------------- | --------------------------------------------------------------------------- |
| `dev/payload.spec.ts`  | The schemas and Payload give the same answer, using the demo config         |
| `dev/edge.spec.ts`     | The same for less common configs, such as usernames, slugs and empty values |
| `dev/generate.spec.ts` | The generated code, names and plugin options                                |
| `dev/compile.spec.ts`  | The generated file compiles and keeps exact types                           |
| `dev/types.spec.ts`    | The types match `payload-types.ts`                                          |
| `dev/cli.spec.ts`      | The command runs, and `dev/payload-zod.ts` is up to date                    |

If you change a validation rule, add a case to one of the first two. Payload decides what is right, so read [its validations](https://github.com/payloadcms/payload/blob/main/packages/payload/src/fields/validations.ts) when in doubt.

If `cli.spec.ts` says the schemas were written instead of up to date, your change affects the output. Check the diff of `dev/payload-zod.ts` and commit it.

### Payload 4

`pnpm test:v4` and `pnpm typecheck:v4` do the same on Payload 4. They copy the project into `.v4` and install the beta there. Edit the originals, not `.v4`, and run the command again to pick up changes.

## Commits and pull requests

1. Create a branch from `main`, for example `fix/empty-emails`.
2. Make the change and add a test for it.
3. Run `pnpm check`, and `pnpm test:v4` if you changed something in `src`.
4. Open a pull request. CI repeats the checks on Payload 3, Payload 4 and the oldest supported Zod.

Commit messages and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org), because they decide the next version number and fill the changelog:

| Start with                            | Example                            | Release |
| ------------------------------------- | ---------------------------------- | ------- |
| `fix:`                                | `fix: allow empty optional emails` | Patch   |
| `feat:`                               | `feat: add a naming option`        | Minor   |
| `feat!:` or a `BREAKING CHANGE:` note | `feat!: drop Payload 3`            | Major   |
| `docs:`, `test:`, `chore:`, `ci:`     | `docs: explain drafts`             | None    |

Pull requests are squashed, so the title becomes the commit message on `main`.

Git hooks format and lint the files you commit, check the message, and run the types and tests before a push.

Please add a test for every bug fix and feature, and update the README if behavior changes.

## Releases

Releases are automatic, for maintainers:

1. Merging a `fix:` or `feat:` to `main` opens or updates a release pull request with the next version and its changelog.
2. Merging that pull request creates the GitHub release and publishes to npm.

Don't run `npm publish` by hand. It ignores the `exports` in `publishConfig`, so the package would point to files that aren't in it. If you ever have to publish by hand, use `pnpm publish`.
