# @reviewtools/cli

Reviews what a pull request changes besides its code, from your CI: the stories
of a Storybook, the size of a bundle, the packages it depends on, what a library exports, coverage, the results of tests, any number
you measure, and comments of your own. Everything is measured on your side, and
only results are sent.

```sh
npx @reviewtools/cli size --project website dist
npx @reviewtools/cli dependencies --project website
npx @reviewtools/cli api --project library dist/index.d.ts
npx @reviewtools/cli coverage --project website coverage/lcov.info
npx @reviewtools/cli tests --project website junit.xml
npx @reviewtools/cli visual --project ui --storybook-dir storybook-static
```

A coding agent then reads what fails and why, the stories that changed with their
images, and what a reviewer asked for:

```sh
npx @reviewtools/cli status --wait --json --images .reviewtools
```

See [the website](https://reviewtools.chapplications.com) for the features, and
[the README of the repository](https://github.com/reviewtools/cli#readme) for the
commands, GitHub Actions and what is sent.
