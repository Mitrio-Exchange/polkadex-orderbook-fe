// An explicit transient input. Files and saved journals cannot select a node.
export function recoveryNodeUrl(input: string): string {
  const text = input.trim();
  if (text.length > 2048 || !/^wss:\/\//i.test(text) || /[\s\\]/.test(text) || text.includes("#")) throw Error("Invalid node URL");
  const url = new URL(text);
  if (url.protocol !== "wss:" || !url.hostname || url.username || url.password || url.hash) throw Error("Invalid node URL");
  return url.href;
}
