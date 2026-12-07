// A static gateway cannot install HTTP headers on behalf of an individual app.
export const ipfsPolicy = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; connect-src 'self' https: wss:; worker-src 'self' blob:; frame-src https:; base-uri 'self'; form-action 'self'; object-src 'none'";
