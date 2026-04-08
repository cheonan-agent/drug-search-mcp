// @ts-nocheck
import simpleGitHooks from "simple-git-hooks";

simpleGitHooks({
    "pre-commit": "pnpm run pre-commit",
});