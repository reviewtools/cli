# Changelog

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.5.1](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.5.0...%40reviewtools%2Fcli%400.5.1) (2027-01-01)

### Bug Fixes

* a frame that goes to another site no longer stops the captures ([#13](https://github.com/reviewtools/cli/issues/13))
* a story that never ends no longer holds the whole command ([#10](https://github.com/reviewtools/cli/issues/10))

Version bump for dependency: @reviewtools/shared


## [0.5.0](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.4.1...%40reviewtools%2Fcli%400.5.0) (2027-01-01)

### Features

* add --no-review to api
* read one tool, project or story with status
* say which limit refused a report, with a warning in GitHub Actions

Version bump for dependency: @reviewtools/shared


## [0.4.1](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.4.0...%40reviewtools%2Fcli%400.4.1) (2026-12-31)

### Bug Fixes

* compare a pull request with the base branch it was tested with

### Performance Improvements

* capture without the frame limit of the browser, and add --captures-only

## [0.4.0](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.3.0...%40reviewtools%2Fcli%400.4.0) (2026-12-27)

### Features

* list the duplicated packages and the vulnerabilities of a lockfile ([#2](https://github.com/reviewtools/cli/issues/2))

Version bump for dependency: @reviewtools/shared


## [0.3.0](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.2.1...%40reviewtools%2Fcli%400.3.0) (2026-12-27)

### Features

* ask for a review of what a pull request makes worse ([#3](https://github.com/reviewtools/cli/issues/3))
* send the coverage of each file

Version bump for dependency: @reviewtools/shared


## [0.2.1](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.2.0...%40reviewtools%2Fcli%400.2.1) (2026-12-27)

### Performance Improvements

* capture the stories faster

## [0.2.0](https://github.com/reviewtools/cli/compare/%40reviewtools%2Fcli%400.1.0...%40reviewtools%2Fcli%400.2.0) (2026-12-27)

### Features

* tell which packages are only for development ([#1](https://github.com/reviewtools/cli/issues/1))

Version bump for dependency: @reviewtools/shared


## 0.1.0 (2026-12-27)

### Features

* add --version
* list the packages a pull request adds, updates and removes
* measure the packages and the folders of a bundle
* review what a pull request changes besides its code
* say in the status what gets worse little by little
* send what a library exports
* sign in from GitHub Actions without a secret

Version bump for dependency: @reviewtools/shared


