// What the UX check (ux-check.mjs) reads in this repository.
export default {
  // What a user sees. Tests are not read, nor the list of words the copy itself may not use.
  files: /^(?:index\.html$|src\/.+\.(?:css|tsx?)$)/,
  skip: /\.(?:test|spec)\.|^src\/test\/|^src\/copy\/check\.ts$/,
  // The only files where a colour may be written: in a style sheet as a custom property only.
  tokens: ["src/index.css", "src/lib/chart/theme.ts"],
  // "none": this product uses none. "token": only as a custom property in a token file.
  gradients: "none",
  // What 1rem is, in px.
  rootPx: 16,
  // Until this day the check only reports.
  blockFrom: "2027-01-02",
};
