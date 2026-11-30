import { repositoryUrl } from "./release-plan.mjs";

export function releaseOptions(date, guarded = false) {
  return {
    branches: ["main"],
    repositoryUrl,
    tagFormat: "v${version}",
    plugins: [
      [
        "@semantic-release/commit-analyzer",
        { preset: "conventionalcommits", presetConfig: {} },
      ],
      [
        "@semantic-release/release-notes-generator",
        {
          preset: "conventionalcommits",
          presetConfig: {},
          writerOpts: { finalizeContext: (context) => ({ ...context, date }) },
        },
      ],
      ...(guarded ? ["./scripts/release-guard.mjs"] : []),
    ],
  };
}
